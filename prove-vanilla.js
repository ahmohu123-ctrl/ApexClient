const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1500));
  const before = await p.evaluate(() => ({ list: window.ApexProfile.list().map((x) => ({ id: x.id, v: x.version, l: x.loader })), active: (window.ApexProfile.active() || {}).id }));
  console.log('BEFORE ' + JSON.stringify(before));
  await p.evaluate(() => document.getElementById('play-button').click());
  let open = false;
  for (let i = 0; i < 24; i += 1) { open = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; }); if (open) break; await new Promise((r) => setTimeout(r, 500)); }
  await new Promise((r) => setTimeout(r, 9000));
  await p.evaluate(() => document.getElementById('focus-skip').click());
  await new Promise((r) => setTimeout(r, 8000));
  const mid = await p.evaluate(() => ({ list: window.ApexProfile.list().map((x) => ({ id: x.id, v: x.version, l: x.loader })), active: (window.ApexProfile.active() || {}).id, status: (document.getElementById('status-text') || {}).textContent }));
  console.log('MID ' + JSON.stringify(mid));
  await new Promise((r) => setTimeout(r, 30000));
  const late = await p.evaluate(() => ({ status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent }));
  console.log('LATE ' + JSON.stringify(late));
  await p.screenshot({ path: '/downloads/v176-vanilla.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
