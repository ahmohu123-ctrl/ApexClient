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
// the game log is capped harder: it is one session's whole stdout
const GAME_KEEP_BYTES = 16 * 1024 * 1024;

class Log {
  constructor(baseDir) {
    this.dir = path.join(baseDir, 'logs');
    this.path = path.join(this.dir, 'launcher.log');
    try { fs.mkdirSync(this.dir, { recursive: true }); } catch (e) { /* reported below */ }
    this.startupTrim();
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

  // The cap only protects from the moment it runs. A machine that already has an
  // oversized launcher log, or an oversized game log from a session before the cap
  // existed, gets trimmed on the first start after an update - so the update itself
  // is the fix there, and the launcher prints both sizes it saw.
  startupTrim() {
    const mb = (n) => (Math.round((n / 1048576) * 10) / 10) + ' MB';
    let launcherBefore = 0;
    let gameBefore = 0;
    let gamePath = null;
    let trimmed = false;
    try { launcherBefore = fs.statSync(this.path).size; } catch (e) { launcherBefore = 0; }
    // an oversized rotated copy is deleted outright: it is older than the file we keep
    try {
      const old = this.path + '.1';
      const size = fs.statSync(old).size;
      if (size > KEEP_BYTES) { fs.unlinkSync(old); trimmed = true; }
    } catch (e) { /* none */ }
    if (launcherBefore > CAP_BYTES) {
      try {
        fs.renameSync(this.path, this.path + '.1');
        trimmed = true;
      } catch (e) {
        try { fs.truncateSync(this.path, 0); trimmed = true; } catch (e2) { /* locked: said below */ }
      }
      // the copy we just moved aside is itself oversized: keep its tail, so the last
      // session is still readable and the disk is not carrying the rest
      try {
        const kept = this.path + '.1';
        const size = fs.statSync(kept).size;
        if (size > KEEP_BYTES) {
          const keep = KEEP_BYTES / 2;
          const fd = fs.openSync(kept, 'r');
          const buf = Buffer.alloc(keep);
          fs.readSync(fd, buf, 0, keep, size - keep);
          fs.closeSync(fd);
          fs.writeFileSync(kept, '[log trimmed at startup: it was ' + mb(size) + ', the last ' + mb(keep) + ' is kept]\n');
          fs.appendFileSync(kept, buf);
        }
      } catch (e) { /* nothing to trim */ }
    }
    // the newest game log is the one a crash report would point at, so it is the one
    // measured; it is trimmed to its tail, because the reason a game died is at the end
    try {
      const files = fs.readdirSync(this.dir)
        .filter((f) => /^game-.*\.log$/.test(f))
        .map((f) => {
          const full = path.join(this.dir, f);
          try { return { full, size: fs.statSync(full).size, at: fs.statSync(full).mtimeMs }; } catch (e) { return null; }
        })
        .filter(Boolean)
        .sort((a, b) => b.at - a.at);
      if (files.length) {
        gamePath = files[0].full;
        gameBefore = files[0].size;
        if (gameBefore > GAME_KEEP_BYTES) {
          const fd = fs.openSync(gamePath, 'r');
          const keep = 4 * 1024 * 1024;
          const buf = Buffer.alloc(keep);
          fs.readSync(fd, buf, 0, keep, gameBefore - keep);
          fs.closeSync(fd);
          fs.writeFileSync(gamePath, '[log trimmed at startup: it was ' + mb(gameBefore) + ', the last ' + mb(keep) + ' is kept]\n');
          fs.appendFileSync(gamePath, buf);
          trimmed = true;
        }
      }
    } catch (e) { /* no logs directory yet: nothing to trim */ }
    if (trimmed) {
      this.line('TRIM ', 'startup: launcher log was ' + mb(launcherBefore) + ' and the newest game log was ' + mb(gameBefore) +
        (gamePath ? ' (' + path.basename(gamePath) + ')' : '') + ' - trimmed to the caps (' + mb(CAP_BYTES) + ' / ' + mb(GAME_KEEP_BYTES) + ')');
    }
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
