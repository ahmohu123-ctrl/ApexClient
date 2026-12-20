const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),
  focus:{scan:()=>Promise.resolve({ok:true,method:'powershell',totalMb:4200,apps:[
      {key:'chrome',name:'Chrome',exe:'chrome.exe',ramMb:3100,processes:12,pids:[11,12,13]},
      {key:'discord',name:'Discord',exe:'discord.exe',ramMb:820,processes:4,pids:[21,22]}]}),
    close:(o)=>Promise.resolve({ok:true,closed:o.pids})},
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:1280,height:720});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=cmp1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,700));
  const a = await p.evaluate(async ()=>{ await window.ApexFocus.open(); await new Promise(r=>setTimeout(r,800));
    return {toggles:[...document.querySelectorAll('[data-focus-toggle]')].map(e=>e.getAttribute('aria-pressed')), launch:(document.querySelector('[data-focus-action="launch"]')||{}).textContent}; });
  console.log('open():', JSON.stringify(a));
  const b2 = await p.evaluate(async ()=>{ window.ApexFocus.close(); window.ApexFocus.preview([{key:'chrome',name:'Chrome',exe:'chrome.exe',ramMb:3100,processes:12,pids:[11]}]);
    await new Promise(r=>setTimeout(r,400));
    return {toggles:[...document.querySelectorAll('[data-focus-toggle]')].map(e=>e.getAttribute('aria-pressed')), launch:(document.querySelector('[data-focus-action="launch"]')||{}).textContent}; });
  console.log('preview():', JSON.stringify(b2));
  await b.close();
})();
