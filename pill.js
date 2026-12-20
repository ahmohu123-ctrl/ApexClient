const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = { info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
 appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
 versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
 installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
 java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
 update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
 log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),
 mods:{list:()=>Promise.resolve({ok:true,mods:[{id:'sodium',name:'Sodium',version:'0.9.4',enabled:true},{id:'lithium',name:'Lithium',version:'0.27.1',enabled:true}]}),
 projects:()=>Promise.resolve({ok:true,projects:[]}),
 perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0,installedOptional:0,optionalTotal:0})}};`;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const p=await b.newPage(); await p.setViewport({width:1280,height:720});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=p1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,900));
  await p.click('#nav-installed-mods'); await new Promise(r=>setTimeout(r,900));
  const out = await p.evaluate(()=>{
    const pill=document.getElementById('perf-line'); const row=document.getElementById('profile-tools');
    const kids=row?Array.from(row.children).map(e=>({tag:e.tagName,cls:e.className,h:Math.round(e.getBoundingClientRect().height),txt:(e.textContent||'').trim().slice(0,20)})):[];
    return {pillH: pill?Math.round(pill.getBoundingClientRect().height):null, rowKids:kids};
  });
  console.log(JSON.stringify(out,null,1));
  await p.screenshot({path:'/downloads/fix-installed-mods.png'});
  await b.close();
})();
