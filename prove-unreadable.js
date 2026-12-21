const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 3000));
  const toast = await p.evaluate(() => { const t = document.querySelector('.toast, #toast'); return t ? t.textContent : (window.ApexStatusText || ''); });
  console.log('TOAST ' + JSON.stringify(toast));
  const before = await p.evaluate(() => ({ n: window.ApexProfile.list().length }));
  console.log('BEFORE ' + JSON.stringify(before));
  await p.evaluate(() => document.getElementById('play-button').click());
  let open = false;
  for (let i = 0; i < 20; i += 1) { open = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; }); if (open) break; await new Promise((r) => setTimeout(r, 500)); }
  await new Promise((r) => setTimeout(r, 8000));
  await p.evaluate(() => document.getElementById('focus-skip').click());
  await new Promise((r) => setTimeout(r, 10000));
  const after = await p.evaluate(() => ({ n: window.ApexProfile.list().length, ids: window.ApexProfile.list().map((x) => x.id), status: (document.getElementById('status-text') || {}).textContent }));
  console.log('AFTER ' + JSON.stringify(after));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
