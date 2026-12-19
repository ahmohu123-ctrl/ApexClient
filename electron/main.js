'use strict';
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const { Launcher } = require('./launcher');
const { Mods } = require('./mods');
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

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  server = await startServer();
  const port = server.address().port;
  const screen = requestedScreen();
  const query = screen ? '?screen=' + encodeURIComponent(screen) : '';

  const win = new BrowserWindow({
    width: 1280,
    height: 720,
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
      const res = await launcher.launch({ versionId: opts.versionId, username: opts.username || 'Player', memoryMb: opts.memoryMb || 2048 });
      return { ok: true, ...res, gameDir: launcher.paths.base };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('apex:stop', () => ({ stopped: launcher.stop() }));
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

  // The UI is drawn for a 1344x756 canvas; scale it to fit whatever window size
  // the person uses instead of showing scrollbars.
  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript(`(() => {
      const fit = () => {
        const s = Math.min(window.innerWidth / 1344, window.innerHeight / 756);
        document.documentElement.style.overflow = 'hidden';
        document.body.style.width = '1344px';
        document.body.style.height = '756px';
        document.body.style.transformOrigin = 'top left';
        document.body.style.transform = 'scale(' + s + ')';
      };
      fit();
      window.addEventListener('resize', fit);
    })();`);
  });

  // dev hook: APEX_SHOT=/path.png renders the window once and exits (used to verify builds)
  if (process.env.APEX_SHOT) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await win.webContents.capturePage();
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
