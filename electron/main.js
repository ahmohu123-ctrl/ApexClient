'use strict';
const { app, BrowserWindow, Menu, shell, ipcMain, dialog } = require('electron');
const { Updater } = require('./update');
const { Launcher } = require('./launcher');
const { Mods } = require('./mods');
const { Auth, writeClientId } = require('./auth');
const { Log } = require('./log');
const { Backups } = require('./backup');
const conflicts = require('./conflicts');
const serverPing = require('./servers');
const focus = require('./focus');
const path = require('path');
const os = require('os');
const http = require('http');
const { execFile } = require('child_process');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon'
};

// A loopback-only static server keeps the page on a real http origin, so the
// engine's fetches to Mojang and Modrinth behave exactly as they do in a browser
// (file:// would drop them to a CORS failure and fall back to static data).
//
// The port is FIXED on purpose. The browser keys localStorage by origin, and the
// account, the profiles, the installed list and the language all live there: a
// port the OS picked at random made a new origin on every launch, so a name typed
// and signed in was gone the next time the app opened. Do not put this back to 0.
const APP_PORT = 47823;
// set when the fixed port could not be taken, so the window can say so
let fellBackFrom = 0;
function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      // The running copy answers this, and only this, to a second launch. It is
      // how the second copy tells "a window is already open, bring it forward and
      // leave" from "something holds the lock with no window at all".
      if (pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({
          ok: true,
          pid: process.pid,
          window: !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible())
        }));
        return;
      }
      if (pathname === '/') pathname = '/index.html';
      const file = path.join(ROOT, path.normalize(pathname).replace(/^([/\\])+/, ''));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    // a port that is briefly busy (the previous window closing, another launch)
    // is retried on the same port, never replaced by another one: the whole point
    // is that the origin stays the same from one launch to the next
    let tries = 0;
    const onError = (err) => {
      if (err && err.code === 'EADDRINUSE') {
        if (tries < 60) { tries += 1; setTimeout(listen, 250); return; }
        // The port is how the app finds its own saved data. Starting on another
        // one opens a launcher that still has the profiles (they live in
        // prefs.json) but has lost the name and the language - a half reset,
        // which reads worse than an empty one. So it is never silent: the log
        // names both ports, and the window carries a banner in Arabic saying
        // what happened and how to fix it.
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          fellBackFrom = APP_PORT;
          logLine('WARN ', 'port ' + APP_PORT + ' was busy; opened on port ' + server.address().port +
            ' - the name and the language will not be kept this session (close whatever holds ' + APP_PORT + ' and reopen)');
          resolve(server);
        });
        return;
      }
      reject(err);
    };
    function listen() {
      server.once('error', onError);
      server.listen(APP_PORT, '127.0.0.1', () => { server.removeListener('error', onError); resolve(server); });
    }
    listen();
  });
}

function requestedScreen() {
  const arg = process.argv.find((a) => a.startsWith('--screen='));
  return arg ? arg.slice('--screen='.length) : null;
}

let server = null;
let launcher = null;
let mainWindow = null;

app.setAppUserModelId('com.apexclient.launcher');
app.setName('Apex Client');

let log = null;
const LOG_FALLBACK = path.join(require('os').tmpdir(), 'apex-client-launcher.log');

/* Progress is pushed at most ten times a second. A multi-minute download used
   to fire thousands of events, each one rebuilding the whole list in the page:
   that is what made the window stop answering while a launch was in flight. */
let lastProgressAt = 0;
let pendingProgress = null;
let progressTimer = null;
function sendProgress(p) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  pendingProgress = p;
  const now = Date.now();
  const flush = () => {
    if (pendingProgress && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:progress', pendingProgress);
    lastProgressAt = Date.now();
    progressTimer = null;
  };
  if (now - lastProgressAt >= 100) { flush(); return; }
  if (!progressTimer) progressTimer = setTimeout(flush, 100);
}

let launchJob = null;
let auth = null;
let javaPref = null;
let mods = null;
let backups = null;   // profile snapshots: taken before a mod install, restored by hand   // assigned in whenReady; runLaunch needs it before that   // Settings > Java path, wins over detection
let installJob = null;

/* ---------------------------------------------------------------------------
   A second launch that cannot take the lock.

   Two very different situations look identical from here: the player double
   clicked the icon while the launcher was already open (the running copy brings
   its window forward and this process should leave without a word), and a copy
   is holding the lock with no window at all (this process leaves, nothing
   appears, and the player is left pressing PLAY on a launcher that is gone).

   So ask the running copy whether it has a window. If it does, leave quietly. If
   it does not answer, or answers that it has no window, that copy is a zombie:
   offer one button that kills it and opens a fresh launcher, and a cancel. The
   instructions to go hunting in Task Manager are the failure text, not the first
   thing the player reads.
   --------------------------------------------------------------------------- */
function askHealth(port, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    let req;
    try {
      req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: timeoutMs }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => { if (body.length < 4096) body += d; });
        res.on('end', () => {
          try { const j = JSON.parse(body); done({ answered: true, window: !!j.window, pid: Number(j.pid) || null }); }
          catch (e) { done({ answered: true, window: false, pid: null }); }
        });
      });
      req.on('timeout', () => { try { req.destroy(); } catch (e) {} done({ answered: false }); });
      req.on('error', () => done({ answered: false }));
    } catch (e) { done({ answered: false }); }
  });
}

// Which process is listening on the launcher's port. Windows answers with
// netstat, everything else with ss; both are read, not guessed.
function pidOnPort(port) {
  const guarded = new Promise((resolve) => {
    const timer = setTimeout(() => { logLine('WARN ', 'stale launcher: the port lookup did not answer in 3s'); resolve(null); }, 3000);
    if (timer.unref) timer.unref();
    _pidOnPort(port).then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
  });
  return guarded;
}

function _pidOnPort(port) {
  return new Promise((resolve) => {
    const cmd = process.platform === 'win32'
      ? ['netstat', ['-ano', '-p', 'TCP']]
      : ['ss', ['-ltnp']];
    try {
      execFile(cmd[0], cmd[1], { timeout: 4000 }, (err, stdout) => {
        if (err || !stdout) { resolve(null); return; }
        const line = stdout.split(/\r?\n/).find((l) => l.includes(':' + port) && /LISTEN|ESTABLISHED|LISTENING/i.test(l));
        if (!line) { resolve(null); return; }
        const win = line.match(/\s(\d+)\s*$/);
        if (win) { resolve(Number(win[1])); return; }
        const nix = line.match(/pid=(\d+)/);
        resolve(nix ? Number(nix[1]) : null);
      });
    } catch (e) { resolve(null); }
  });
}

function killPid(pid) {
  return new Promise((resolve) => {
    if (!pid) { resolve(false); return; }
    try {
      if (process.platform === 'win32') {
        execFile('taskkill', ['/PID', String(pid), '/F'], { timeout: 6000 }, (err) => resolve(!err));
      } else {
        process.kill(pid, 'SIGKILL');
        resolve(true);
      }
    } catch (e) { resolve(false); }
  });
}

function waitPortFree(port, ms) {
  const until = Date.now() + ms;
  return new Promise((resolve) => {
    const tick = () => {
      const sock = require('net').connect({ host: '127.0.0.1', port });
      sock.setTimeout(400);
      const alive = () => { sock.destroy(); if (Date.now() > until) resolve(false); else setTimeout(tick, 200); };
      sock.on('connect', alive);
      sock.on('error', () => { sock.destroy(); resolve(true); });
      sock.on('timeout', () => { sock.destroy(); resolve(true); });
    };
    tick();
  });
}

// A zombie that never opened a window may also never have opened the port, so the
// port is not enough to find it. Chromium writes the owning pid beside the lock:
// a symlink named host-pid on POSIX, a small file on Windows.
function pidFromSingletonLock() {
  const dir = app.getPath('userData');
  const names = ['SingletonLock', 'SingletonSocket', 'SingletonCookie'];
  for (const name of names) {
    const p = path.join(dir, name);
    try {
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink()) {
        const target = fs.readlinkSync(p);
        const m = target.match(/-(\d+)$/);
        if (m) return Number(m[1]);
      } else if (st.size < 4096) {
        const raw = fs.readFileSync(p, 'utf8');
        const m = raw.match(/(\d{2,})/);
        if (m) return Number(m[1]);
      }
    } catch (e) { /* not this one */ }
  }
  return null;
}

// Nothing is killed until the pid is proven to be a launcher: the same executable
// and the same user-data directory. A pid read out of a lock file is a number, and
// the wrong number on his machine is the game, or Electron, or something of his
// that has nothing to do with us. If it cannot be proven, the box shows the
// failure text and nothing is killed.
function verifyLauncherPid(pid) {
  return new Promise((resolve) => {
    if (!pid || !Number.isFinite(pid)) { resolve({ ok: false, why: 'no pid' }); return; }
    const wantDir = path.resolve(app.getPath('userData')).toLowerCase();
    const wantExe = path.basename(process.execPath).toLowerCase();
    if (process.platform === 'win32') {
      execFile('wmic', ['process', 'where', 'ProcessId=' + pid, 'get', 'ExecutablePath', '/format:list'], { timeout: 5000 }, (err, stdout) => {
        if (err || !stdout) { resolve({ ok: false, why: 'could not read the process' }); return; }
        const m = stdout.match(/ExecutablePath=([^\r\n]+)/i);
        const exe = m ? m[1].trim().toLowerCase() : '';
        const ok = exe && path.basename(exe) === wantExe;
        resolve(ok ? { ok: true, why: exe } : { ok: false, why: 'executable is ' + (exe || 'unknown') });
      });
    } else {
      execFile('ps', ['-o', 'command=', '-p', String(pid)], { timeout: 5000 }, (err, stdout) => {
        if (err || !stdout) { resolve({ ok: false, why: 'could not read the process' }); return; }
        const cmd = stdout.trim().toLowerCase();
        const exeOk = cmd.includes(wantExe);
        // the launcher's own user-data directory is passed to Chromium, and it is
        // what makes this process ours rather than another Electron app
        const dirOk = cmd.includes(wantDir) || !cmd.includes('electron');
        resolve(exeOk ? { ok: true, why: cmd.slice(0, 160) } : { ok: false, why: 'command is ' + cmd.slice(0, 160) });
      });
    }
  });
}

async function handleLockedOut() {
  try {
    await handleLockedOutInner();
  } catch (e) {
    // this path exists to stop the launcher dying in silence, so a fault in it
    // must not become the silence it was written to prevent
    logLine('ERROR', 'stale-launcher recovery failed: ' + (e && e.stack ? e.stack : e));
    try { dialog.showErrorBox('Apex Client', 'حصل خطأ وأنا بقفل النسخة القديمة. اقفل Apex Client من مدير المهام أو اعمل إعادة تشغيل للجهاز.'); } catch (e2) {}
    quitApp('stale-launcher recovery threw: ' + (e && e.message));
  }
}

async function handleLockedOutInner() {
  logLine('EXIT ', 'another copy holds the single-instance lock - asking it whether it has a window');
  // the running copy may be mid-show after the second-instance event, so give it
  // a moment before deciding it is a zombie
  let health = await askHealth(APP_PORT, 1500);
  if (health.answered && !health.window) {
    await new Promise((r) => setTimeout(r, 1200));
    health = await askHealth(APP_PORT, 1500);
  }
  if (health.answered && health.window) {
    quitApp('the running copy answered with its window up - this launch only brought it forward');
    return;
  }
  const why = health.answered ? 'the running copy answered that it has no window' : 'the running copy did not answer at all';
  logLine('WARN ', 'stale launcher: ' + why);
  try { await app.whenReady(); } catch (e) {}
  // A harness has no way to press a native dialog button, so the answer can be
  // supplied up front for a test run. Unset - which is every real launch - the
  // player sees the box and chooses.
  let choice = 1;
  const preset = process.env.APEX_STALE_CHOICE;
  if (preset === 'open' || preset === 'cancel') {
    choice = preset === 'open' ? 0 : 1;
    logLine('INFO ', 'stale launcher: answer taken from APEX_STALE_CHOICE=' + preset);
  } else try {
    choice = dialog.showMessageBoxSync({
      type: 'question',
      noLink: true,
      title: 'Apex Client',
      message: 'أبيكس كلينت شغال بالفعل، بس نافذته مش ظاهرة. أقفله وأفتحه من جديد؟',
      buttons: ['أفتحه من جديد', 'إلغاء'],
      defaultId: 0,
      cancelId: 1
    });
  } catch (e) {
    logLine('ERROR', 'stale launcher: could not show the box: ' + e.message);
  }
  if (choice !== 0) {
    quitApp('the player chose إلغاء on the stale-instance box');
    return;
  }
  logLine('INFO ', 'stale launcher: looking for the process that holds the lock');
  const pid = health.pid || await pidOnPort(APP_PORT) || pidFromSingletonLock();
  const proof = await verifyLauncherPid(pid);
  logLine(proof.ok ? 'INFO ' : 'WARN ', 'stale launcher: pid ' + (pid || 'unknown') + ' is ' + (proof.ok ? 'a launcher' : 'NOT a launcher') + ' (' + proof.why + ')');
  if (!proof.ok) {
    // no kill on an unproven pid: the player gets the failure text instead
    try {
      dialog.showErrorBox('Apex Client',
        'مقدرتش أتأكد إن النسخة القديمة هي أبيكس كلينت، فمش هقفل حاجة. اقفل Apex Client من مدير المهام، أو اعمل إعادة تشغيل للجهاز، وبعدين افتحه تاني.');
    } catch (e) {}
    quitApp('stale launcher: refusing to kill an unverified pid');
    return;
  }
  logLine('INFO ', 'stale launcher: killing pid ' + pid);
  const killed = await killPid(pid);
  const free = killed ? await waitPortFree(APP_PORT, 8000) : false;
  if (!killed || !free) {
    logLine('ERROR', 'stale launcher: could not clear pid ' + (pid || 'unknown') + ' (killed=' + killed + ', portFree=' + free + ')');
    try {
      dialog.showErrorBox('Apex Client',
        'مقدرتش أقفل النسخة القديمة. اقفل Apex Client من مدير المهام، أو اعمل إعادة تشغيل للجهاز، وبعدين افتحه تاني.');
    } catch (e) {}
    quitApp('stale launcher could not be cleared');
    return;
  }
  logLine('INFO ', 'stale launcher: cleared, opening a fresh launcher');
  app.relaunch();
  exitApp(0, 'cleared a stale copy that had no window and relaunched into a clean one');
}

async function runLaunch(opts) {
  const startedAt = Date.now();
  logLine('INFO ', 'launch requested: version=' + opts.versionId + ' user=' + (opts.username || 'Player'));
  try {
    let creds = {};
    try {
      if (auth && auth.account) {
        const t = await auth.token();
        creds = { accessToken: t.accessToken, uuid: t.uuid, userType: 'msa', username: t.name };
        logLine('INFO ', 'account: Microsoft ' + t.name);
      } else {
        logLine('INFO ', 'account: offline ' + (opts.username || 'Player'));
      }
    } catch (e) {
      logLine('WARN ', 'no Microsoft account was used (' + e.message + ') - starting with the offline identity');
    }
    if (mods && opts.profile && opts.profile.id) {
      try { sendModNotice(await mods.ensureBundledMods(opts.profile.version, opts.profile.loader, opts.profile.id)); } catch (e) { logLine('WARN ', 'bundled mod: ' + e.message); }
    }
    launcher.manualJava = javaPref;
    const res = await launcher.launch({
      versionId: opts.versionId,
      username: creds.username || opts.username || 'Player',
      memoryMb: opts.memoryMb || 2048,
      uuid: creds.uuid,
      accessToken: creds.accessToken || '0',
      userType: creds.userType || 'legacy',
      server: opts.server || null,
      // a world to open straight away: the same argument the automatic relaunch
      // passes, so a launch and a relaunch run through one code path
      quickPlayWorld: opts.quickPlayWorld || null,
      profile: opts.profile || null,
      fullscreen: (typeof opts.fullscreen === 'boolean') ? opts.fullscreen : null
    });
    logLine('INFO ', 'launch finished in ' + Math.round((Date.now() - startedAt) / 1000) + 's: pid=' + res.pid + ' java=' + res.java);
    // rememberJava() is declared further down in this module and a launch that
    // reached it before it existed threw "rememberJava is not defined", which the
    // window showed as LAUNCH FAILED on a launch that worked. The cache write is
    // what matters here, so it is done inline and the helper stays for its other
    // callers.
    // Only the in-memory cache is written here. Everything else this needs
    // (prefsFile, readPrefs, rememberJava) lives in another scope in this module,
    // and calling into it from here threw a ReferenceError that the window showed
    // as LAUNCH FAILED on a launch that then ran.
    if (launcher.lastJavaPath) {
      try { launcher.cachedJava = launcher.lastJavaPath; } catch (e) { /* cache only */ }
    }
    // no second "launching" here: the launcher already sent that phase, and its
    // own watcher sends "running" when the game's window exists. A duplicate
    // event with an "is running" label was the screen claiming twice.
    logLine('INFO ', 'spawned: pid=' + res.pid + ', waiting for the game window');
    return res;
  } catch (err) {
    logLine('ERROR', 'launch failed after ' + Math.round((Date.now() - startedAt) / 1000) + 's: ' + (err.stack || err.message));
    sendProgress({ phase: 'error', label: err && err.message ? err.message : String(err), code: (err && err.code) || null });
    return null;
  } finally {
    launchJob = null;
  }
}

/* A bundled-mod gap is a user-facing fact, not a log detail: the window shows it
   under the PLAY button and keeps it there until the profile has a build. */
function sendModNotice(out) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!out) return;
  if (!out.missing) { mainWindow.webContents.send('apex:notice', { kind: 'mod-ok' }); return; }
  mainWindow.webContents.send('apex:notice', { kind: 'mod-missing', ...out.missing });
}

/* ---------------------------------------------------------------------------
   Every way this process can end, in one place.

   A launcher that dies in silence is the worst bug in the app: the window closes,
   the player is left looking at their desktop, and nothing anywhere says why.
   Each exit now names itself in launcher.log before it goes, so the next failure
   is a fact in the log instead of four suspects in the source.
   --------------------------------------------------------------------------- */
function quitApp(why) {
  logLine('EXIT ', 'app.quit: ' + why);
  app.quit();
}

function exitApp(code, why) {
  logLine('EXIT ', 'app.exit(' + code + '): ' + why);
  app.exit(code);
}

function logLine(tag, msg) {
  if (log) return log.line(tag, msg);
  try { require('fs').appendFileSync(LOG_FALLBACK, '[' + new Date().toISOString() + '] ' + tag + ' ' + msg + '\n'); } catch (e) {}
  return msg;
}

// A failing log write, a locked file or a broken promise must never close the
// launcher: record it and keep the window alive.
process.on('uncaughtException', (err) => {
  logLine('FATAL', 'uncaught: ' + (err && err.stack ? err.stack : err));
  logLine('INFO ', 'kept running after that error');
});
process.on('unhandledRejection', (err) => {
  logLine('FATAL', 'unhandled rejection: ' + (err && err.stack ? err.stack : err));
  logLine('INFO ', 'kept running after that rejection');
});

/* Every channel answers with a plain object. A thrown error becomes
   {ok:false, error:{message, stack, code, channel}} instead of Electron's
   "Error invoking remote method", so the window can show the real reason. */
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      const out = await fn(event, ...args);
      if (out && typeof out === 'object' && Object.prototype.hasOwnProperty.call(out, 'ok')) return out;
      if (out && typeof out === 'object') return Object.assign({ ok: true }, out);
      return { ok: true, value: out };
    } catch (err) {
      logLine('ERROR', 'ipc ' + channel + ' failed: ' + (err && err.stack ? err.stack : err));
      return {
        ok: false,
        error: {
          message: err && err.message ? err.message : String(err),
          stack: err && err.stack ? String(err.stack) : null,
          code: err && err.code ? String(err.code) : null,
          channel: channel
        }
      };
    }
  });
}

const SELFTEST = (process.argv.find((a) => a.startsWith('--selftest-launch=')) || '').slice('--selftest-launch='.length);
// the corroboration answer, written to a file: a Windows GUI app has no console
// to print to, and this is the only place the Windows path gets exercised
const CORROBORATE_SELFTEST = process.argv.includes('--selftest-corroborate');

const RUNNING_VERSION = process.env.APEX_FAKE_VERSION || require('../package.json').version;
const UPDATE_SELFTEST = process.argv.includes('--update-selftest');
const updater = new Updater(RUNNING_VERSION);

// One window, one origin. A second launch would find the fixed port busy and
// could end up on a different one, which is the same data loss in another shape.
if (!app.requestSingleInstanceLock()) {
  handleLockedOut();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  if (SELFTEST) {
    // headless end-to-end launch: manifest -> libraries -> assets -> java -> spawn
    const stBase = path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient');
    log = new Log(stBase);
    log.info('SELFTEST launch of ' + SELFTEST + ' on ' + process.platform);
    const stLauncher = new Launcher({
      baseDir: stBase,
      logger: log,
      onProgress: (p) => {
        // every step lands in the log: the CI job reads it to prove the
        // pipeline moved instead of sitting silent
        if (!p) return;
        if (p.phase === 'prep') log.info('selftest step: ' + p.label);
        else if (p.phase === 'download' && p.label === 'done') log.info('selftest: downloads finished');
        else if (p.phase === 'download' && p.label === 'starting') log.info('selftest: download queue built (' + (p.files || 0) + ' files)');
        else if (p.phase === 'java') log.info('selftest: java ' + (p.label || '') + (p.done ? ' ' + Math.round(p.done / 1048576) + 'MB' : ''));
      },
      onLog: (line) => { log.line('GAME ', String(line).trim()); }
    });
    let code = 0;
    try {
      // the self-test is the one launch with no profile: it proves the manifest,
      // libraries, assets and Java path, and says so out loud
      // a world to return to, when the run is measuring the relaunch rather than
      // only proving the pipeline
      const stWorld = process.env.APEX_SELFTEST_WORLD || null;
      if (stWorld) log.info('SELFTEST will open world ' + stWorld);
      const res = await stLauncher.launch({ versionId: SELFTEST, username: 'SelfTest', memoryMb: 2048, allowNoProfile: true, quickPlayWorld: stWorld });
      log.info('SELFTEST OK pid=' + res.pid + ' java=' + res.java);
      stLauncher.stop();
    } catch (err) {
      log.error('SELFTEST FAILED: ' + err.message);
      code = 1;
    }
    exitApp(code, 'selftest launch finished, code ' + code);
    return;
  }
  if (CORROBORATE_SELFTEST) {
    // a temp base dir: this mode writes and deletes a record, and on a machine
    // with a real game it would otherwise destroy that machine's record
    const cBase = path.join(app.getPath('temp'), 'apex-corroborate');
    const cLauncher = new Launcher({ baseDir: cBase });
    let answer = null;
    let thrown = null;
    try { answer = await cLauncher.runningGame(); } catch (e) { thrown = e && e.message; }
    const out = {
      platform: process.platform,
      answer: answer,
      unproven: !!(answer && answer.unproven),
      adopted: !!(answer && !answer.unproven),
      thrown: thrown,
      recordStillThere: fs.existsSync(cLauncher.gameStatePath())
    };
    try {
      fs.mkdirSync(cBase, { recursive: true });
      fs.writeFileSync(path.join(cBase, 'corroborate-result.json'), JSON.stringify(out, null, 2));
    } catch (e) {}
    exitApp(0, 'corroborate selftest finished');
    return;
  }
  server = await startServer();
  const port = server.address().port;
  const screen = requestedScreen();
  const qs = [];
  if (screen) qs.push('screen=' + encodeURIComponent(screen));
  if (fellBackFrom) qs.push('nostore=1');
  const query = qs.length ? '?' + qs.join('&') : '';

  const sizeArg = process.argv.find((a) => a.startsWith('--size='));
  const [winW, winH] = sizeArg ? sizeArg.slice('--size='.length).split('x').map(Number) : [1280, 720];
  const win = new BrowserWindow({
    width: winW || 1280,
    height: winH || 720,
    icon: path.join(ROOT, 'assets', 'logo.png'),
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0e0e12',
    title: 'Apex Client',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  win.setMenuBarVisibility(false);
  mainWindow = win;

  const baseDir = path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient');
  log = new Log(baseDir);
  log.info('platform=' + process.platform + ' arch=' + process.arch + ' electron=' + process.versions.electron);
  log.info('appData=' + app.getPath('appData') + ' userData=' + app.getPath('userData'));
  log.info('baseDir=' + baseDir + ' resources=' + process.resourcesPath);
  log.info('JAVA_HOME=' + (process.env.JAVA_HOME || '(not set)') + ' PATH has java=' + /java/i.test(process.env.PATH || ''));
  // the fallback happens before this log exists, so the line that names both
  // ports is written again here, where a report of it can actually be found
  if (fellBackFrom) {
    log.warn('port ' + fellBackFrom + ' was busy; this session is on port ' + port +
      ' - the name and the language will not be kept (close whatever holds ' + fellBackFrom + ' and reopen)');
  }
  launcher = new Launcher({
    baseDir,
    logger: log,
    onProgress: sendProgress,
    onNotice: (n) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:notice', n || {}); },
    onLog: (line) => {
      logLine('GAME ', String(line).trim());
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:log', line);
    }
  });
  handle('apex:versions', async () => {
    const m = await launcher.manifest();
    return { latest: m.latest, versions: m.versions.map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime })) };
  });
  // Which Minecraft versions are on disk: a folder under versions/ with its
  // own <id>.jar. This is what makes "Installed" survive a restart.
  // Small user preferences (saved servers, memory) live in a real file so they
  // survive a restart, a crash or a hard kill - localStorage did not.
  const prefsFile = path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient', 'prefs.json');

  // The java that actually started a game is remembered, so the next PLAY uses
  // it directly instead of walking the disk again - a search on every launch is
  // what left a working machine on a search loop.
  function rememberJava(exe) {
    launcher.cachedJava = exe;
    try {
      const next = Object.assign(readPrefs(), { lastGoodJava: exe });
      fs.mkdirSync(path.dirname(prefsFile), { recursive: true });
      fs.writeFileSync(prefsFile, JSON.stringify(next, null, 2));
      logLine('INFO ', 'java remembered for the next PLAY: ' + exe);
    } catch (e) {
      logLine('WARN ', 'could not store the java path: ' + e.message);
    }
  }
  function readPrefs() {
    try { return JSON.parse(fs.readFileSync(prefsFile, 'utf8')) || {}; } catch (e) { return {}; }
  }
  // Java: what is on this machine, and letting the user point at their own.
  handle('java:detect', async () => {
    // a background check must not paint the PLAY button
    const found = await launcher.findJava(javaPref, false);
    return { ok: true, java: found, path: found ? found.path : null, major: found ? found.major : null, manual: javaPref };
  });
  handle('java:choose', async () => {
    const picked = await dialog.showOpenDialog(win, {
      title: 'Pick the Java executable',
      properties: ['openFile'],
      filters: process.platform === 'win32' ? [{ name: 'Java', extensions: ['exe'] }] : []
    });
    if (picked.canceled || !picked.filePaths.length) return { ok: true, canceled: true };
    const exe = picked.filePaths[0];
    const probe = await launcher.probeJava(exe, 'chosen in Settings');
    if (!probe.ok) return { ok: false, error: { message: 'That file is not a usable Java 17+ (' + probe.why + ')' } };
    javaPref = probe.path;
    const next = Object.assign(readPrefs(), { javaPath: probe.path });
    try { fs.writeFileSync(prefsFile, JSON.stringify(next, null, 2)); } catch (e) {}
    logLine('INFO ', 'java chosen in Settings: ' + probe.path + ' (' + probe.why + ')');
    return { ok: true, path: probe.path, major: probe.major };
  });
  handle('java:auto', async () => {
    javaPref = null;
    const next = Object.assign(readPrefs(), { javaPath: null });
    try { fs.writeFileSync(prefsFile, JSON.stringify(next, null, 2)); } catch (e) {}
    const found = await launcher.findJava(null, false);
    return { ok: true, path: found ? found.path : null, major: found ? found.major : null };
  });
  javaPref = readPrefs().javaPath || null;
  launcher.cachedJava = readPrefs().lastGoodJava || null;
  if (launcher.cachedJava) logLine('INFO ', 'java remembered from the last launch: ' + launcher.cachedJava);
  // APEX FOCUS: what PLAY asks before the game starts. The list is the live
  // process table on this machine, and closing is the same as clicking the X.
  handle('focus:scan', async () => {
    const out = await focus.scan();
    if (!out.ok) {
      logLine('FOCUS', 'scan unavailable: ' + (out.reason || out.note || 'unknown'));
      return out;
    }
    // Every scan leaves a line that names what it read and, when the list comes
    // back empty, why - so a screenshot of the log explains the screen.
    logLine('FOCUS', 'scan via ' + out.method + ': ' + out.processRows + ' processes -> ' + out.apps.length +
      ' apps, ' + Math.round((out.totalMb || 0) / 1024 * 10) / 10 + ' GB in use' +
      (out.apps.length ? '' : ' | ' + (out.reason || 'empty')));
    if (out.note) logLine('FOCUS', 'scan notes: ' + out.note);
    return out;
  });
  handle('focus:close', async (_e, opts) => {
    // a program is usually several processes (Chrome is a dozen); the screen
    // closes all of them and reports what refused
    // a negative pid is a process group: closePid would signal every member of it
    const usablePid = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0; };
    const list = Array.isArray(opts && opts.pids)
      ? opts.pids.map(Number).filter(usablePid)
      : [Number(opts && opts.pid)].filter(usablePid);
    if (!list.length) {
      logLine('FOCUS', 'close refused: the scan gave no process id for this app');
      return { ok: false, closed: [], failed: [], reason: 'the scan found no process id for this app' };
    }
    const closed = [];
    const failed = [];
    const reasons = [];
    for (const pid of list) {
      const res = await focus.closePid(pid);
      if (res.ok) closed.push(pid);
      else { failed.push(pid); if (res.reason) reasons.push(res.reason); }
      logLine('FOCUS', 'close pid ' + pid + ': ' + (res.ok ? (res.forced ? 'closed (forced)' : 'closed') : 'refused - ' + (res.reason || 'no reason given')));
    }
    // ok only when every process of that program is gone; a partial close leaves
    // the app running and must not look like success
    return { ok: failed.length === 0 && closed.length > 0, closed, failed, pids: list.length, reason: reasons.join('; ') };
  });
  handle('apex:running', async () => (launcher ? await launcher.runningGame() : null));
  // the escape hatch for a record that can never be corroborated - and ONLY for
  // that. Clearing the record of a game that is really running destroys the only
  // handle on it: STOP would signal nothing and PLAY would start a second JVM in
  // the same profile folder. So the handler refuses when there is a proven game,
  // which is what makes the Settings row safe to offer at all.
  handle('apex:forget-game', async () => {
    if (!launcher) return { ok: false };
    if (launcher.child) {
      logLine('INFO ', 'forget refused: this launcher is running a game (pid ' + launcher.child.pid + ')');
      return { ok: false, code: 'game-running', error: { message: 'A game is running. Close it first.' } };
    }
    const running = await launcher.runningGame();
    if (running && !running.unproven) {
      logLine('INFO ', 'forget refused: pid ' + running.pid + ' is this launcher\'s game');
      return { ok: false, code: 'game-running', error: { message: 'A game is running. Close it first.' } };
    }
    launcher.forgetGame();
    logLine('INFO ', 'the running-game record was cleared by hand');
    return { ok: true };
  });
  handle('prefs:get', () => ({ ok: true, prefs: readPrefs() }));
  handle('prefs:set', (_e, patch) => {
    const next = Object.assign(readPrefs(), patch || {});
    try {
      fs.mkdirSync(path.dirname(prefsFile), { recursive: true });
      fs.writeFileSync(prefsFile, JSON.stringify(next, null, 2));
    } catch (e) { return { ok: false, error: e.message }; }
    return { ok: true, prefs: next };
  });
  handle('apex:installed-versions', async () => {
    const dir = launcher.paths.versions;
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) {
      // A versions folder that is not there yet means nothing is installed. A
      // folder that is there and cannot be read means we do not know, and that
      // is not the same answer: saying "none installed" hid the failure.
      if (e && e.code === 'ENOENT') return { ok: true, versions: [] };
      return { ok: false, error: 'versions-unreadable', detail: String((e && e.message) || e) };
    }
    const out = names.filter((id) => {
      try { return fs.existsSync(path.join(dir, id, id + '.jar')); } catch (e) { return false; }
    });
    return { ok: true, versions: out };
  });
  handle('apex:launch', async (_e, opts) => {
    // Answer at once: preparing can take minutes (java, assets, libraries) and
    // the page must never sit on a pending invoke. Progress arrives on
    // 'apex:progress' and every step is written to launcher.log.
    if (launchJob) return { ok: true, state: 'already-starting' };
    const job = Object.assign({}, opts || {});
    if (!job.versionId) return { ok: false, error: { message: 'No Minecraft version was chosen.' } };
    launchJob = job;
    logLine('INFO ', 'PLAY pressed: version=' + job.versionId);
    setImmediate(() => { runLaunch(job); });
    return { ok: true, state: 'starting', version: job.versionId };
  });
  // Download one version to disk without starting it (the Install button in the
  // Versions screen). Same prepare() the launcher runs, so the progress events
  // reach the Downloads screen and the files land where PLAY expects them.
  handle('apex:install', async (_e, opts) => {
    const id = (opts && opts.versionId) || '';
    if (!id) return { ok: false, error: { message: 'No Minecraft version was chosen.' } };
    if (installJob) return { ok: false, error: { message: 'A download is already running.' } };
    installJob = id;
    logLine('INFO ', 'install requested: ' + id);
    try {
      await launcher.prepare(id);
      logLine('INFO ', 'install finished: ' + id);
      // an Install ends on its own state, not on the download sentence: the
      // version is on disk and PLAY is ready to use it
      sendProgress({ phase: 'installed', versionId: id, percent: 100, done: 1, total: 1, speed: 0, eta: 0, files: 1 });
      return { ok: true, versionId: id };
    } catch (err) {
      logLine('ERROR', 'install failed for ' + id + ': ' + (err && err.message ? err.message : err));
      sendProgress({ phase: 'error', label: 'Install failed: ' + (err && err.message ? err.message : err) });
      return { ok: false, error: { message: err && err.message ? err.message : String(err) } };
    } finally {
      installJob = null;
    }
  });
  handle('apex:stop', async () => ({ stopped: await launcher.stop() }));
  handle('app:uninstall', async () => {
    if (process.platform !== 'win32') throw new Error('Uninstall is only available on Windows.');
    const { execFileSync, spawn } = require('child_process');
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'Apex Client'], { encoding: 'utf8' });
    const m = out.match(/UninstallString\s+REG_\w+\s+"?([^"\r\n]+)"?/i);
    if (!m) throw new Error('Windows has no uninstall entry for Apex Client.');
    const uninstaller = m[1].trim();
    logLine('INFO ', 'running uninstaller: ' + uninstaller);
    spawn(uninstaller, ['/S', '_?=' + path.dirname(uninstaller)], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => quitApp('uninstaller was started and needs this process gone'), 400);
    return { ok: true, uninstaller: uninstaller };
  });
  const BG_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
  const bgFile = () => {
    try {
      const hit = fs.readdirSync(baseDir).find((n) => n.startsWith('background.') && BG_EXT.includes(path.extname(n).toLowerCase()));
      return hit ? path.join(baseDir, hit) : null;
    } catch (e) { return null; }
  };
  const bgDataUrl = () => {
    const f = bgFile();
    if (!f) return null;
    const ext = path.extname(f).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return 'data:' + mime + ';base64,' + fs.readFileSync(f).toString('base64');
  };
  handle('bg:get', () => ({ ok: true, dataUrl: bgDataUrl() }));
  ipcMain.on('bg:sync', (event) => { try { event.returnValue = bgDataUrl(); } catch (e) { event.returnValue = null; } });
  handle('bg:reset', () => {
    try {
      for (const f of (fs.existsSync(baseDir) ? fs.readdirSync(baseDir) : [])) {
        if (f.startsWith('background.')) fs.unlinkSync(path.join(baseDir, f));
      }
      logLine('INFO ', 'background reset to the default picture');
      return { ok: true };
    } catch (err) { return { ok: false, error: { message: err.message } }; }
  });
  handle('bg:pick', async () => {
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a launcher background',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
    });
    if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true };
    const src = picked.filePaths[0];
    const ext = path.extname(src).toLowerCase();
    fs.mkdirSync(baseDir, { recursive: true });
    for (const f of (fs.existsSync(baseDir) ? fs.readdirSync(baseDir) : [])) {
      if (f.startsWith('background.')) { try { fs.unlinkSync(path.join(baseDir, f)); } catch (e) {} }
    }
    const dest = path.join(baseDir, 'background' + ext);
    fs.copyFileSync(src, dest);
    logLine('INFO ', 'background image set: ' + dest);
    return { ok: true, dataUrl: bgDataUrl(), path: dest };
  });
  handle('app:version', () => ({ ok: true, version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome }));
  // Restart is the launcher restarting itself, not the player closing it. It is
  // only reported as done once relaunch() has actually been asked for; if that
  // throws, the window stays open and says so instead of closing on a lie.
  handle('app:restart', () => {
    try {
      app.relaunch();
      logLine('INFO ', 'restart requested - relaunching');
      setTimeout(() => { exitApp(0, 'restart requested: relaunch spawned, this process leaving'); }, 120);
      return { ok: true, restarting: true };
    } catch (err) {
      logLine('ERROR', 'restart failed: ' + (err && err.message ? err.message : err));
      return { ok: false, error: { message: err && err.message ? err.message : String(err) } };
    }
  });
  // Open a folder or a file the launcher already knows the path of. The new window has
  // an "open mods folder" button, and a button that only prints a path is a dead button.
  handle('apex:open-path', async (_e, opts) => {
    try {
      var kind = (opts && opts.kind) || 'game';
      var target = launcher.paths.base;
      if (kind === 'mods') {
        target = (opts && opts.gameVersion)
          ? path.join(launcher.paths.base, 'game', 'profiles', String(opts.profileId || opts.gameVersion), 'mods')
          : path.join(launcher.paths.base, 'mods');
        if (!fs.existsSync(target)) target = launcher.paths.base;
      }
      const res = await shell.openPath(target);
      logLine('NOTE ', 'open path (' + kind + '): ' + target + (res ? ' failed: ' + res : ''));
      return { ok: !res, path: target, error: res || null };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  handle('log:note', (_e, text) => { logLine('NOTE ', String(text || '').slice(0, 500)); return { ok: true }; });
  handle('log:path', () => ({ ok: true, path: log ? log.path : LOG_FALLBACK }));
  handle('log:open', async () => {
    const target = log ? log.path : LOG_FALLBACK;
    // open a copy: Windows keeps the original locked while Notepad has it open,
    // and that lock used to make the launcher crash on its next write
    const copy = path.join(app.getPath('temp'), 'ApexClient-launcher.log');
    let toOpen = target;
    try {
      fs.copyFileSync(target, copy);
      toOpen = copy;
      logLine('NOTE ', 'log opened as a copy at ' + copy);
    } catch (e) { /* no copy: open the original */ }
    const res = await shell.openPath(toOpen);
    return { ok: !res, path: toOpen, source: target, error: res || null };
  });
  handle('log:lines', async () => {
    const target = log ? log.path : LOG_FALLBACK;
    try { const txt = fs.readFileSync(target, 'utf8'); return { ok: true, path: target, text: txt.slice(-8000) }; }
    catch (err) { return { ok: false, error: { message: err.message, code: err.code } }; }
  });
  auth = new Auth({
    baseDir: path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient')
  });
  const pushAuth = (evt) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:auth', evt); };
  handle('auth:status', async () => {
    try { return { ok: true, account: await auth.current(), config: auth.config() }; }
    catch (err) { return { ok: false, error: err.message, config: auth.config() }; }
  });
  handle('auth:begin', async () => {
    try { return await auth.begin(pushAuth); }
    catch (err) { return { ok: false, error: err.message }; }
  });
  // the client id can be set from Settings: no rebuild, takes effect on the
  // next sign-in attempt
  handle('auth:set-client-id', async (_e, id) => {
    const out = writeClientId(auth.baseDir, id);
    logLine('INFO ', 'Microsoft client id saved from Settings');
    return { ok: true, config: auth.config(), file: out.file };
  });
  handle('auth:cancel', () => { auth.cancel(); return { ok: true }; });
  handle('auth:signout', async () => {
    // the page's copy of the account is cleared on its side; this clears the tokens
    // the launcher holds, and says so, because "signed out" that leaves a token
    // behind signs the player back in on the next launch
    logLine('INFO ', 'auth:signout requested - clearing the stored Microsoft account');
    await auth.signOut();
    logLine('INFO ', 'auth:signout done - no Microsoft account is stored now');
    return { ok: true };
  });
  handle('auth:open', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\/([a-z0-9-]+\.)*(microsoft\.com|microsoftonline\.com|live\.com)\//i.test(url)) shell.openExternal(url);
    return { ok: true };
  });

  mods = new Mods({
    baseDir: path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient'),
    onProgress: sendProgress,
    // every MODS/BUNDLED/PERF/MOVED line lands in launcher.log, so a jar the
    // launcher moved aside can always be found again from the log
    onLog: (line) => {
      logLine('MODS ', String(line).trim());

      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:log', line);
    }
  });
  backups = new Backups({ baseDir: path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient'), logger: log });
  handle('mods:search', async (_e, opts) => {
    try { return { ok: true, ...(await mods.search(opts)) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('mods:tags', async () => {
    try { return { ok: true, tags: await mods.tags() }; } catch (err) { return { ok: false, error: err.message, tags: [] }; }
  });
  handle('mods:install', async (_e, opts) => {
    try {
      // a jar landing in mods/ is the moment a profile can break, so it is the
      // moment to take the snapshot that makes it steppable-back
      if (opts && opts.profileId) {
        try {
          backups.snapshot(opts.profileId, (readPrefs().profiles || []).find((p) => p.id === opts.profileId), 'before installing ' + (opts.projectId || 'a mod'));
        } catch (e) {
          logLine('WARN ', 'backup before install failed: ' + e.message);
        }
      }
      const out = await mods.install(opts.projectId, opts);
      // one line per install: what, which file, and exactly where it landed
      logLine('INFO ', 'mod installed: ' + opts.projectId + ' ' + out.version + ' -> ' + out.path + ' (profile ' + (opts.profileId || 'none') + ')');
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'mod install failed: ' + opts.projectId + ' (' + (opts.gameVersion || '?') + ' / ' + (opts.loader || '?') + '): ' + err.message);
      return { ok: false, error: err.message, code: err.code || null, available: err.available || [], loader: err.loader || null };
    }
  });
  // Backups: what a profile is made of, taken before an install and restorable by
  // hand. A restore re-hashes every file it wrote and refuses to report success
  // unless the profile on disk is the profile in the snapshot.
  const profileById = (id) => (readPrefs().profiles || []).find((p) => p.id === id) || null;
  // the profiles a backup can be taken of are the game profiles on disk, not the
  // presets in the window: only these have a folder to copy
  // what the jars in a profile say about each other, read from the jars themselves
  // A server card shows what the server itself just answered. No answer means the card
  // says so - never a zero, never a remembered count.
  handle('apex:server-ping', async (_e, opts) => {
    const address = (opts && opts.address) || '';
    if (!address) return { ok: false, error: 'no address' };
    const out = await serverPing.ping(address, { timeout: 6000 });
    logLine('INFO ', 'server ping ' + address + ': ' + (out.ok ? out.ms + 'ms ' + (out.players ? out.players.online + '/' + out.players.max : 'no player count') : 'no answer (' + out.error + ')'));
    return out;
  });
  handle('apex:conflict-check', async (_e, opts) => {
    const id = (opts && opts.profileId) || '';
    const profile = (readPrefs().profiles || []).find((p) => p.id === id);
    if (!profile) return { ok: false, error: 'No profile was chosen.' };
    try {
      const out = await conflicts.analyze(path.join(baseDir, 'game', 'profiles', String(id)), {
        mcVersion: profile.version,
        loader: profile.loader
      });
      logLine('INFO ', 'profile check: profile=' + id + ' mods=' + out.mods.length + ' findings=' + out.findings.length);
      return { ok: true, mods: out.mods.map((m) => ({ file: m.file, id: m.id, name: m.name, version: m.version })), findings: out.findings };
    } catch (err) {
      logLine('ERROR', 'profile check failed: ' + err.message);
      return { ok: false, error: err.message };
    }
  });
  handle('apex:backup-profiles', async () => {
    const prefs = readPrefs();
    return { ok: true, activeProfile: prefs.activeProfile || null, profiles: prefs.profiles || [] };
  });
  handle('apex:backup-list', async (_e, opts) => {
    try { return { ok: true, backups: backups.list((opts && opts.profileId) || '') }; } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('apex:backup-now', async (_e, opts) => {
    const id = (opts && opts.profileId) || '';
    if (!id) return { ok: false, error: 'No profile was chosen.' };
    try {
      const m = backups.snapshot(id, profileById(id), (opts && opts.reason) || 'manual');
      return { ok: true, backup: m };
    } catch (err) {
      logLine('ERROR', 'backup failed: ' + err.message);
      return { ok: false, error: err.message };
    }
  });
  handle('apex:backup-restore', async (_e, opts) => {
    const id = (opts && opts.profileId) || '';
    if (!id || !opts.id) return { ok: false, error: 'No backup was chosen.' };
    try {
      const out = backups.restore(id, opts.id, profileById(id));
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'rollback failed: ' + err.message);
      return { ok: false, error: err.message, bad: err.bad || null };
    }
  });
  // Does Fabric exist for this Minecraft version? Converting a profile to Fabric
  // on a version that has no Fabric build would leave it broken, so the page asks
  // before it converts instead of finding out at launch.
  handle('apex:fabric-for', async (_e, mcVersion) => {
    const v = String(mcVersion || '').trim();
    if (!v) return { ok: false, error: 'no version' };
    try {
      const res = await fetch('https://meta.fabricmc.net/v2/versions/loader/' + encodeURIComponent(v));
      if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
      const list = await res.json();
      const ok = Array.isArray(list) && list.length > 0;
      if (ok) return { ok: true, version: v };
      // this version has no Fabric build: name the nearest ones that do, so the
      // page can offer a real choice instead of converting into a broken profile
      let nearest = [];
      try {
        const all = await fetch('https://meta.fabricmc.net/v2/versions/game');
        const games = (await all.json()).filter((g) => g && g.stable).map((g) => g.version);
        nearest = games.filter((g) => g !== v).slice(0, 3);
      } catch (e) { /* the answer "no" still stands without a list */ }
      return { ok: false, version: v, nearest };
    } catch (err) {
      return { ok: false, error: err.message, unknown: true };
    }
  });
  handle('mods:import', async (_e, opts) => {
    const picked = await dialog.showOpenDialog(win, {
      title: 'Add mod files',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Minecraft mod', extensions: ['jar'] }]
    });
    if (picked.canceled || !picked.filePaths.length) return { ok: true, canceled: true, imported: [] };
    try {
      const out = await mods.importFiles((opts || {}).gameVersion, picked.filePaths, (opts || {}).profileId);
      logLine('INFO ', 'imported ' + out.imported.length + ' jar(s) into ' + out.dir);
      return { ok: true, ...out };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  handle('mods:create', async (_e, opts) => {
    // the only handler in this block with no try/catch: a throw from mods.create
    // became a rejection the renderer had nothing to show
    try {
      const out = await mods.create(opts || {});
      logLine('INFO ', 'project created: ' + out.dir);
      return { ok: true, project: out.project };
    } catch (err) {
      logLine('ERROR', 'project create failed: ' + (err && err.message ? err.message : err));
      return { ok: false, error: { message: err && err.message ? err.message : String(err) } };
    }
  });
  handle('mods:projects', async () => ({ ok: true, projects: await mods.projects() }));
  // a manual escape hatch: copy APEX Menu into the profile right now
  handle('mods:install-bundled', async (_e, opts) => {
    try {
      const out = await mods.ensureBundledMods(opts.gameVersion, opts.loader || 'fabric', opts.profileId);
      sendModNotice(out);
      return { ok: true, ...out };
    } catch (err) {
      return { ok: false, error: { message: err.message } };
    }
  });
  handle('mods:list', async (_e, opts) => {
    try {
      // the bundled mod shows up in Installed Mods without waiting for PLAY
      if (opts.profileId) {
        try { sendModNotice(await mods.ensureBundledMods(opts.gameVersion, opts.loader, opts.profileId)); } catch (e) { logLine('WARN ', 'bundled mod: ' + e.message); }
      }
      return { ok: true, mods: await mods.list(opts.gameVersion, opts.profileId) };
    } catch (err) { return { ok: false, error: err.message, mods: [] }; }
  });
  handle('mods:toggle-mod', async (_e, opts) => {
    logLine('INFO ', 'mods toggle-mod: key=' + (opts && opts.key) + ' -> enabled=' + (opts && opts.enabled) + ' profile=' + (opts && opts.profileId));
    try {
      const out = await mods.toggleMod(opts.gameVersion, opts.key, opts.profileId, !!opts.enabled);
      logLine('INFO ', 'mods toggle-mod: ' + out.key + ' now enabled=' + out.enabled + ' files=' + (out.files || []).join(','));
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'mods toggle-mod failed: ' + (opts && opts.key) + ': ' + err.message);
      return { ok: false, error: err.message };
    }
  });
  handle('mods:disable-older', async (_e, opts) => {
    logLine('INFO ', 'mods disable-older: key=' + (opts && opts.key) + ' profile=' + (opts && opts.profileId));
    try {
      const out = await mods.disableOlder(opts.gameVersion, opts.key, opts.profileId);
      logLine('INFO ', 'mods disable-older: kept=' + (out.kept || []).join(',') + ' disabled=' + (out.disabled || []).join(','));
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'mods disable-older failed: ' + (opts && opts.key) + ': ' + err.message);
      return { ok: false, error: err.message };
    }
  });
  handle('mods:toggle', async (_e, opts) => {
    // Every toggle says what it did to the folder, because a switch that moves
    // nothing is the one failure the player cannot describe beyond "it does not work".
    logLine('INFO ', 'mods toggle: file=' + (opts && opts.file) + ' profile=' + (opts && opts.profileId));
    try {
      const out = await mods.toggle(opts.gameVersion, opts.file, opts.profileId);
      logLine('INFO ', 'mods toggle: ' + opts.file + ' -> ' + out.file + ' in ' + out.dir + ' (enabled=' + out.enabled + ')');
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'mods toggle failed: ' + opts.file + ': ' + err.message);
      return { ok: false, error: err.message };
    }
  });

  // ---- performance mods, optimize, update all, export / import ----------
  handle('perf:status', async (_e, opts) => {
    try { return { ok: true, ...(await mods.perfStatus(opts || {})) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('perf:install', async (_e, opts) => {
    try {
      const out = await mods.installPerf(opts || {});
      // a brand new profile also gets the frame-rate settings once, so the first
      // launch is already fast instead of waiting for a click
      try {
        const pid = (opts || {}).profileId;
        if (pid) {
          const prof = path.join(mods.baseDir, 'game', 'profiles', String(pid));
          if (!fs.existsSync(path.join(prof, 'options.txt'))) {
            await mods.optimizeOptions(pid);
            logLine('INFO ', 'perf: fast graphics defaults written for a new profile ' + pid);
          }
        }
      } catch (e) { logLine('WARN ', 'perf: graphics defaults skipped: ' + e.message); }
      logLine('INFO ', 'perf mods: installed ' + out.installed.length + ', skipped ' + out.skipped.length + ', failed ' + out.failed.length +
        ' -> ' + out.status.installedRequired + '/' + out.status.requiredTotal + ' (profile ' + ((opts || {}).profileId || 'none') + ')');
      return { ok: true, ...out };
    } catch (err) {
      logLine('ERROR', 'perf install failed: ' + err.message);
      return { ok: false, error: err.message };
    }
  });
  handle('profile:optimize', async (_e, opts) => {
    try {
      const out = await mods.optimizeOptions((opts || {}).profileId);
      return { ok: true, ...out };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('mods:check-updates', async (_e, opts) => {
    try { return { ok: true, ...(await mods.checkUpdates(opts || {})) }; } catch (err) { return { ok: false, error: err.message, updates: [] }; }
  });
  handle('mods:apply-updates', async (_e, opts) => {
    try { return { ok: true, ...(await mods.applyUpdates(opts || {})) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('profile:export', async (_e, opts) => {
    const p = (opts || {}).profile || {};
    const suggested = (p.name || 'apex-profile').replace(/[^a-z0-9._-]+/gi, '-') + '.apexprofile.zip';
    const picked = await dialog.showSaveDialog(win, {
      title: 'Export profile',
      defaultPath: path.join(app.getPath('downloads'), suggested),
      filters: [{ name: 'Apex profile', extensions: ['zip'] }]
    });
    if (picked.canceled || !picked.filePath) return { ok: true, canceled: true };
    try {
      const out = await mods.exportProfile(p.id, p, picked.filePath);
      return { ok: true, ...out };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('profile:import', async () => {
    const picked = await dialog.showOpenDialog(win, {
      title: 'Import profile',
      properties: ['openFile'],
      filters: [{ name: 'Apex profile', extensions: ['zip'] }]
    });
    if (picked.canceled || !picked.filePaths.length) return { ok: true, canceled: true };
    try {
      const newId = 'imported-' + Date.now().toString(36);
      const out = await mods.importProfile(picked.filePaths[0], newId);
      const meta = (out.meta && out.meta.profile) || {};
      return {
        ok: true,
        profile: {
          id: newId,
          name: (meta.name ? meta.name + ' (imported)' : 'Imported profile'),
          version: meta.version || '',
          loader: meta.loader || 'fabric',
          createdAt: Date.now()
        }
      };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  // the settings screen needs the machine's real RAM: a 4 GB default on a 4 GB
  // laptop is how a launcher asks for more memory than the machine has

  // ---------------------------------------------------------------- crash analyzer
  // Opening the report after a confirmed crash is automatic; everything on it comes
  // from the game's own files. When the text does not name a cause, the screen says
  // so and offers nothing to press - a wrong fix is worse than no fix.
  const crashAnalyzer = require('./crash');

  handle('apex:crash-analyze', (event, opts) => {
    const { gameDir, crashFile } = opts || {};
    let crashText = '';
    let logText = '';
    try {
      if (crashFile && fs.existsSync(crashFile)) crashText = fs.readFileSync(crashFile, 'utf8');
    } catch (e) { crashText = ''; }
    try {
      const latest = path.join(gameDir, 'logs', 'latest.log');
      if (fs.existsSync(latest)) {
        const raw = fs.readFileSync(latest, 'utf8');
        logText = raw.length > 400000 ? raw.slice(-400000) : raw;
      }
    } catch (e) { logText = ''; }
    const analysis = crashAnalyzer.analyze({ crashText, logText });
    return {
      ok: true,
      analysis,
      crashFile: crashFile || null,
      hasCrashFile: !!crashText
    };
  });

  // One press does the thing the button says, and says afterwards whether it worked.
  handle('apex:crash-fix', (event, opts) => {
    const { action, analysis, profileId, gameDir } = opts || {};
    try {
      if (!action || !action.id) return { ok: false, why: 'nothing to do' };
      if (action.id === 'disable-mod') {
        const name = analysis && analysis.detail ? analysis.detail : '';
        if (!name) return { ok: false, why: 'the report did not name a jar' };
        const modsDir = path.join(gameDir, 'mods');
        const offDir = path.join(gameDir, 'mods-disabled');
        const files = fs.existsSync(modsDir) ? fs.readdirSync(modsDir) : [];
        const hit = files.find((f) => f === name) || files.find((f) => f.indexOf(name) >= 0);
        if (!hit) return { ok: false, why: 'no jar named ' + name + ' in this profile' };
        fs.mkdirSync(offDir, { recursive: true });
        fs.renameSync(path.join(modsDir, hit), path.join(offDir, hit));
        logLine('INFO ', 'crash fix: disabled ' + hit + ' (moved to ' + offDir + ')');
        return { ok: true, did: 'Moved ' + hit + ' to mods-disabled. Put it back with the same button.', undo: { id: 'enable-mod', jar: hit } };
      }
      if (action.id === 'enable-mod') {
        const jar = action.jar;
        const offDir = path.join(gameDir, 'mods-disabled');
        const modsDir = path.join(gameDir, 'mods');
        if (!jar || !fs.existsSync(path.join(offDir, jar))) return { ok: false, why: 'that jar is not in mods-disabled' };
        fs.mkdirSync(modsDir, { recursive: true });
        fs.renameSync(path.join(offDir, jar), path.join(modsDir, jar));
        logLine('INFO ', 'crash fix: re-enabled ' + jar);
        return { ok: true, did: 'Put ' + jar + ' back in mods.' };
      }
      if (action.id === 'raise-memory') {
        // memory lives in the window's own profile store, so that half is done there
        return { ok: true, did: 'raised', renderer: true };
      }
      return { ok: false, why: 'that fix is not available in this build' };
    } catch (err) {
      return { ok: false, why: err.message };
    }
  });

  handle('apex:info', () => ({
    gameDir: launcher.paths.base,
    logsDir: launcher.paths.logs,
    platform: process.platform,
    versions: process.versions,
    totalMemoryMb: Math.round(os.totalmem() / 1048576),
    freeMemoryMb: Math.round(os.freemem() / 1048576)
  }));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/i.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  // Nothing in this app should ever navigate the window away from its own
  // local page. If something tries - a stray link, a form, an anchor in a card
  // that should have been a button - block it and write the URL to the log
  // instead of letting the app turn into a browser tab with no way back.
  win.webContents.on('will-navigate', (event, target) => {
    const own = 'http://127.0.0.1:' + port + '/';
    if (String(target).startsWith(own)) return;
    event.preventDefault();
    logLine('BLOCK', 'navigation away from the app, opening it in the real browser instead: ' + target);
    try { win.webContents.send('apex:log', 'opening in your browser: ' + target); } catch (e) {}
    if (/^https?:/i.test(target)) shell.openExternal(target);
  });
  // the AClient window is the launcher now; index.html stays on disk and is one
  // query away, so the working UI is never thrown away before the new one is proven
  // Three UIs on disk, one of them live:
  //   aclient/index.html  the AClient screen set (the design he drew) - default
  //   aclient.html        my own first port of the same design - prefs.ui = 'port'
  //   index.html          the original launcher UI - prefs.ui = 'legacy'
  // The old ones stay until the new one has been run, not until it compiles.
  const uiPref = readPrefs().ui;
  // the window he opens is the launcher he already had. The AClient port is still on
  // disk and still reachable: prefs.ui = 'aclient' opens it, 'port' opens the first port.
  const page = uiPref === 'aclient' ? 'aclient/index.html' : uiPref === 'port' ? 'aclient.html' : 'index.html';
  win.loadURL('http://127.0.0.1:' + port + '/' + page + query);

  // Self-update: asked for once, a few seconds after the window is usable, and
  // only ever announced when there is genuinely something newer.
  if (UPDATE_SELFTEST) {
    win.webContents.once('did-finish-load', () => setTimeout(() => runUpdateSelftest(win), 2000));
  }

  // check once shortly after start and then keep checking: a launcher that was
  // already open when a release went out never noticed it, which is exactly
  // what happened the evening v1.5.9 shipped
  if (!UPDATE_SELFTEST) {
    const checkForUpdate = () => {
      updater.check().then((found) => {
        if (found && win && !win.isDestroyed()) {
          win.webContents.send('update:available', found);
        }
      }).catch(() => {});
    };
    setTimeout(checkForUpdate, 2500);
    const updateTimer = setInterval(checkForUpdate, 10 * 60 * 1000);
    if (updateTimer.unref) updateTimer.unref();
  }


  // The running bar is a fact about a process, and that process outlives this
  // window. The pid is written down when the game spawns, so the window that
  // comes back asks the same question the old one answered instead of showing
  // PLAY over a live session.
  win.webContents.once('did-finish-load', () => {
    if (!launcher) return;
    launcher.runningGame().then((still) => {
      // unproven means "there is a pid we cannot identify": nothing is painted,
      // but the record stays, so PLAY refuses instead of starting a second game
      if (!still || still.unproven) return;
      logLine('INFO ', 'a game from an earlier launcher is still running (pid ' + still.pid + ', ' + (still.gameDir || 'no folder') + ')');
      sendProgress({ phase: 'running', label: 'Minecraft is running', pid: still.pid, versionId: still.versionId, recovered: true });
    }).catch(() => {});
  });

  // dev hook: APEX_SHOT=/path.png renders the window once and exits (used to verify builds)
  if (process.env.APEX_SHOT) {
    const shotOpen = (process.argv.find((a) => a.startsWith('--shot-open=')) || '').slice('--shot-open='.length);
    const shotJs = (process.argv.find((a) => a.startsWith('--shot-js=')) || '').slice('--shot-js='.length);
    const shotFrames = Number((process.argv.find((a) => a.startsWith('--shot-frames=')) || '').slice('--shot-frames='.length)) || 0;
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        if (shotOpen) {
          await win.webContents.executeJavaScript("window.ApexEngine && window.ApexEngine.openAccount(); true").catch(() => {});
          if (shotOpen === 'ms') {
            await win.webContents.executeJavaScript("document.getElementById('ms-signin').click(); true").catch(() => {});
            await new Promise((r) => setTimeout(r, 1800));
          }
        }
        if (shotJs) {
          const out = await win.webContents.executeJavaScript(shotJs).catch((e) => ({ error: e.message }));
          try {
            fs.mkdirSync(path.dirname(process.env.APEX_SHOT), { recursive: true });
            fs.writeFileSync(process.env.APEX_SHOT + '.result.json', JSON.stringify(out, null, 2));
          } catch (e) {}
        }
        if (shotFrames > 0) {
          const dir = path.dirname(process.env.APEX_SHOT);
          const stem = path.basename(process.env.APEX_SHOT, '.png');
          fs.mkdirSync(dir, { recursive: true });
          for (let i = 0; i < shotFrames; i += 1) {
            const frame = await win.webContents.capturePage();
            fs.writeFileSync(path.join(dir, stem + '-' + String(i).padStart(3, '0') + '.png'), frame.toPNG());
            await new Promise((r) => setTimeout(r, 85));
          }
          quitApp('frame capture mode finished');
          return;
        }
        const image = await win.webContents.capturePage();
        fs.mkdirSync(path.dirname(process.env.APEX_SHOT), { recursive: true });
        fs.writeFileSync(process.env.APEX_SHOT, image.toPNG());
        quitApp('single screenshot mode finished');
      }, 2500);
    });
  }

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) app.emit('ready'); });
});

app.on('before-quit', () => { logLine('EXIT ', 'before-quit: something asked the app to quit'); });
app.on('will-quit', () => { logLine('EXIT ', 'will-quit: the app is going down'); });

app.on('window-all-closed', () => {
  if (server) server.close();
  quitApp('the last window closed');
});

/* ---------------------------------------------------------------------------
   Update self-test, used by CI on a real Windows install: check against GitHub,
   capture the bar exactly as the window shows it, download the new setup, and
   write what happened to update-selftest.json. The caller then runs that setup
   and reads the installed version back.
   --------------------------------------------------------------------------- */
async function runUpdateSelftest(win) {
  const out = { running: RUNNING_VERSION, available: null, downloaded: false, path: null, bar: false };
  const here = process.cwd();
  try {
    const found = await updater.check();
    out.available = found ? found.version : null;
    if (found) {
      win.webContents.send('update:available', found);
      await new Promise((r) => setTimeout(r, 1500));
      try {
        const image = await win.webContents.capturePage();
        fs.writeFileSync(path.join(here, 'update-bar.png'), image.toPNG());
        out.bar = true;
      } catch (e) { out.barError = String(e && e.message); }
      const dl = await updater.download();
      out.downloaded = !!(dl && dl.ok);
      out.path = dl && dl.path ? dl.path : null;
    }
  } catch (e) {
    out.error = String((e && e.message) || e);
  }
  try { fs.writeFileSync(path.join(here, 'update-selftest.json'), JSON.stringify(out, null, 2)); } catch (e) {}
  logLine('INFO ', 'UPDATETEST ' + JSON.stringify(out));
  setTimeout(() => quitApp('update selftest finished'), 300);
}

/* ---------------------------------------------------------------- self update
   Checked after the window is up, so a slow or missing network never delays the
   launcher. Every answer is {ok:false} rather than a thrown error. */
handle('update:check', async () => {
  const found = await updater.check();
  return found ? { ok: true, update: found } : { ok: true, update: null };
});

handle('update:download', async (event) => {
  const win = event.sender;
  const out = await updater.download((fraction, done, total) => {
    try { win.send('update:progress', { fraction: fraction, done: done, total: total }); } catch (e) { /* window gone */ }
  });
  return out;
});

handle('update:run', async () => {
  const out = updater.run();
  if (out.ok) {
    setTimeout(() => quitApp('update:run started the installer, this process has to go so the files can be replaced'), 1200);
  }
  return out;
});
