const puppeteer = require('puppeteer-core');
const stub = `window.apexDesktop={info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192,freeMemoryMb:4096}),appVersion:()=>Promise.resolve({ok:true,version:'1.7.7'}),versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),installedVersions:()=>Promise.resolve({ok:true,versions:[]}),java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},log:{note:()=>{},open:()=>Promise.resolve({ok:true})},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),restart:()=>Promise.resolve({ok:true,restarting:true}),focus:{scan:()=>Promise.resolve({ok:false,reason:'x'})},mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}};`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1366, height: 705 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?set=1', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 700));
  await p.evaluate(() => document.getElementById('nav-settings').click());
  await new Promise((r) => setTimeout(r, 600));
  await p.evaluate(() => { const t = document.querySelector('.settings-tab[data-settings="updates"]'); if (t) t.click(); });
  await new Promise((r) => setTimeout(r, 500));
  const row = await p.evaluate(() => {
    const el = document.getElementById('restart-app');
    const grp = el ? el.closest('.setting').getAttribute('data-group') : null;
    const r = el ? el.getBoundingClientRect() : null;
    const groups = [...document.querySelectorAll('.setting[data-group]')].map((x) => [x.getAttribute('data-group'), getComputedStyle(x).display]);
    return { text: el ? el.textContent : null, group: grp, rect: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, groups };
  });
  console.log(JSON.stringify(row));
  await p.screenshot({ path: '/downloads/restart-row.png' });
  await b.close();
})();
