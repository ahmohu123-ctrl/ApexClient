const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await p.evaluateOnNewDocument(() => {
    const iv = setInterval(() => {
      if (window.apexDesktop && window.apexDesktop.prefs) {
        const orig = window.apexDesktop.prefs.get;
        window.apexDesktop.prefs.get = function () {
          return new Promise((res) => setTimeout(() => { orig().then(res); }, 9000));
        };
        clearInterval(iv);
      }
    }, 0);
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  const at = await p.evaluate(async () => {
    const start = Date.now();
    while (!document.getElementById('play-button') && Date.now() - start < 3000) await new Promise((r) => setTimeout(r, 10));
    const prof = window.ApexProfile ? window.ApexProfile.list().length : -1;
    document.getElementById('play-button').click();
    return { msToButton: Date.now() - start, profilesInMemoryAtClick: prof };
  });
  console.log('CLICK ' + JSON.stringify(at));
  await new Promise((r) => setTimeout(r, 2000));
  const focusOpen = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; });
  if (focusOpen) await p.evaluate(() => document.getElementById('focus-skip').click());
  console.log('FOCUS ' + focusOpen);
  await new Promise((r) => setTimeout(r, 16000));
  const after = await p.evaluate(() => ({ n: window.ApexProfile.list().length, ids: window.ApexProfile.list().map((x) => x.id), active: (window.ApexProfile.active() || {}).id, status: (document.getElementById('status-text') || {}).textContent }));
  console.log('AFTER ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/v175-race.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
