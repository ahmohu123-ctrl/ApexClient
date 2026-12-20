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
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0})}
};`;
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width:1280, height:720 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?v=v2', { waitUntil:'networkidle0' });
  await new Promise(r=>setTimeout(r,800));
  await p.screenshot({path:'/downloads/fix-home.png'});
  // download mods with a synthetic list so the bottom of the list is visible
  await p.click('#nav-download-mods'); await new Promise(r=>setTimeout(r,700));
  await p.evaluate(() => {
    const host = document.querySelector('#mods-results') || document.querySelector('.v3-list') || document.querySelector('.ax-modlist');
    if (!host) { window.__noHost = true; return; }
    host.innerHTML = '';
    for (let i=0;i<14;i++) {
      const row = document.createElement('div');
      row.className = 'mod-row v3-card';
      row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:12px;margin-bottom:8px;background:#1a1a22;border-radius:8px;';
      row.innerHTML = '<div style="width:40px;height:40px;background:#2a2a36;border-radius:6px"></div><div style="flex:1"><div style="color:#fff;font:600 13px sans-serif">Synthetic mod ' + (i+1) + '</div><div style="color:#8a8a96;font:11px sans-serif">A row that exists only to show where the list ends</div></div><button class="v3-btn">Install</button>';
      host.appendChild(row);
    }
    window.__hostId = host.id || host.className;
  });
  await new Promise(r=>setTimeout(r,400));
  await p.screenshot({path:'/downloads/fix-download-mods.png'});
  const host = await p.evaluate(()=>window.__hostId || (window.__noHost ? 'NO HOST' : '?'));
  await p.click('#nav-downloads'); await new Promise(r=>setTimeout(r,600));
  await p.screenshot({path:'/downloads/fix-downloads.png'});
  await p.click('#nav-settings'); await new Promise(r=>setTimeout(r,600));
  const w = await p.evaluate(()=>{const a=document.getElementById('java-browse'),c=document.getElementById('java-auto'); const r=e=>e?Math.round(e.getBoundingClientRect().width):null; return {browse:r(a),auto:r(c), h1:a?Math.round(a.getBoundingClientRect().height):null};});
  await p.screenshot({path:'/downloads/fix-settings.png'});
  console.log('list host:', host, 'buttons:', JSON.stringify(w));
  await b.close();
})();
