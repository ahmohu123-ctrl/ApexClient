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
  onLog: (cb) => ipcRenderer.on('apex:log', (_e, line) => cb(line))
});
