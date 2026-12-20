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
  focus:{
    scan:()=>Promise.resolve({ok:true,method:'powershell',totalMb:4200,apps:[
      {key:'chrome',name:'Chrome',exe:'chrome.exe',ramMb:3100,processes:12,pids:[11,12,13]},
      {key:'discord',name:'Discord',exe:'discord.exe',ramMb:820,processes:4,pids:[21,22]}]}),
    close:(o)=>Promise.resolve({ok:false,closed:[],failed:o.pids,reason:'Windows refused: this app belongs to another user or needs administrator rights'})
  },
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:1280,height:720});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=fail1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,700));
  await p.evaluate(async ()=>{ await window.ApexFocus.open(); await new Promise(r=>setTimeout(r,600)); });
  // choose both apps to close, then press the confirm button
  // real mouse clicks on the row buttons, not element.click()
  const boxes = await p.evaluate(()=>[...document.querySelectorAll('[data-focus-toggle]')].map(e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};}));
  for (const bb of boxes) { await p.mouse.click(bb.x, bb.y); await new Promise(r=>setTimeout(r,200)); }
  const diag1 = await p.evaluate(()=>({pressed:[...document.querySelectorAll('[data-focus-toggle]')].map(e=>e.getAttribute('aria-pressed')+'/'+e.textContent.trim()),
    err: document.documentElement.getAttribute('data-error'), rej: document.documentElement.getAttribute('data-reject')}));
  await new Promise(r=>setTimeout(r,300));
  const diag2 = await p.evaluate(()=>{ const b=document.querySelector('[data-focus-action="launch"]'); return {label:b?b.textContent.trim():null, pressed:[...document.querySelectorAll('[data-focus-toggle]')].map(e=>e.getAttribute('aria-pressed'))}; });
  console.log('after toggle clicks:', JSON.stringify(diag1), JSON.stringify(diag2));
  const label = await p.evaluate(()=>{ const b=document.querySelector('[data-focus-action="launch"]'); return b?b.textContent.trim():null; });
  await p.click('[data-focus-action="launch"]');
  await new Promise(r=>setTimeout(r,1200));
  const out = await p.evaluate(()=>({
    subs: Array.from(document.querySelectorAll('.focus-row .focus-sub')).map(e=>e.textContent.trim()),
    failed: Array.from(document.querySelectorAll('.focus-row.is-failed')).length,
    layerHidden: document.getElementById('focus-layer').hidden
  }));
  console.log('button before press:', JSON.stringify(label));
  console.log(JSON.stringify(out));
  await b.close();
})();
