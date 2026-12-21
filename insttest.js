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
  for (const lang of ['en','ar']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.evaluateOnNewDocument(stub);
    await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('apex.lang', l); } catch (e) {} }, lang);
    await p.goto('file:///tmp/ac-push/index.html?lang=' + lang, { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 1600));
    await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'download', label:'assets', files:3, speed:9.1*1048576, percent:64, done:410000000, total:640000000, eta:31 })));
    await new Promise(r => setTimeout(r, 400));
    await p.evaluate(() => (window.__cbs||[]).forEach(cb => cb({ phase:'installed', versionId:'26.4.1', percent:100, done:1, total:1, speed:0, eta:0, files:1 })));
    await new Promise(r => setTimeout(r, 600));
    const out = await p.evaluate(() => {
      const st = document.getElementById('status-text');
      const pill = st ? st.closest('[data-state]') || st.parentElement : null;
      const play = document.getElementById('play-button');
      const playLabel = document.getElementById('play-label');
      const dl = document.getElementById('dl-big');
      const cs = pill ? getComputedStyle(pill) : null;
      const r = pill ? pill.getBoundingClientRect() : null;
      return { status: st ? st.textContent : null, pillState: pill ? pill.getAttribute('data-state') : null,
        pillDisplay: cs ? cs.display : null, pillBox: r ? [Math.round(r.width), Math.round(r.height)] : null,
        play: playLabel ? playLabel.textContent.replace(/\s+/g,' ').trim().slice(0,44) : null, playState: play ? play.getAttribute('data-state') : null, playHidden: play ? play.hidden : null, dlHidden: dl ? dl.hidden : null };
    });
    console.log(lang, JSON.stringify(out));
    await p.screenshot({ path: '/downloads/installed-' + lang + '.png' });
    console.log(lang, 'pageerrors', errs.length ? errs.slice(0,3) : 'none');
    await p.close();
  }
  await b.close();
})();
