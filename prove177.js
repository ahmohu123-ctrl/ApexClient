const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1200));
  // B: a launch with no profile
  const noProf = await p.evaluate(() => window.apexDesktop.launch({ versionId: '26.4.1', username: 'NoProfile', memoryMb: 1024 }));
  console.log('NOPROFILE ' + JSON.stringify(noProf));
  // A: the restart control
  await p.evaluate(() => document.getElementById('nav-settings').click());
  await new Promise((r) => setTimeout(r, 500));
  await p.evaluate(() => { const t = document.querySelector('.settings-tab[data-settings="updates"]'); if (t) t.click(); });
  await new Promise((r) => setTimeout(r, 400));
  const before = await p.evaluate(() => ({ note: document.getElementById('restart-note').textContent, disabled: document.getElementById('restart-app').disabled }));
  console.log('RESTART-BEFORE ' + JSON.stringify(before));
  await p.evaluate(() => document.getElementById('restart-app').click());
  await new Promise((r) => setTimeout(r, 800));
  const after = await p.evaluate(() => ({ note: document.getElementById('restart-note').textContent, disabled: document.getElementById('restart-app').disabled }));
  console.log('RESTART-AFTER ' + JSON.stringify(after));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
