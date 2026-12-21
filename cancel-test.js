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
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(stub);
  await p.evaluateOnNewDocument(() => {
    window.__installs = [];
    window.apexDesktop.mods.install = function (o) { window.__installs.push(o); return Promise.resolve({ ok: true, id: o.projectId }); };
  });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('apex.lang','ar'); localStorage.removeItem('apex.launcher.v1'); } catch(e){} });
  await p.goto('file:///tmp/ac-push/index.html?lang=ar', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1800));
  await p.evaluate(() => { const b=document.createElement('button'); b.className='dc-cta is-get'; b.setAttribute('data-install','sodium'); b.textContent='INSTALL'; b.id='f1'; document.body.appendChild(b); });
  await p.evaluate(() => document.getElementById('f1').click());
  await new Promise(r => setTimeout(r, 800));
  const opened = await p.evaluate(() => !document.getElementById('profile-dialog').hidden);
  await p.evaluate(() => document.getElementById('profile-cancel').click());
  await new Promise(r => setTimeout(r, 700));
  const after = await p.evaluate(() => ({ open: !document.getElementById('profile-dialog').hidden, installs: window.__installs.length,
    btn: document.getElementById('f1').className + ' | ' + document.getElementById('f1').textContent,
    title: document.getElementById('profile-title').textContent,
    note: document.getElementById('profile-note').textContent.slice(0,40) }));
  console.log('cancel test:', JSON.stringify({ opened, after }), 'errors', errs.length ? errs.slice(0,2) : 'none');
  await b.close();
})();
