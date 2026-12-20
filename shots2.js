const puppeteer = require('puppeteer-core');

const stub = `
window.apexDesktop = {
  info: () => Promise.resolve({ok:true}),
  appVersion: () => Promise.resolve({ok:true, version:'1.6.2'}),
  versionsList: () => Promise.resolve({ok:true, versions:[]}),
  installedVersions: () => Promise.resolve({ok:true, versions:['26.4.1']}),
  java: { detect: () => Promise.resolve({ok:true, path:'C:\\\\Program Files\\\\Java\\\\jdk-21\\\\bin\\\\javaw.exe', major:21}) },
  auth: { status: () => Promise.resolve({ok:true}), onEvent: () => {} },
  update: { check: () => Promise.resolve({ok:true}) },
  prefs: { get: () => Promise.resolve({ok:true, prefs:{}}), set: () => Promise.resolve({ok:true}) },
  log: { note: () => {}, lines: () => Promise.resolve({ok:true, lines:[]}) },
  onProgress: () => {}, onLog: () => {}, onNotice: () => {},
  launch: () => Promise.resolve({ok:true}),
  mods: {
    list: () => Promise.resolve({ok:true, mods: [
      { id:'sodium', name:'Sodium', version:'0.6.13+mc26.4.1', file:'sodium-fabric-0.6.13+mc26.4.1.jar', enabled:true },
      { id:'lithium', name:'Lithium', version:'0.15.3+mc26.4.1', file:'lithium-fabric-0.15.3+mc26.4.1.jar', enabled:true },
      { id:'ferritecore', name:'FerriteCore', version:'7.0.2', file:'ferritecore-7.0.2-fabric.jar', enabled:true },
      { id:'krypton', name:'Krypton', version:'0.2.8', file:'krypton-0.2.8.jar', enabled:true },
      { id:'iris', name:'Iris Shaders', version:'1.8.1+mc26.4.1', file:'iris-1.8.1+mc26.4.1.jar', enabled:true },
      { id:'modmenu', name:'Mod Menu', version:'12.0.0', file:'modmenu-12.0.0.jar', enabled:true },
      { id:'xaeros-minimap', name:"Xaero's Minimap", version:'24.5.1', file:'xaeros_minimap_24.5.1_fabric.jar', enabled:true },
      { id:'zoomify', name:'Zoomify', version:'2.15.0', file:'zoomify-2.15.0.jar', enabled:false }
    ]}),
    projects: () => Promise.resolve({ok:true, projects:[]}),
    perfStatus: () => Promise.resolve({ok:true, mods:[]}),
    checkUpdates: () => Promise.resolve({ok:true, updates:[]})
  }
};
`;

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });

  // 1) installed mods with the bridge present
  const p1 = await b.newPage();
  await p1.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
  const e1 = []; p1.on('pageerror', e => e1.push(e.message));
  await p1.evaluateOnNewDocument(stub);
  await p1.goto('file:///tmp/apexclient/index.html?screen=installed-mods&v=80', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1200));
  const cards = await p1.$$eval('.mc', els => els.length);
  await p1.screenshot({ path: '/downloads/shots/ui-mods.png' });
  console.log('installed cards', cards, e1.length ? 'ERR ' + e1[0] : '');
  await p1.close();

  // 2) download mods with a real Modrinth search
  const p2 = await b.newPage();
  await p2.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
  const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.goto('file:///tmp/apexclient/index.html?screen=download-mods&v=81', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 600));
  await p2.type('#mods-search', 'sodium', { delay: 40 });
  await new Promise(r => setTimeout(r, 3500));
  const grid = await p2.$$eval('#dm-grid .mc, #dm-grid article', els => els.length);
  await p2.screenshot({ path: '/downloads/shots/ui-download-mods.png' });
  console.log('modrinth cards', grid, e2.length ? 'ERR ' + e2[0] : '');
  await p2.close();
  await b.close();
})();
