const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 800));
  const info = await p.evaluate(() => {
    const e = document.getElementById('play-button');
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    window.__clicks = 0; window.__plays = 0;
    document.addEventListener('click', () => { window.__clicks += 1; }, true);
    e.addEventListener('click', () => { window.__plays += 1; }, true);
    return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, disabled: e.disabled, pe: cs.pointerEvents, vis: cs.visibility, op: cs.opacity, at: at ? (at.tagName + '#' + at.id + '.' + at.className) : null, view: (document.querySelector('.view:not([hidden])') || {}).id };
  });
  console.log('INFO ' + JSON.stringify(info));
  await p.mouse.click(Math.round(info.rect.x + info.rect.w / 2), Math.round(info.rect.y + info.rect.h / 2));
  await new Promise((r) => setTimeout(r, 1500));
  const res = await p.evaluate(() => ({ clicks: window.__clicks, plays: window.__plays, chip: (document.getElementById('profile-chip') || {}).textContent, status: (document.getElementById('status-text') || {}).textContent }));
  console.log('RES ' + JSON.stringify(res));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });
