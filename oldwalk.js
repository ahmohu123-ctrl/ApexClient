const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = { info:()=>Promise.resolve({ok:true}), appVersion:()=>Promise.resolve({ok:true,version:'1.7.26'}),
 versionsList:()=>Promise.resolve({ok:true,versions:[]}), installedVersions:()=>Promise.resolve({ok:true,versions:[]}),
 java:{detect:()=>Promise.resolve({ok:true})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
 update:{check:()=>Promise.resolve({ok:true})}, prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
 log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{}, launch:()=>Promise.resolve({ok:true,state:'starting'}),
 background:{get:()=>Promise.resolve({ok:true}),pick:()=>Promise.resolve({ok:true}),reset:()=>Promise.resolve({ok:true})},
 mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})} };
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1.2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.evaluateOnNewDocument(stub);
  await p.evaluateOnNewDocument("try{localStorage.setItem('apex.lang','en');}catch(e){}");
  await p.goto('file:///tmp/ac-push/index.html', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 800));
  const items = await p.$$eval('.nav-item', els => els.map(e => e.getAttribute('data-route')));
  const out = [];
  for (const it of items) {
    const sel = '[data-route="' + it + '"]';
    const el = await p.$(sel);
    if (!el) { out.push(it + ': no element'); continue; }
    await el.click();
    await new Promise(r => setTimeout(r, 700));
    const visible = await p.evaluate(() => {
      const v = document.querySelector('.view.is-active, .view:not([hidden])');
      return v ? v.id || v.className : 'none';
    });
    await p.screenshot({ path: '/downloads/oldwalk-' + it + '.png' });
    out.push(it + ' -> ' + visible);
  }
  console.log(JSON.stringify({ screens: out, pageErrors: errs.slice(0, 6), errorCount: errs.length }, null, 1));
  await b.close();
})();
