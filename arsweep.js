const puppeteer = require('puppeteer-core');
const fs = require('fs');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:1966}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.7.0'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'},{id:'1.21.11',type:'release'}],latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21}),choose:()=>Promise.resolve({ok:true,path:'C:/j/java.exe',major:21}),auto:()=>Promise.resolve({ok:true,path:'C:/j/java.exe',major:21})},
  auth:{status:()=>Promise.resolve({ok:true,signedIn:false}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{},open:()=>Promise.resolve({ok:true})},
  onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),uninstall:()=>Promise.resolve({ok:true}),
  background:{get:()=>Promise.resolve({ok:true}),pick:()=>Promise.resolve({ok:true}),reset:()=>Promise.resolve({ok:true})},
  mods:{list:()=>Promise.resolve({ok:true,mods:[{file:'a.jar',name:'Sodium',version:'0.5',enabled:true},{file:'b.jar',name:'Iris',version:'1.7',enabled:false}]}),
        projects:()=>Promise.resolve({ok:true,projects:[]}),
        search:()=>Promise.resolve({ok:true,hits:[{id:'sodium',slug:'sodium',title:'Sodium',description:'Fast renderer',author:'jellysquid',categories:['optimization'],versions:['mc1.21'],downloads:1000,icon:null}],total:1}),
        perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0})}
};`;
const screens = ['home','versions','download-mods','installed-mods','downloads','skins','servers','settings'];
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  const p = await b.newPage();
  await p.setViewport({width:1366,height:705});
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?ar=1',{waitUntil:'networkidle0'});
  await new Promise(r=>setTimeout(r,700));
  // switch to Arabic through the UI control
  await p.evaluate(()=>{ const btn=document.querySelector('[data-action="toggle-language"]'); if(btn) btn.click(); });
  await new Promise(r=>setTimeout(r,600));
  const lang = await p.evaluate(()=>({lang:document.documentElement.lang, dir:document.documentElement.dir}));
  const report = {};
  for (const s of screens) {
    await p.evaluate((s)=>{ const n=document.querySelector('#nav-'+s); if(n) n.click(); }, s);
    await new Promise(r=>setTimeout(r, s==='download-mods'?1400:800));
    await p.screenshot({path:'/downloads/ar-'+s+'.png'});
    const rows = await p.evaluate(()=>{
      const out=[];
      const walk=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      let n; while((n=walk.nextNode())){
        const t=(n.textContent||'').trim(); if(!t) continue;
        const el=n.parentElement; if(!el) continue;
        const cs=getComputedStyle(el);
        if(cs.display==='none'||cs.visibility==='hidden'||el.offsetParent===null) continue;
        const r=el.getBoundingClientRect(); if(r.width<1||r.height<1) continue;
        out.push({t, el: el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).slice(0,2).join('.'):''), r:[Math.round(r.left),Math.round(r.top)]});
      }
      return out;
    });
    // anything Latin that is not an allowed brand/technical token
    const allow = /^(PLAY|LOG|APEX|APEX CLIENT|Minecraft|Minecraft: Java Edition|Fabric|Forge|NeoForge|Modrinth|Java|Windows|macOS|Linux|FPS|RAM|GB|MB|KB|PvP|HUD|UI|Skin|Skins|ID|OK|MS|Mojang|Microsoft|Sodium|Iris|OptiFine|Bedrock|Java Edition|v[\d.]+|[\d.]+)$/i;
    const latin = rows.filter(r => /[A-Za-z]{2,}/.test(r.t) && !allow.test(r.t.replace(/[·:•|]/g,' ').trim()));
    report[s] = { total: rows.length, latin: latin.slice(0,40) };
  }
  fs.writeFileSync('/tmp/ar-report.json', JSON.stringify({lang, report}, null, 1));
  const summary = Object.entries(report).map(([k,v]) => k+': '+v.latin.length).join(' | ');
  console.log('lang', JSON.stringify(lang), summary);
  await b.close();
})();
