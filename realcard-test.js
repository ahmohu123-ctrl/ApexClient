const stub = `
window.apexDesktop = {
  info: () => Promise.resolve({ok:true, gameDir:'C:\\\\Users\\\\ahmed\\\\.apex', platform:'win32', versions:{}, totalMemoryMb:16384}),
  appVersion: () => Promise.resolve({ok:true, version:'1.7.15'}),
  versionsList: () => Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'1.21.1',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions: () => Promise.resolve({ok:true, versions:['26.4.1']}),
  java: { detect: () => Promise.resolve({ok:true, path:'C:\\\\Program Files\\\\Java\\\\jdk-21\\\\bin\\\\javaw.exe', major:21}) },
  auth: { status: () => Promise.resolve({ok:true, account:{name:'Ahmed'}}), onEvent: () => {} },
  update: { check: () => Promise.resolve({ok:true}) },
  prefs: { get: () => Promise.resolve({ok:true, prefs:{lang:'ar'}}), set: () => Promise.resolve({ok:true}) },
  log: { note: () => {}, lines: () => Promise.resolve({ok:true, lines:[]}) },
  onProgress: (cb) => { (window.__cbs = window.__cbs || []).push(cb); },
  onLog: () => {}, onNotice: () => {},
  launch: () => Promise.resolve({ok:true}),
  focus: { scan: () => Promise.resolve({ok:false, reason:'x'}) },
  mods: {
    list: () => Promise.resolve({ok:true, mods:[
      { id:'sodium', name:'Sodium', version:'0.6.13+mc26.4.1', file:'sodium-fabric-0.6.13+mc26.4.1.jar', enabled:true },
      { id:'lithium', name:'Lithium', version:'0.15.3+mc26.4.1', file:'lithium-fabric-0.15.3+mc26.4.1.jar', enabled:true }
    ]}),
    projects: () => Promise.resolve({ok:true, projects:[]}),
    perfStatus: () => Promise.resolve({ok:true, mods:[]}),
    checkUpdates: () => Promise.resolve({ok:true, updates:[]})
  }
};
`;
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(stub);
  await p.evaluateOnNewDocument(() => {
    window.__installs = [];
    window.apexDesktop.mods.search = function () { return Promise.resolve({ ok: true, hits: [
      { id:'modmenu', title:'Mod Menu', versions:['22.0.0-rc.3'], author:'Prospector', downloads:12840000, categories:['utility'], description:'Adds a screen that lists every mod you have installed.', icon:'' },
      { id:'sodium', title:'Sodium', versions:['0.6.13+mc26.4.1'], author:'jellysquid3', downloads:41000000, categories:['optimization'], description:'A modern rendering engine that makes the game run far faster.', icon:'' }
    ] }); };
    window.apexDesktop.mods.install = function (o) { window.__installs.push(o); return Promise.resolve({ ok: true, id: o.projectId }); };
  });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('apex.lang','ar'); localStorage.removeItem('apex.launcher.v1'); } catch(e){} });
  await p.goto('file:///tmp/ac-push/index.html?screen=download-mods&lang=ar', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 4000));
  const cards = await p.evaluate(() => document.querySelectorAll('[data-install]').length);
  console.log('real cards:', cards);
  if (cards) {
    await p.evaluate(() => document.querySelector('[data-install]').click());
    await new Promise(r => setTimeout(r, 900));
    const d = await p.evaluate(() => ({ open: !document.getElementById('profile-dialog').hidden, title: document.getElementById('profile-title').textContent, version: document.getElementById('profile-version').value }));
    console.log('dialog on a real card:', JSON.stringify(d));
    await p.screenshot({ path: '/downloads/v1723-real-card-dialog.png' });
    await p.type('#profile-name', 'Ahmed', { delay: 25 });
    await p.evaluate(() => document.getElementById('profile-save').click());
    await new Promise(r => setTimeout(r, 2000));
    console.log('after create:', JSON.stringify(await p.evaluate(() => ({ open: !document.getElementById('profile-dialog').hidden, installs: window.__installs, profiles: window.ApexProfile.list().map(x=>x.name+'/'+x.version+'/'+x.loader) }))));
    await p.screenshot({ path: '/downloads/v1723-real-card-after.png' });
  }
  console.log('errors', errs.length ? errs.slice(0,2) : 'none');
  await b.close();
})();
