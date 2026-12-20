const puppeteer = require('puppeteer-core');
function page(ok) { return `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:(p)=>{window.__saved=p;return Promise.resolve({ok:true});}},
  log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),
  focus:{scan:()=>Promise.resolve({ok:true,method:'powershell',totalMb:4200,apps:[
      {key:'chrome',name:'Chrome',exe:'chrome.exe',ramMb:3100,processes:12,pids:[11,12,13]},
      {key:'discord',name:'Discord',exe:'discord.exe',ramMb:820,processes:4,pids:[21,22]}]}),
    close:(o)=>Promise.resolve(${ok ? "{ok:true,closed:o.pids}" : "{ok:false,closed:[],failed:o.pids,reason:'Windows refused: this app belongs to another user or needs administrator rights'}"})},
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`; }
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  for (const ok of [true, false]) {
    const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
    await p.setViewport({width:1280,height:720});
    await p.evaluateOnNewDocument(page(ok));
    await p.goto('file:///tmp/ac-push/index.html?v=close-' + ok,{waitUntil:'networkidle0'});
    await new Promise(r=>setTimeout(r,700));
    await p.evaluate(async ()=>{ await window.ApexFocus.open(); await new Promise(r=>setTimeout(r,700)); });
    // both apps start picked; turn Chrome to KEEP then back to CLOSE to exercise the press
    const box = await p.evaluate(()=>{ const e=document.querySelector('[data-focus-toggle]'); const b=e.getBoundingClientRect(); return {x:Math.round(b.x+b.width/2), y:Math.round(b.y+b.height/2)}; });
    await p.mouse.click(box.x, box.y); await new Promise(r=>setTimeout(r,300));  // -> KEEP
    await p.mouse.click(box.x, box.y); await new Promise(r=>setTimeout(r,900));  // -> CLOSE, must close now
    const out = await p.evaluate(()=>({
      label: document.querySelector('[data-focus-toggle] .focus-switch-label').textContent,
      rowClass: document.querySelector('.focus-row').className,
      sub: document.querySelector('.focus-row .focus-sub').textContent.trim(),
      saved: window.__saved || null
    }));
    console.log(ok ? 'close ok:' : 'close refused:', JSON.stringify(out));
    await p.screenshot({path:'/downloads/focus-close-' + (ok?'ok':'refused') + '.png'});
    await p.close(); await ctx.close();
  }
  await b.close();
})();
