const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'/tmp/x', platform:'win32', versions:{}, totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'26.3',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true}),
  mods:{list:()=>Promise.resolve({ok:true,mods:[{id:'sodium',name:'Sodium',enabled:true}]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0,installedOptional:0,optionalTotal:0})}
};`;
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width:1280, height:720 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=m1', { waitUntil:'networkidle0' });
  await new Promise(r=>setTimeout(r,800));
  const out = {};
  const box = async (sel) => p.evaluate((s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); const st=getComputedStyle(e); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),pb:st.paddingBottom, mb:st.marginBottom};}, sel);
  await p.click('#nav-download-mods'); await new Promise(r=>setTimeout(r,800));
  out.search = await box('#mods-search');
  out.sort = await box('#dm-sort-select');
  out.sortWrap = await box('.v3-select-sort');
  out.dmList = await box('#mods-results, .v3-list, .ax-modlist');
  await p.screenshot({path:'/downloads/qa-download-mods.png'});
  await p.click('#nav-installed-mods'); await new Promise(r=>setTimeout(r,800));
  out.pill = await box('.v3-pill');
  out.rowBtn = await box('.v3-row1 .v3-btn, .v3-row1 .btn');
  await p.screenshot({path:'/downloads/qa-installed-mods.png'});
  await p.click('#nav-downloads'); await new Promise(r=>setTimeout(r,600));
  out.empty = await box('.empty-state');
  out.pills = await box('.v3-pills');
  await p.screenshot({path:'/downloads/qa-downloads.png'});
  await p.click('#nav-versions'); await new Promise(r=>setTimeout(r,600));
  out.vlist = await box('.ax-modlist, #versions-list, .v3-list');
  await p.screenshot({path:'/downloads/qa-versions.png'});
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
