const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront();
  await sleep(1200);
  console.log('bridge:', await p.evaluate(() => typeof window.apexDesktop));
  await p.evaluate(() => window.ApexUI.setLanguage('ar'));
  await sleep(900);
  console.log('lang:', await p.evaluate(() => document.documentElement.lang + '/' + document.documentElement.dir));
  await p.screenshot({ path: '/downloads/real-ar-home.png' });

  const before = await p.evaluate(() => document.getElementById('status-text').textContent);
  console.log('status before:', before);
  const ver = await p.evaluate(() => { const s = document.getElementById('version-select'); return s ? s.value : '(none)'; });
  console.log('version selected:', ver);

  await p.evaluate(() => { const b = document.getElementById('play-button'); if (b) b.click(); });
  for (const t of [5, 10, 18, 28]) {
    await sleep(t * 1000 - (t === 5 ? 0 : 0));
    const st = await p.evaluate(() => document.getElementById('status-text').textContent);
    const btn = await p.evaluate(() => { const l = document.querySelector('#play-button .btn-label, #play-button'); return l ? l.textContent.trim() : ''; });
    console.log(`t+${t}s status="${st}" button="${btn}"`);
    await p.screenshot({ path: `/downloads/real-ar-${t}s.png` });
  }
  const toast = await p.evaluate(() => { const t = document.getElementById('toast'); return t ? [t.textContent, t.hidden] : null; });
  console.log('toast:', JSON.stringify(toast));
  await b.disconnect();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
