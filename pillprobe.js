const puppeteer = require('puppeteer-core');
const stub = `window.apexDesktop={info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),appVersion:()=>Promise.resolve({ok:true,version:'1.7.4'}),versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),installedVersions:()=>Promise.resolve({ok:true,versions:[]}),java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),focus:{scan:()=>Promise.resolve({ok:false,reason:'x'})},mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}};`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1366, height: 705 });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/ac-push/index.html?pill=1', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1200));
  const probe = await p.evaluate(() => {
    const out = [];
    for (const x of [560, 620, 683, 740, 800]) {
      const e = document.elementFromPoint(x, 14);
      const chain = [];
      let n = e;
      for (let i = 0; i < 4 && n; i += 1) { const r = n.getBoundingClientRect(); chain.push({ tag: n.tagName, id: n.id, cls: n.className, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], bg: getComputedStyle(n).backgroundColor, radius: getComputedStyle(n).borderRadius }); n = n.parentElement; }
      out.push({ x, chain });
    }
    return out;
  });
  console.log(JSON.stringify(probe, null, 1));
  await p.screenshot({ path: '/downloads/pill-probe.png' });
  await b.close();
})();
