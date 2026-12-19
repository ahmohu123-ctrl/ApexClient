'use strict';
const { contextBridge, ipcRenderer } = require('electron');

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
  launch: (opts) => ipcRenderer.invoke('apex:launch', opts),
  stop: () => ipcRenderer.invoke('apex:stop'),
  onProgress: (cb) => ipcRenderer.on('apex:progress', (_e, p) => cb(p)),
  onLog: (cb) => ipcRenderer.on('apex:log', (_e, line) => cb(line)),
  uninstall: () => ipcRenderer.invoke('app:uninstall'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  background: {
    get: () => ipcRenderer.invoke('bg:get'),
    pick: () => ipcRenderer.invoke('bg:pick')
  },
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
    onEvent: (cb) => ipcRenderer.on('apex:auth', (_e, evt) => cb(evt))
  },
  mods: {
    search: (opts) => ipcRenderer.invoke('mods:search', opts),
    tags: () => ipcRenderer.invoke('mods:tags'),
    install: (opts) => ipcRenderer.invoke('mods:install', opts),
    list: (opts) => ipcRenderer.invoke('mods:list', opts),
    toggle: (opts) => ipcRenderer.invoke('mods:toggle', opts)
  }
});
