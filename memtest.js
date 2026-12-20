const puppeteer = require('puppeteer-core');
const stub = (total) => `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'/tmp/x', platform:'win32', versions:{}, totalMemoryMb:${total}, freeMemoryMb:${Math.round(total/2)}}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true}),
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`;
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  for (const total of [4096, 8192, 1966]) {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width:1280, height:720 });
    await p.evaluateOnNewDocument(stub(total));
    await p.goto('file:///tmp/ac-push/index.html?v=' + total, { waitUntil:'networkidle0' });
    await new Promise(r=>setTimeout(r,600));
    await p.click('#nav-settings');
    await new Promise(r=>setTimeout(r,700));
    const out = await p.evaluate(() => {
      const s = document.getElementById('settings-memory');
      const note = document.querySelector('[data-i18n="v.settings.memory.note"]');
      return { total: (window.apexDesktop && window.apexDesktop.info) ? 'stub' : 'none',
        options: Array.from(s.options).map(o=>o.textContent), value: s.value,
        note: note ? note.textContent : null, stored: localStorage.getItem('apex.memoryMb') };
    });
    console.log('machine MB=' + total, JSON.stringify(out));
    await p.screenshot({ path: '/downloads/mem-' + total + '.png' });
    await p.close(); await ctx.close();
  }
  await b.close();
})();
