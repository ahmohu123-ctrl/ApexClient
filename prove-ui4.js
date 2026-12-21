const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1200));
  const before = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, sel: document.getElementById('version-select').value, chip: (document.getElementById('profile-chip') || {}).textContent }));
  console.log('BEFORE ' + JSON.stringify(before));
  await p.evaluate(() => document.getElementById('play-button').click());
  let open = false;
  for (let i = 0; i < 24; i += 1) {
    open = await p.evaluate(() => { const l = document.getElementById('focus-layer'); return !!l && !l.hidden; });
    if (open) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log('FOCUS_OPEN ' + open);
  await new Promise((r) => setTimeout(r, 9000));
  const launchBtn = await p.evaluate(() => { const b2 = document.getElementById('focus-launch'); return { disabled: b2.disabled, text: b2.textContent, skip: !!document.getElementById('focus-skip') }; });
  console.log('FOCUS ' + JSON.stringify(launchBtn));
  await p.screenshot({ path: '/downloads/v174-focus.png' });
  await p.evaluate(() => document.getElementById('focus-skip').click());
  await new Promise((r) => setTimeout(r, 6000));
  const after = await p.evaluate(() => ({ active: window.ApexProfile.active(), n: window.ApexProfile.list().length, chip: (document.getElementById('profile-chip') || {}).textContent, status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent, focusHidden: document.getElementById('focus-layer').hidden }));
  console.log('AFTER ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/v174-play-fresh.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
