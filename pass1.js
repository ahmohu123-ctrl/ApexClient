const puppeteer = require('puppeteer-core');
const fs = require('fs');

const stub = `
const V = [{id:'26.4.1',type:'release'},{id:'26.3',type:'release'},{id:'26.1.2',type:'release'},{id:'1.21.11',type:'release'},{id:'1.21.1',type:'release'},{id:'1.20.1',type:'release'}];
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'C:\\\\Users\\\\Ahmed\\\\AppData\\\\Roaming\\\\.apexclient', platform:'win32', versions:{}, totalMemoryMb:8192, freeMemoryMb:4096, ramMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.9'}),
  versionsList:()=>Promise.resolve({ok:true, versions:V, latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:['26.4.1','1.21.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21}), list:()=>Promise.resolve({ok:true,runtimes:[]})},
  auth:{status:()=>Promise.resolve({ok:true,signedIn:false,name:''}),onEvent:()=>{}, signIn:()=>Promise.resolve({ok:false,reason:'disabled'})},
  update:{check:()=>Promise.resolve({ok:true,available:false,current:'1.6.9'})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}, open:()=>Promise.resolve({ok:true})},
  onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true}),
  uninstall:()=>Promise.resolve({ok:true}),
  background:{get:()=>Promise.resolve({ok:true,path:''}), pick:()=>Promise.resolve({ok:true}), reset:()=>Promise.resolve({ok:true})},
  mods:{
    list:()=>Promise.resolve({ok:true,mods:[{file:'apexmenu-26.4.1-1.1.0.jar',name:'APEX Menu',version:'1.1.0',enabled:true},{file:'sodium.jar',name:'Sodium',version:'0.5.11',enabled:true},{file:'iris.jar',name:'Iris',version:'1.7.0',enabled:false}]}),
    projects:()=>Promise.resolve({ok:true,projects:[{slug:'sodium',title:'Sodium',description:'Modern rendering engine',downloads:1000},{slug:'iris',title:'Iris Shaders',description:'Shader pack support',downloads:900}]}),
    search:()=>Promise.resolve({ok:true,projects:[{slug:'sodium',title:'Sodium',description:'Modern rendering engine',downloads:1000},{slug:'iris',title:'Iris Shaders',description:'Shader pack support',downloads:900}]}),
    perfStatus:()=>Promise.resolve({ok:true,installedRequired:1,requiredTotal:1}),
    install:()=>Promise.resolve({ok:true}), toggle:()=>Promise.resolve({ok:true}), create:()=>Promise.resolve({ok:true})
  }
};`;

const screens = ['home','versions','download-mods','installed-mods','downloads','skins','servers','settings'];

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width:1366, height:705 });
  await p.evaluateOnNewDocument(stub);
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto('file:///tmp/ac-push/index.html?pass=1', { waitUntil:'networkidle0' });
  await new Promise(r=>setTimeout(r,900));

  const audit = async () => p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      return r.width>0 && r.height>0 && cs.visibility!=='hidden' && cs.display!=='none' && parseFloat(cs.opacity||'1')>0.05; };
    const name = el => (el.id? '#'+el.id : el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).join('.'):''));
    const out = { overflowX: document.documentElement.scrollWidth - window.innerWidth,
                  overflowY: document.documentElement.scrollHeight - window.innerHeight, clipped: [], offscreen: [], controls: [], overlaps: [], scrollboxes: [] };
    const all = [...document.querySelectorAll('body *')].filter(vis);
    for (const el of all) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      const txt = (el.innerText||'').trim();
      // text clipped inside its own box
      if (txt && el.children.length === 0) {
        const clipX = el.scrollWidth - el.clientWidth > 2 && cs.overflowX !== 'visible';
        const clipY = el.scrollHeight - el.clientHeight > 2 && cs.overflowY === 'hidden';
        if (clipX || clipY) out.clipped.push({ el: name(el), text: txt.slice(0,50), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
      }
      // scrollable regions (informational)
      if ((el.scrollHeight - el.clientHeight > 4 || el.scrollWidth - el.clientWidth > 4) &&
          (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || cs.overflowX === 'auto' || cs.overflowX === 'scroll')) {
        out.scrollboxes.push({ el: name(el), sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth });
      }
      // off the viewport
      if ((r.right > window.innerWidth + 0.5 || r.left < -0.5 || r.bottom > window.innerHeight + 0.5 || r.top < -0.5)) {
        let scroller = false; let n = el.parentElement;
        while (n && n !== document.body) { const ncs = getComputedStyle(n);
          if (/(auto|scroll)/.test(ncs.overflowY + ncs.overflowX)) { scroller = true; break; } n = n.parentElement; }
        if (!scroller) out.offscreen.push({ el: name(el), text: txt.slice(0,40), r:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)] });
      }
      const clickable = el.matches('button, a, input, select, [role=button], [onclick], .v3-btn, .tab, [data-action]') && cs.pointerEvents !== 'none';
      if (clickable) out.controls.push({ el: name(el), text: txt.slice(0,40), r:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], disabled: el.disabled===true });
    }
    // overlap between sibling-level controls that share a positioned ancestor
    for (let i=0;i<out.controls.length;i++) for (let j=i+1;j<out.controls.length;j++) {
      const A=out.controls[i].r, B=out.controls[j].r;
      const ox = Math.min(A[0]+A[2],B[0]+B[2]) - Math.max(A[0],B[0]);
      const oy = Math.min(A[1]+A[3],B[1]+B[3]) - Math.max(A[1],B[1]);
      if (ox > 2 && oy > 2) out.overlaps.push([out.controls[i].el, out.controls[j].el, Math.round(ox), Math.round(oy)]);
    }
    return out;
  });

  const report = {};
  for (const s of screens) {
    const ok = await p.evaluate((s) => { const n = document.querySelector('#nav-'+s); if (!n) return false; n.click(); return true; }, s);
    await new Promise(r=>setTimeout(r, s==='download-mods'?1500:700));
    await p.screenshot({ path:'/downloads/pass-'+s+'.png' });
    report[s] = { navFound: ok, ...(await audit()) };
  }
  report.__errors = errors;
  fs.writeFileSync('/tmp/pass1.json', JSON.stringify(report, null, 1));
  await b.close();
  console.log('done', Object.keys(report).length, 'errors', errors.length);
})();
