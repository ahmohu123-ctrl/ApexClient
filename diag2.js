const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  p.on('console', (m) => console.log('CONSOLE ' + m.text()));
  await new Promise((r) => setTimeout(r, 1500));
  const out = await p.evaluate(() => {
    const btn = document.getElementById('play-button');
    const log = [];
    document.addEventListener('click', (e) => log.push('doc-capture:' + (e.target.id || e.target.className)), true);
    document.addEventListener('click', (e) => log.push('doc-bubble:' + (e.target.id || e.target.className)), false);
    btn.addEventListener('click', () => log.push('btn-capture'), true);
    const cls = btn.className, dis = btn.disabled;
    btn.click();
    return { log, cls, dis, status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent, hasDesktop: !!window.apexDesktop, hasFocusUI: !!window.ApexFocus };
  });
  console.log('OUT ' + JSON.stringify(out));
  await new Promise((r) => setTimeout(r, 2500));
  const out2 = await p.evaluate(() => ({ status: (document.getElementById('status-text') || {}).textContent, label: (document.getElementById('play-label') || {}).textContent, active: window.ApexProfile.active(), n: window.ApexProfile.list().length }));
  console.log('OUT2 ' + JSON.stringify(out2));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
