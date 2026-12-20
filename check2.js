const puppeteer = require('puppeteer-core');
const base = `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true}), appVersion:()=>Promise.resolve({ok:true,version:'1.6.3'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[]}), installedVersions:()=>Promise.resolve({ok:true,versions:[]}),
  java:{detect:()=>Promise.resolve({ok:true})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})}, prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{}, launch:()=>Promise.resolve({ok:true,state:'starting'}),
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};
`;
const good = base + `
window.apexDesktop.focus = { scan: () => Promise.resolve({ ok:true, method:'powershell', processRows: 214, apps: [
  { pid:7180, pids:[7180,7192,7204,7216], processes:4, key:'chrome.exe', name:'Google Chrome', exe:'chrome.exe', ramMb:1846, title:'YouTube' },
  { pid:4412, pids:[4412,4430], processes:2, key:'discord.exe', name:'Discord', exe:'discord.exe', ramMb:764, title:'Discord' },
  { pid:9024, pids:[9024], processes:1, key:'robloxstudiobeta.exe', name:'Roblox Studio', exe:'robloxstudiobeta.exe', ramMb:1182, title:'Baseplate' }
], totalMb: 3792 }), close: (o) => { window.__closed = (window.__closed||[]).concat(o.pids||[]); return Promise.resolve({ok:true}); } };
`;
const bad = base + `
window.apexDesktop.focus = { scan: () => Promise.resolve({ ok:true, method:'tasklist', processRows:0, apps:[], totalMb:0, reason:'could not read the process list', note:'powershell failed: spawn powershell.exe EPERM | tasklist returned no parsable rows (0 lines)' }), close: () => Promise.resolve({ok:true}) };
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  for (const [tag, script] of [['good', good], ['bad', bad]]) {
    const p = await b.newPage();
    await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.evaluateOnNewDocument(script);
    await p.goto('file:///tmp/apexclient/index.html?v=100', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 400));
    await p.click('#play-button');
    await new Promise(r => setTimeout(r, 900));
    const info = await p.evaluate(() => ({
      rows: document.querySelectorAll('.focus-row').length,
      meta: Array.from(document.querySelectorAll('.focus-sub')).map(e => e.textContent),
      empty: document.getElementById('focus-empty').hidden ? null : document.getElementById('focus-empty').textContent,
      launch: document.getElementById('focus-launch').textContent,
      gain: document.getElementById('focus-gain').textContent
    }));
    if (tag === 'good') { await p.click('#focus-launch'); await new Promise(r => setTimeout(r, 900)); info.closed = await p.evaluate(() => window.__closed); }
    await p.screenshot({ path: '/downloads/shots/focus-' + tag + '-state.png' });
    console.log(tag, JSON.stringify(info), errs.length ? 'ERR ' + errs[0] : '');
    await p.close();
  }
  await b.close();
})();
