'use strict';
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const { Launcher } = require('./launcher');
const { Mods } = require('./mods');
const { Auth } = require('./auth');
const path = require('path');
const http = require('http');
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
function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/') pathname = '/index.html';
      const file = path.join(ROOT, path.normalize(pathname).replace(/^([/\\])+/, ''));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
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

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  server = await startServer();
  const port = server.address().port;
  const screen = requestedScreen();
  const query = screen ? '?screen=' + encodeURIComponent(screen) : '';

  const sizeArg = process.argv.find((a) => a.startsWith('--size='));
  const [winW, winH] = sizeArg ? sizeArg.slice('--size='.length).split('x').map(Number) : [1280, 720];
  const win = new BrowserWindow({
    width: winW || 1280,
    height: winH || 720,
    icon: path.join(ROOT, 'build', 'icon.png'),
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
  launcher = new Launcher({
    baseDir,
    onProgress: (p) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:progress', p); },
    onLog: (line) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:log', line); }
  });
  ipcMain.handle('apex:versions', async () => {
    const m = await launcher.manifest();
    return { latest: m.latest, versions: m.versions.map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime })) };
  });
  ipcMain.handle('apex:launch', async (_e, opts) => {
    try {
      let creds = {};
      try {
        if (auth.account) {
          const t = await auth.token();
          creds = { accessToken: t.accessToken, uuid: t.uuid, userType: 'msa', username: t.name };
        }
      } catch (e) { /* fall back to the offline identity, which always works */ }
      const res = await launcher.launch({
        versionId: opts.versionId,
        username: creds.username || opts.username || 'Player',
        memoryMb: opts.memoryMb || 2048,
        uuid: creds.uuid,
        accessToken: creds.accessToken || '0',
        userType: creds.userType || 'legacy'
      });
      return { ok: true, ...res, gameDir: launcher.paths.base };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('apex:stop', () => ({ stopped: launcher.stop() }));
  const auth = new Auth({
    baseDir: path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient')
  });
  const pushAuth = (evt) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:auth', evt); };
  ipcMain.handle('auth:status', async () => {
    try { return { ok: true, account: await auth.current(), config: auth.config() }; }
    catch (err) { return { ok: false, error: err.message, config: auth.config() }; }
  });
  ipcMain.handle('auth:begin', async () => {
    try { return await auth.begin(pushAuth); }
    catch (err) { return { ok: false, error: err.message }; }
  });
  ipcMain.handle('auth:cancel', () => { auth.cancel(); return { ok: true }; });
  ipcMain.handle('auth:signout', async () => { await auth.signOut(); return { ok: true }; });
  ipcMain.handle('auth:open', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\/([a-z0-9-]+\.)*(microsoft\.com|microsoftonline\.com|live\.com)\//i.test(url)) shell.openExternal(url);
    return { ok: true };
  });

  const mods = new Mods({
    baseDir: path.join(process.platform === 'win32' ? app.getPath('appData') : app.getPath('userData'), 'ApexClient'),
    onProgress: (p) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('apex:progress', p); }
  });
  ipcMain.handle('mods:search', async (_e, opts) => {
    try { return { ok: true, ...(await mods.search(opts)) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  ipcMain.handle('mods:tags', async () => {
    try { return { ok: true, tags: await mods.tags() }; } catch (err) { return { ok: false, error: err.message, tags: [] }; }
  });
  ipcMain.handle('mods:install', async (_e, opts) => {
    try { return { ok: true, ...(await mods.install(opts.projectId, opts)) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  ipcMain.handle('mods:list', async (_e, opts) => {
    try { return { ok: true, mods: await mods.list(opts.gameVersion) }; } catch (err) { return { ok: false, error: err.message, mods: [] }; }
  });
  ipcMain.handle('mods:toggle', async (_e, opts) => {
    try { return { ok: true, ...(await mods.toggle(opts.gameVersion, opts.file)) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  ipcMain.handle('apex:info', () => ({ gameDir: launcher.paths.base, platform: process.platform, versions: process.versions }));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/i.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  win.loadURL('http://127.0.0.1:' + port + '/index.html' + query);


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
          app.quit();
          return;
        }
        const image = await win.webContents.capturePage();
        fs.mkdirSync(path.dirname(process.env.APEX_SHOT), { recursive: true });
        fs.writeFileSync(process.env.APEX_SHOT, image.toPNG());
        app.quit();
      }, 2500);
    });
  }

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) app.emit('ready'); });
});

app.on('window-all-closed', () => {
  if (server) server.close();
  app.quit();
});
