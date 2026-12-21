const puppeteer = require('puppeteer-core');
const stub = `window.apexDesktop={info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192,freeMemoryMb:4096}),appVersion:()=>Promise.resolve({ok:true,version:'1.7.7'}),versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),installedVersions:()=>Promise.resolve({ok:true,versions:[]}),java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},log:{note:()=>{},open:()=>Promise.resolve({ok:true})},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),restart:()=>Promise.resolve({ok:true,restarting:true}),focus:{scan:()=>Promise.resolve({ok:false,reason:'x'})},mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}};`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1366, height: 705 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?smoke=1', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 800));
  for (const r of ['home', 'versions', 'download-mods', 'installed-mods', 'downloads', 'skins', 'servers', 'settings']) {
    await p.evaluate((route) => { const el = document.getElementById('nav-' + route); if (el) el.click(); }, r);
    await new Promise((res) => setTimeout(res, 400));
  }
  // Arabic pass over the same screens
  await p.evaluate(() => document.getElementById('lang-toggle').click());
  await new Promise((r) => setTimeout(r, 500));
  for (const r of ['home', 'settings']) {
    await p.evaluate((route) => { const el = document.getElementById('nav-' + route); if (el) el.click(); }, r);
    await new Promise((res) => setTimeout(res, 400));
  }
  await p.evaluate(() => { const t = document.querySelector('.settings-tab[data-settings="updates"]'); if (t) t.click(); });
  await new Promise((r) => setTimeout(r, 400));
  const ar = await p.evaluate(() => ({ dir: document.documentElement.dir, restart: document.getElementById('restart-app') ? document.getElementById('restart-app').textContent : null, note: document.getElementById('restart-note').textContent }));
  console.log('AR ' + JSON.stringify(ar));
  console.log('ERRORS ' + JSON.stringify(errs));
  await p.screenshot({ path: '/downloads/settings-ar-177.png' });
  await b.close();
})();
