const puppeteer = require('puppeteer-core');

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

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(stub);
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('apex.lang','ar'); } catch (e) {} });
  await p.goto('file:///tmp/apexclient/index.html?lang=ar&v=1', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1800));
  const lang = await p.evaluate(() => document.documentElement.lang + '/' + document.documentElement.dir);
  console.log('lang', lang, 'cbs', await p.evaluate(() => (window.__cbs||[]).length));

  // a real download progress event, through the handler the app registered
  await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'download', label:'assets', files:3, speed:12.4*1048576, percent:47, done:301000000, total:640000000, eta:52 })));
  await new Promise(r => setTimeout(r, 500));
  console.log('status1', await p.evaluate(() => document.getElementById('status-text') && document.getElementById('status-text').textContent));
  await p.screenshot({ path: '/downloads/ar-download.png' });

  // a real launch failure, through the same handler
  await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'java', label:'Downloading Java 25', done:42000000, total:48000000, percent:87 })));
  await new Promise(r => setTimeout(r, 500));
  console.log('status-java', await p.evaluate(() => document.getElementById('status-text').textContent));
  await p.screenshot({ path: '/downloads/ar-java.png' });

  await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'running' })));
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'mods', count:3 })));
  await new Promise(r => setTimeout(r, 600));
  await p.screenshot({ path: '/downloads/ar-running-toast.png' });
  console.log('status-running', await p.evaluate(() => document.getElementById('status-text').textContent));
  console.log('toast-running', await p.evaluate(() => document.getElementById('toast').textContent));
  await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'error', label:'java-missing' })));
  await new Promise(r => setTimeout(r, 900));
  console.log('status2', await p.evaluate(() => document.getElementById('status-text') && document.getElementById('status-text').textContent));
  const toasts = await p.evaluate(() => [document.getElementById('toast') && document.getElementById('toast').textContent, document.getElementById('toast') && document.getElementById('toast').hidden]);
  console.log('toasts', JSON.stringify(toasts));
  await p.screenshot({ path: '/downloads/ar-launch-failed.png' });
  console.log('pageerrors', errs.length ? errs.slice(0,3) : 'none');
  await b.close();
})();
