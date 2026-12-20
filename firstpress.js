const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.7.0'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>{window.__launched=true;return Promise.resolve({ok:true});},
  focus:{scan:()=>Promise.resolve({ok:true,method:'powershell',totalMb:4200,apps:[
      {key:'chrome',name:'Chrome',exe:'chrome.exe',ramMb:3100,processes:12,pids:[11,12,13]},
      {key:'discord',name:'Discord',exe:'discord.exe',ramMb:820,processes:4,pids:[21,22]}]}),
    close:(o)=>{ window.__closed=(window.__closed||0)+1; window.__closedPids=o.pids; return Promise.resolve({ok:true,closed:o.pids}); }},
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const p=await b.newPage(); await p.setViewport({width:1366,height:705});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?fp=1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,600));
  await p.evaluate(()=>{ const pb=document.getElementById('play-button'); pb.click(); });
  await new Promise(r=>setTimeout(r,900));
  const before = await p.evaluate(()=>{ const rows=[...document.querySelectorAll('.focus-row')]; return rows.map(r=>({label:r.querySelector('.focus-switch-label').textContent, pressed:r.querySelector('[data-focus-toggle]').getAttribute('aria-pressed'), disabled:r.querySelector('[data-focus-toggle]').disabled})); });
  const gain0 = await p.evaluate(()=>document.getElementById('focus-gain').textContent);
  // ONE press on the row that says CLOSE
  await p.evaluate(()=>{ const rows=[...document.querySelectorAll('.focus-row')]; const r=rows.find(x=>x.querySelector('.focus-switch-label').textContent.trim().toUpperCase()==='CLOSE'); r.querySelector('[data-focus-toggle]').click(); });
  await new Promise(r=>setTimeout(r,700));
  const after = await p.evaluate(()=>({ closedCalls: window.__closed||0, pids: window.__closedPids||null,
    rows: [...document.querySelectorAll('.focus-row')].map(r=>({label:r.querySelector('.focus-switch-label').textContent, disabled:r.querySelector('[data-focus-toggle]').disabled})),
    gain: document.getElementById('focus-gain').textContent }));
  // press the now-CLOSED row again
  await p.evaluate(()=>{ const rows=[...document.querySelectorAll('.focus-row')]; const r=rows.find(x=>x.querySelector('.focus-switch-label').textContent.trim().toUpperCase()==='CLOSED'); if(r) r.querySelector('[data-focus-toggle]').click(); });
  await new Promise(r=>setTimeout(r,500));
  const after2 = await p.evaluate(()=>({ closedCalls: window.__closed||0 }));
  console.log(JSON.stringify({before, gain0, after, after2}, null, 1));
  await p.screenshot({path:'/downloads/focus-firstpress.png'});
  await b.close();
})();
