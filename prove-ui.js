const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  await p.bringToFront();
  p.on('console', (m) => console.log('CONSOLE ' + m.type() + ' ' + m.text()));
  p.on('pageerror', (e) => console.log('PAGEERROR ' + (e && e.message)));
  await new Promise((r) => setTimeout(r, 1200));
  const before = await p.evaluate(() => ({
    active: window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null,
    profiles: (window.ApexProfile && window.ApexProfile.list) ? window.ApexProfile.list().length : -1,
    versionSelect: (document.getElementById('version-select') || {}).value,
    chip: (document.getElementById('profile-chip') || {}).textContent,
    play: (document.getElementById('play-button') || {}).textContent
  }));
  const box = await p.evaluate(() => { const e = document.getElementById('play-button'); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), tag: e.tagName, id: e.id }; });
  console.log('BEFORE ' + JSON.stringify(before));
  console.log('PLAYBOX ' + JSON.stringify(box));
  await p.mouse.click(box.x, box.y);
  await new Promise((r) => setTimeout(r, 4000));
  const after = await p.evaluate(() => ({
    active: window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null,
    profiles: (window.ApexProfile && window.ApexProfile.list) ? window.ApexProfile.list() : [],
    chip: (document.getElementById('profile-chip') || {}).textContent,
    play: (document.getElementById('play-button') || {}).textContent,
    status: (document.getElementById('status-text') || {}).textContent,
    bodyHas: (document.body.innerText || '').split('\n').filter((x) => /STARTING|LAUNCH|PREPARING|FABRIC/i.test(x)).slice(0, 6)
  }));
  console.log('AFTER ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/v173-play-fresh.png' });
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
