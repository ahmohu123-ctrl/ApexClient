const stub = `
window.apexDesktop = {
  info: () => Promise.resolve({ok:true, gameDir:'C:\\\\Users\\\\ahmed\\\\.apex', platform:'win32', versions:{}, totalMemoryMb:16384}),
  appVersion: () => Promise.resolve({ok:true, version:'1.7.15'}),
  versionsList: () => Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'1.21.1',type:'release'}], latest:{release:'26.4.1'}}),
  installedVersions: () => Promise.resolve({ok:true, versions:['26.4.1']}),
  java: { detect: () => Promise.resolve({ok:true, path:'C:\\\\Program Files\\\\Java\\\\jdk-21\\\\bin\\\\javaw.exe', major:21}) },
  auth: { status: () => Promise.resolve({ok:true, account:{name:'Ahmed'}}), onEvent: () => {} },
  update: { check: () => Promise.resolve({ok:true}) },
  prefs: { get: () => Promise.resolve({ok:true, prefs:{lang:'ar'}}), set: () => Promise.resolve({ok:true}) },
  log: { note: () => {}, lines: () => Promise.resolve({ok:true, lines:[]}) },
  onProgress: (cb) => { (window.__cbs = window.__cbs || []).push(cb); },
  onLog: () => {}, onNotice: () => {},
  launch: () => Promise.resolve({ok:true}),
  focus: { scan: () => Promise.resolve({ok:false, reason:'x'}) },
  mods: {
    list: () => Promise.resolve({ok:true, mods:[
      { id:'sodium', name:'Sodium', version:'0.6.13+mc26.4.1', file:'sodium-fabric-0.6.13+mc26.4.1.jar', enabled:true },
      { id:'lithium', name:'Lithium', version:'0.15.3+mc26.4.1', file:'lithium-fabric-0.15.3+mc26.4.1.jar', enabled:true }
    ]}),
    projects: () => Promise.resolve({ok:true, projects:[]}),
    perfStatus: () => Promise.resolve({ok:true, mods:[]}),
    checkUpdates: () => Promise.resolve({ok:true, updates:[]})
  }
};
`;

const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  for (const lang of ['ar','en']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.evaluateOnNewDocument(stub);
    await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('apex.lang', l); } catch (e) {} }, lang);
    await p.goto('file:///tmp/ac-push/index.html?lang=' + lang, { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 1600));
    // exactly what QA did: call the shared writer with a download string
    const before = await p.evaluate(() => { const el = document.getElementById('status-pill'); const r = el.getBoundingClientRect(); return { hidden: el.hidden, w: Math.round(r.width), h: Math.round(r.height) }; });
    await p.evaluate(() => window.ApexUI.setStatus('Downloading sodium-fabric.jar • 47% • 9.1 MB/s', 'downloading'));
    await new Promise(r => setTimeout(r, 300));
    const after = await p.evaluate(() => { const el = document.getElementById('status-pill'); const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      return { hidden: el.hidden, display: cs.display, w: Math.round(r.width), h: Math.round(r.height), text: document.getElementById('status-text').textContent, state: el.getAttribute('data-state') }; });
    // and an empty status still hides it
    await p.evaluate(() => window.ApexUI.setStatus('', 'ready'));
    await new Promise(r => setTimeout(r, 200));
    const empty = await p.evaluate(() => { const el = document.getElementById('status-pill'); return { hidden: el.hidden, w: Math.round(el.getBoundingClientRect().width) }; });
    // the strings that were wrong
    const strs = await p.evaluate(() => ({
      ctaSeed: (function(){ try { return document.documentElement.lang; } catch(e){ return ''; } })(),
      installed: (window.ApexUI && 1) ? document.querySelector('[data-i18n="k.installed"]') ? document.querySelector('[data-i18n="k.installed"]').textContent : null : null
    }));
    console.log(lang, 'before', JSON.stringify(before), 'after', JSON.stringify(after), 'empty', JSON.stringify(empty));
    console.log(lang, 'pageerrors', errs.length ? errs.slice(0,2) : 'none');
    await p.close();
  }
  await b.close();
})();
