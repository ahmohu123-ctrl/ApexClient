const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = { info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
 appVersion:()=>Promise.resolve({ok:true,version:'1.6.9'}),
 versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
 installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
 java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
 update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
 log:{note:()=>{}},onProgress:(cb)=>{(window.__cbs=window.__cbs||[]).push(cb);},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),
 mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}};`;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:1280,height:720});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=rec1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,700));
  await p.click('#play-button');
  const fire = (e)=>p.evaluate((ev)=>{(window.__cbs||[]).forEach(cb=>cb(ev));}, e);
  const read = ()=>p.evaluate(()=>({label:document.getElementById('play-label').textContent, cls:document.getElementById('play-button').className, title:document.getElementById('play-button').title, toastHidden:document.getElementById('toast').hidden, toast:document.getElementById('toast').textContent}));
  await fire({phase:'error', label:'Minecraft closed right after starting (code 1): something about Java - log: x'}); await new Promise(r=>setTimeout(r,200));
  console.log('after error :', JSON.stringify(await read()));
  await fire({phase:'running', label:'Minecraft is running', recovered:true}); await new Promise(r=>setTimeout(r,200));
  console.log('after window:', JSON.stringify(await read()));
  await p.screenshot({path:'/downloads/play-recovered.png'});
  await b.close();
})();
