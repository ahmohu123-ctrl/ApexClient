const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await p.evaluateOnNewDocument(() => {
    window.__wrapped = false;
    const iv = setInterval(() => {
      if (window.apexDesktop && window.apexDesktop.prefs) {
        window.apexDesktop.prefs.get = function () { return Promise.reject(new Error('prefs read failed (test)')); };
        window.__wrapped = true;
        clearInterval(iv);
      }
    }, 0);
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 1500));
  const st = await p.evaluate(() => ({ wrapped: window.__wrapped, n: window.ApexProfile.list().length }));
  console.log('STATE ' + JSON.stringify(st));
  await p.evaluate(() => document.getElementById('play-button').click());
  await new Promise((r) => setTimeout(r, 2500));
  const focusOpen = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; });
  if (focusOpen) await p.evaluate(() => document.getElementById('focus-skip').click());
  await new Promise((r) => setTimeout(r, 9000));
  const after = await p.evaluate(() => ({ n: window.ApexProfile.list().length, ids: window.ApexProfile.list().map((x) => x.id), status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent }));
  console.log('AFTER ' + JSON.stringify(after));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
