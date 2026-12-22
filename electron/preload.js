'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// The saved background has to be in place before the first paint, otherwise the
// window shows the default picture for a frame and then swaps (a visible flash).
try {
  const saved = ipcRenderer.sendSync('bg:sync');
  if (saved) {
    document.documentElement.style.setProperty('--home-bg', 'url("' + saved + '")');
    document.documentElement.setAttribute('data-custom-bg', '1');
  }
} catch (e) { /* first run, nothing saved */ }

// The page gets exactly these calls. No Node, no filesystem, no tokens.
contextBridge.exposeInMainWorld('apexDesktop', {
  app: 'Apex Client',
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  info: () => ipcRenderer.invoke('apex:info'),
  versionsList: () => ipcRenderer.invoke('apex:versions'),
  installedVersions: () => ipcRenderer.invoke('apex:installed-versions'),
  java: {
    detect: () => ipcRenderer.invoke('java:detect'),
    choose: () => ipcRenderer.invoke('java:choose'),
    auto: () => ipcRenderer.invoke('java:auto')
  },
  prefs: {
    get: () => ipcRenderer.invoke('prefs:get'),
    set: (patch) => ipcRenderer.invoke('prefs:set', patch)
  },
  conflicts: (opts) => ipcRenderer.invoke('apex:conflict-check', opts),
  serverPing: (opts) => ipcRenderer.invoke('apex:server-ping', opts),
  backup: {
    profiles: () => ipcRenderer.invoke('apex:backup-profiles'),
    list: (opts) => ipcRenderer.invoke('apex:backup-list', opts),
    now: (opts) => ipcRenderer.invoke('apex:backup-now', opts),
    restore: (opts) => ipcRenderer.invoke('apex:backup-restore', opts)
  },
  launch: (opts) => ipcRenderer.invoke('apex:launch', opts),
  crashAnalyze: (opts) => ipcRenderer.invoke('apex:crash-analyze', opts),
  crashFix: (opts) => ipcRenderer.invoke('apex:crash-fix', opts),
  runningGame: () => ipcRenderer.invoke('apex:running'),
  forgetGame: () => ipcRenderer.invoke('apex:forget-game'),
  stop: () => ipcRenderer.invoke('apex:stop'),
  install: (opts) => ipcRenderer.invoke('apex:install', opts),
  onProgress: (cb) => ipcRenderer.on('apex:progress', (_e, p) => cb(p)),
  onLog: (cb) => ipcRenderer.on('apex:log', (_e, line) => cb(line)),
  onNotice: (cb) => ipcRenderer.on('apex:notice', (_e, n) => cb(n)),
  uninstall: () => ipcRenderer.invoke('app:uninstall'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  restart: () => ipcRenderer.invoke('app:restart'),
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    run: () => ipcRenderer.invoke('update:run'),
    onAvailable: (cb) => ipcRenderer.on('update:available', (_e, info) => cb(info)),
    onProgress: (cb) => ipcRenderer.on('update:progress', (_e, p) => cb(p))
  },
  background: {
    get: () => ipcRenderer.invoke('bg:get'),
    pick: () => ipcRenderer.invoke('bg:pick'),
    reset: () => ipcRenderer.invoke('bg:reset')
  },
  focus: {
    scan: () => ipcRenderer.invoke('focus:scan'),
    close: (opts) => ipcRenderer.invoke('focus:close', opts)
  },
  openPath: (opts) => ipcRenderer.invoke('apex:open-path', opts),
  log: {
    path: () => ipcRenderer.invoke('log:path'),
    note: (text) => ipcRenderer.invoke('log:note', text),
    open: () => ipcRenderer.invoke('log:open'),
    lines: () => ipcRenderer.invoke('log:lines')
  },
  auth: {
    status: () => ipcRenderer.invoke('auth:status'),
    begin: () => ipcRenderer.invoke('auth:begin'),
    cancel: () => ipcRenderer.invoke('auth:cancel'),
    signOut: () => ipcRenderer.invoke('auth:signout'),
    open: (url) => ipcRenderer.invoke('auth:open', url),
    setClientId: (id) => ipcRenderer.invoke('auth:set-client-id', id),
    onEvent: (cb) => ipcRenderer.on('apex:auth', (_e, evt) => cb(evt))
  },
  mods: {
    search: (opts) => ipcRenderer.invoke('mods:search', opts),
    tags: () => ipcRenderer.invoke('mods:tags'),
    install: (opts) => ipcRenderer.invoke('mods:install', opts),
    // does Fabric exist for this Minecraft version? asked before a profile is
    // converted, so it is never converted into a version that cannot load mods
    fabricFor: (v) => ipcRenderer.invoke('apex:fabric-for', v),
    list: (opts) => ipcRenderer.invoke('mods:list', opts),
    create: (opts) => ipcRenderer.invoke('mods:create', opts),
    projects: () => ipcRenderer.invoke('mods:projects'),
    toggle: (opts) => ipcRenderer.invoke('mods:toggle', opts),
    // a toggle acts on the mod, not on one file: this is the one the screen uses
    toggleMod: (opts) => ipcRenderer.invoke('mods:toggle-mod', opts),
    disableOlder: (opts) => ipcRenderer.invoke('mods:disable-older', opts),
    importJars: (opts) => ipcRenderer.invoke('mods:import', opts),
    installBundled: (opts) => ipcRenderer.invoke('mods:install-bundled', opts),
    perfStatus: (opts) => ipcRenderer.invoke('perf:status', opts),
    perfInstall: (opts) => ipcRenderer.invoke('perf:install', opts),
    optimize: (opts) => ipcRenderer.invoke('profile:optimize', opts),
    checkUpdates: (opts) => ipcRenderer.invoke('mods:check-updates', opts),
    applyUpdates: (opts) => ipcRenderer.invoke('mods:apply-updates', opts),
    exportProfile: (opts) => ipcRenderer.invoke('profile:export', opts),
    importProfile: () => ipcRenderer.invoke('profile:import')
  }
});
