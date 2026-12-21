const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('console', (m) => console.log('C ' + m.text()));
  await p.evaluateOnNewDocument(() => {
    const iv = setInterval(() => {
      if (window.apexDesktop && window.apexDesktop.prefs && !window.__wrapped) {
        window.__wrapped = true;
        const orig = window.apexDesktop.prefs.set;
        window.apexDesktop.prefs.set = function (patch) {
          if (patch && Object.prototype.hasOwnProperty.call(patch, 'activeProfile')) {
            console.log('ACTIVE-WRITE ' + JSON.stringify(patch.activeProfile) + ' :: ' + (new Error().stack || '').split('\n').slice(1, 6).join(' <- '));
          }
          return orig.apply(this, arguments);
        };
        clearInterval(iv);
      }
    }, 0);
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 4000));
  const st = await p.evaluate(() => ({ active: (window.ApexProfile.active() || {}).id, sel: document.getElementById('version-select').value, opts: [...document.getElementById('version-select').options].slice(0, 4).map((o) => o.value) }));
  console.log('STATE ' + JSON.stringify(st));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.message)); process.exit(1); });
