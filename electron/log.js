'use strict';
/* One plain log file the user can open from the app.

   %APPDATA%\ApexClient\logs\launcher.log  (Windows)
   ~/.config/Apex Client/ApexClient/logs/launcher.log (Linux dev)

   Every launch step writes here: the java path that was chosen, the full
   command line, the working directory, and the game's own stdout/stderr. */

const fs = require('fs');
const path = require('path');

// A session writes the whole game's stdout into this file, so it has no natural
// end: one long session grew launcher.log to 14.9 GB on a dev box and then the
// rotation at the next boot carried that size into launcher.log.1. A launcher
// whose log fills the disk fails the next launch, and that looks like any other
// mysterious failure. So the file is capped, and the one rotated copy is capped
// too, instead of the cap being checked only at startup.
const CAP_BYTES = 8 * 1024 * 1024;
const KEEP_BYTES = 16 * 1024 * 1024;

class Log {
  constructor(baseDir) {
    this.dir = path.join(baseDir, 'logs');
    this.path = path.join(this.dir, 'launcher.log');
    try { fs.mkdirSync(this.dir, { recursive: true }); } catch (e) { /* reported below */ }
    this.rotate();
    try { this.bytes = fs.statSync(this.path).size; } catch (e) { this.bytes = 0; }
    this.line('BOOT', 'Apex Client started - log at ' + this.path);
  }

  // Rotation must never be the reason the launcher dies: on Windows a file the
  // user has open in Notepad cannot be renamed (EPERM). If the rename fails we
  // simply keep appending to the same file.
  rotate() {
    // a rotated copy left over from a session that outgrew the cap is deleted
    // here, before any early return: a small current file used to skip this
    try {
      const old = this.path + '.1';
      if (fs.statSync(old).size > KEEP_BYTES) fs.unlinkSync(old);
    } catch (e) { /* nothing to trim */ }
    try {
      const st = fs.statSync(this.path);
      if (st.size <= 2 * 1024 * 1024) return;
      try {
        fs.renameSync(this.path, this.path + '.1');
      } catch (e) {
        try {
          fs.truncateSync(this.path, 0);
        } catch (e2) { /* locked too: keep appending below */ }
      }
    } catch (e) { /* no file yet */ }
  }

  // Rotate in the middle of a session too, once the file passes the cap: the
  // previous contents move to .1 (which is overwritten, so it cannot grow) and
  // writing continues in a fresh file. A rotation that cannot rename still
  // leaves a working launcher - it truncates instead.
  capCheck(pending) {
    if (this.bytes + pending <= CAP_BYTES) return;
    try {
      fs.renameSync(this.path, this.path + '.1');
    } catch (e) {
      try { fs.truncateSync(this.path, 0); } catch (e2) { /* keep appending */ }
    }
    this.bytes = 0;
  }

  line(tag, msg) {
    const text = '[' + new Date().toISOString() + '] ' + tag + ' ' + msg;
    try { this.capCheck(text.length + 1); } catch (e) {
      // the cap must never stop a log line, but it must not fail in silence either
      if (!this.capWarned) { this.capWarned = true; try { process.stderr.write('log cap check failed: ' + e.message + '\n'); } catch (e2) {} }
    }
    this.bytes = (this.bytes || 0) + text.length + 1;
    try { fs.appendFileSync(this.path, text + '\n'); } catch (e) { /* disk full / no permission */ }
    try { process.stdout.write(text + '\n'); } catch (e) {}
    return text;
  }

  info(msg) { return this.line('INFO ', msg); }
  warn(msg) { return this.line('WARN ', msg); }
  error(msg, err) { return this.line('ERROR', msg + (err ? ' :: ' + (err.stack || err.message || err) : '')); }
}

module.exports = { Log };
