const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'/tmp/x', platform:'win32', versions:{}, totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'26.3',type:'release'},{id:'1.21.11',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:(cb)=>{(window.__cbs=window.__cbs||[]).push(cb);}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true,state:'starting'}),
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0})}
};`;
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width:1280, height:720 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=qa1', { waitUntil:'networkidle0' });
  await new Promise(r=>setTimeout(r,800));
  for (const route of ['home','versions','download-mods','installed-mods','downloads','settings']) {
    await p.click('#nav-' + route);
    await new Promise(r=>setTimeout(r,700));
    await p.screenshot({ path: '/downloads/qa-' + route + '.png' });
  }
  const boxes = await p.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}; };
    return { browse: r('#java-browse'), autodetect: r('#java-auto'), search: r('#mods-search'), sort: r('#dm-sort-select'), sortWrap: r('.v3-select-sort') };
  });
  console.log(JSON.stringify(boxes));
  await b.close();
})();
