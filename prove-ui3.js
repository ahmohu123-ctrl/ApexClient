const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  let open = false;
  for (let i = 0; i < 30; i += 1) {
    open = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; });
    if (open) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log('FOCUS_OPEN ' + open);
  const before = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, sel: document.getElementById('version-select').value }));
  console.log('BEFORE ' + JSON.stringify(before));
  if (open) await p.evaluate(() => document.getElementById('focus-skip').click());
  else await p.evaluate(() => document.getElementById('play-button').click());
  await new Promise((r) => setTimeout(r, 5000));
  const after = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, chip: (document.getElementById('profile-chip') || {}).textContent, status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent }));
  console.log('AFTER ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/v174-play-fresh.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
