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
    window.__fail = false;
    window.apexDesktop.mods.install = function (o) { window.__installs.push(o); return window.__fail ? Promise.resolve({ ok:false, error:'No file matches fabric / 1.21.11', code:'no-version', available:['1.20.1','1.19.2','1.18.2'] }) : Promise.resolve({ ok: true, id: o.projectId }); };
    window.apexDesktop.mods.fabricFor = function (v) { return Promise.resolve({ ok: true, version: v }); };
    window.apexDesktop.mods.search = function () { return Promise.resolve({ ok: true, hits: [
      { id:'modmenu', title:'Mod Menu', versions:['22.0.0'], author:'Prospector', downloads:1284, categories:['utility'], description:'Lists your mods.', icon:'' } ] }); };
    // a vanilla profile: loader is the empty string the dialog stores
    window.apexDesktop.prefs.get = function () { return Promise.resolve({ ok: true, prefs: { profiles: [{ id:'vanilla-1', name:'Vanilla', version:'1.21.11', loader:'' }], activeProfile:'vanilla-1', lang:'ar' } }); };
    window.apexDesktop.prefs.set = function (patch) { return Promise.resolve({ ok: true, prefs: patch }); };
  });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('apex.lang','ar'); localStorage.removeItem('apex.launcher.v1'); } catch(e){} });
  await p.goto('file:///tmp/ac-push/index.html?screen=download-mods&lang=ar', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 3000));
  const lib = await p.evaluate(() => ({ loader: (function(){ try { return window.ApexProfile.active().loader; } catch(e){ return 'err'; } })(),
    grid: (document.getElementById('dm-grid')||document.body).textContent.slice(0,120) }));
  console.log('library with a vanilla profile:', JSON.stringify(lib));
  await p.screenshot({ path: '/downloads/v1724-lib-vanilla.png' });
  await p.screenshot({ path: '/downloads/v1724-lib-vanilla-clean.png' });
  await p.evaluate(() => { const b=document.createElement('button'); b.className='dc-cta is-get'; b.setAttribute('data-install','modmenu'); b.textContent='تثبيت'; b.id='f1'; b.style.position='fixed'; b.style.left='-500px'; document.body.appendChild(b); });
  await p.evaluate(() => document.getElementById('f1').click());
  await new Promise(r => setTimeout(r, 800));
  const dlg = await p.evaluate(() => ({ open: !document.getElementById('loader-dialog').hidden, note: document.getElementById('loader-note').textContent, btn: document.getElementById('loader-confirm').textContent, installs: window.__installs.length }));
  console.log('loader dialog:', JSON.stringify(dlg));
  await p.screenshot({ path: '/downloads/v1724-loader-dialog.png' });
  await p.evaluate(() => document.getElementById('loader-confirm').click());
  await new Promise(r => setTimeout(r, 1500));
  const after = await p.evaluate(() => ({ open: !document.getElementById('loader-dialog').hidden, loader: window.ApexProfile.active().loader, installs: window.__installs }));
  console.log('after convert:', JSON.stringify(after));
  // the "no file for your version" case: the line must stay on the card
  await p.evaluate(() => { window.__fail = true; window.__installs = []; const b=document.createElement('button'); b.className='dc-cta is-get'; b.setAttribute('data-install','sodium'); b.textContent='تثبيت'; b.id='f2'; const card=document.createElement('article'); card.className='dc'; card.appendChild(b); document.getElementById('dm-grid').appendChild(card); });
  await p.evaluate(() => document.getElementById('f2').click());
  await new Promise(r => setTimeout(r, 1200));
  const note = await p.evaluate(() => { const n=document.querySelector('.dc-note'); return n ? { text:n.textContent, hidden:n.hidden } : null; });
  console.log('no-version card line:', JSON.stringify(note));
  await p.screenshot({ path: '/downloads/v1724-no-version.png' });
  console.log('errors', errs.length ? errs.slice(0,3) : 'none');
  await b.close();
})();
