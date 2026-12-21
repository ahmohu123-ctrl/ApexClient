const puppeteer = require('puppeteer-core');
const stub = `window.apexDesktop={info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192,freeMemoryMb:4096}),appVersion:()=>Promise.resolve({ok:true,version:'1.7.7'}),versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),installedVersions:()=>Promise.resolve({ok:true,versions:[]}),java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},log:{note:()=>{},open:()=>Promise.resolve({ok:true})},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true,state:'starting'}),restart:()=>Promise.resolve({ok:true}),focus:{scan:()=>Promise.resolve({ok:false,reason:'x'})},mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}};`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1100, height: 700 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?dbg=1', { waitUntil: 'networkidle0' });
  await p.evaluate(() => { const el = document.getElementById('status-text'); const pill = document.getElementById('status-pill'); el.textContent = 'Starting Minecraft 26.4.1'; pill.hidden = false; });
  await new Promise((r) => setTimeout(r, 300));
  const out = await p.evaluate(() => {
    const pill = document.getElementById('status-pill');
    const cs = getComputedStyle(pill);
    const r = pill.getBoundingClientRect();
    return { w: r.width, minW: cs.minWidth, flex: cs.flex, width: cs.width, maxW: cs.maxWidth, parentW: pill.parentElement.getBoundingClientRect().width, cls: pill.className };
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
