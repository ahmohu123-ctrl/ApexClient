const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  console.log('PAGES ' + JSON.stringify(pages.map((x) => x.url())));
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1000));
  const before = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, sel: document.getElementById('version-select').value, chip: (document.getElementById('profile-chip') || {}).textContent }));
  console.log('BEFORE ' + JSON.stringify(before));
  await p.evaluate(() => document.getElementById('play-button').click());
  await new Promise((r) => setTimeout(r, 3000));
  const after = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, chip: (document.getElementById('profile-chip') || {}).textContent, status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent }));
  console.log('AFTER ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/v173-play-fresh.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
