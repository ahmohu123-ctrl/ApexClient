const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'/tmp/x', platform:'win32', versions:{}, totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:0})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:(cb)=>{(window.__cbs=window.__cbs||[]).push(cb);}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true,state:'starting'}),
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`;
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width:1280, height:720 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=java1', { waitUntil:'networkidle0' });
  await new Promise(r=>setTimeout(r,600));
  await p.click('#play-button');
  const fire = (ev) => p.evaluate((e)=>{ (window.__cbs||[]).forEach(cb=>cb(e)); }, ev);
  const read = () => p.evaluate(()=>({ label: document.getElementById('play-label').textContent, status: (window.ApexStatusText||'') }));
  await fire({phase:'prep', label:'Checking Java', step:'checking java'}); await new Promise(r=>setTimeout(r,150));
  console.log('checking:', JSON.stringify(await read()));
  await fire({phase:'java', label:'Downloading Java 21', percent:0, required:'21'}); await new Promise(r=>setTimeout(r,150));
  console.log('java start:', JSON.stringify(await read()));
  await fire({phase:'prep', label:'Still working: downloading done (226s)', step:'downloading Java 21 (12 MB)'}); await new Promise(r=>setTimeout(r,200));
  console.log('stall during java:', JSON.stringify(await read()));
  await p.screenshot({ path:'/downloads/play-java-wait.png' });
  await fire({phase:'prep', label:'Still working: downloading done (101s)', step:'downloading files'}); await new Promise(r=>setTimeout(r,200));
  console.log('stall during files:', JSON.stringify(await read()));
  await b.close();
})();
