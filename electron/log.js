'use strict';
/* One plain log file the user can open from the app.

   %APPDATA%\ApexClient\logs\launcher.log  (Windows)
   ~/.config/Apex Client/ApexClient/logs/launcher.log (Linux dev)

   Every launch step writes here: the java path that was chosen, the full
   command line, the working directory, and the game's own stdout/stderr. */

const fs = require('fs');
const path = require('path');

class Log {
  constructor(baseDir) {
    this.dir = path.join(baseDir, 'logs');
    this.path = path.join(this.dir, 'launcher.log');
    try { fs.mkdirSync(this.dir, { recursive: true }); } catch (e) { /* reported below */ }
    this.rotate();
    this.line('BOOT', 'Apex Client started - log at ' + this.path);
  }

  // Rotation must never be the reason the launcher dies: on Windows a file the
  // user has open in Notepad cannot be renamed (EPERM). If the rename fails we
  // simply keep appending to the same file.
  rotate() {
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

  line(tag, msg) {
    const text = '[' + new Date().toISOString() + '] ' + tag + ' ' + msg;
    try { fs.appendFileSync(this.path, text + '\n'); } catch (e) { /* disk full / no permission */ }
    try { process.stdout.write(text + '\n'); } catch (e) {}
    return text;
  }

  info(msg) { return this.line('INFO ', msg); }
  warn(msg) { return this.line('WARN ', msg); }
  error(msg, err) { return this.line('ERROR', msg + (err ? ' :: ' + (err.stack || err.message || err) : '')); }
}

module.exports = { Log };
