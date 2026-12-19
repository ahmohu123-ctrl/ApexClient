'use strict';
const { contextBridge } = require('electron');

// Nothing from the page needs Node. Only a read-only version string crosses the bridge.
contextBridge.exposeInMainWorld('apexDesktop', {
  app: 'Apex Client',
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }
});
