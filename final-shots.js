const puppeteer = require('puppeteer-core');
const base = `
window.apexDesktop = { info:()=>Promise.resolve({ok:true}), appVersion:()=>Promise.resolve({ok:true,version:'1.6.3'}),
 versionsList:()=>Promise.resolve({ok:true,versions:[]}), installedVersions:()=>Promise.resolve({ok:true,versions:[]}),
 java:{detect:()=>Promise.resolve({ok:true})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
 update:{check:()=>Promise.resolve({ok:true})}, prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
 log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{}, launch:()=>Promise.resolve({ok:true,state:'starting'}),
 mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})} };
`;
const bad = base + `window.apexDesktop.focus = { scan: () => Promise.resolve({ ok:true, method:'tasklist', processRows:0, apps:[], totalMb:0,
  reason:'could not read the process list', note:'powershell failed: spawn powershell.exe EPERM' }), close: () => Promise.resolve({ok:true}) };`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  for (const [tag, q, script] of [['en','?focus=demo&v=110',''], ['ar','?focus=demo&lang=ar&v=110',''], ['fail','?v=110', bad]]) {
    const p = await b.newPage();
    await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (script) await p.evaluateOnNewDocument(script);
    await p.evaluateOnNewDocument("try{localStorage.setItem('apex.lang','" + (tag === 'ar' ? 'ar' : 'en') + "');}catch(e){}");
    await p.goto('file:///tmp/apexclient/index.html' + q, { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 500));
    if (tag === 'fail') { await p.click('#play-button'); await new Promise(r => setTimeout(r, 900)); }
    if (tag === 'ar') { await p.click('.focus-row[data-key="spotify.exe"] [data-focus-toggle]'); await new Promise(r=>setTimeout(r,250)); }
    await p.screenshot({ path: '/downloads/shots/focus-' + tag + '-1.6.3.png' });
    const meta = await p.evaluate(() => Array.from(document.querySelectorAll('.focus-sub')).slice(0,3).map(e=>e.textContent));
    console.log(tag, JSON.stringify(meta), errs.length ? 'ERR '+errs[0] : '');
    await p.close();
  }
  await b.close();
})();
