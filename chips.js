const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true, gameDir:'/tmp/x', platform:'win32', versions:{}, totalMemoryMb:8192, freeMemoryMb:4096}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.7.7'}),
  versionsList:()=>Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'26.3',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true, versions:[]}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},
  prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{},open:()=>Promise.resolve({ok:true})}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{},
  launch:()=>Promise.resolve({ok:true,state:'starting'}),
  restart:()=>Promise.resolve({ok:true}),
  focus:{scan:()=>Promise.resolve({ok:false,reason:'x'})},
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true,installedRequired:0,requiredTotal:0})}
};`;
(async () => {
  const tag = process.argv[2] || 'before';
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
  for (const [w, h] of [[1366, 705], [1100, 700]]) {
    for (const lang of ['en', 'ar']) {
      const ctx = await b.createBrowserContext();
      const p = await ctx.newPage();
      await p.setViewport({ width: w, height: h });
      await p.evaluateOnNewDocument(stub);
      await p.goto('file:///tmp/ac-push/index.html?v=' + tag, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 900));
      if (lang === 'ar') {
        await p.evaluate(() => { const t = document.getElementById('lang-toggle'); if (t) t.click(); });
        await new Promise((r) => setTimeout(r, 700));
      }
      // give the status line a real sentence, the way a long step does
      await p.evaluate(() => { if (window.ApexStatusText !== undefined) window.ApexStatusText = 'x'; const el = document.getElementById('status-text'); const pill = document.getElementById('status-pill'); if (el && pill) { el.textContent = 'Starting Minecraft 26.4.1'; pill.hidden = false; } });
      await new Promise((r) => setTimeout(r, 300));
      const geo = await p.evaluate(() => {
        const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b2 = e.getBoundingClientRect(); return [Math.round(b2.x), Math.round(b2.y), Math.round(b2.width), Math.round(b2.height)]; };
        return { bar: r('.bottombar'), picker: r('#version-picker'), status: r('#status-pill'), play: r('#play-button'), log: r('#open-log'), dir: document.documentElement.dir };
      });
      console.log(JSON.stringify({ w, lang, geo }));
      await p.screenshot({ path: '/downloads/chips-' + tag + '-' + w + '-' + lang + '.png' });
      await ctx.close();
    }
  }
  await b.close();
})();
