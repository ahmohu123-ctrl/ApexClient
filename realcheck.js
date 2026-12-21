const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.bringToFront(); await sleep(1000);
  await p.evaluate(() => window.ApexUI.setLanguage('ar')); await sleep(800);
  console.log('lang', await p.evaluate(() => document.documentElement.lang));
  console.log('errorText sample:', await p.evaluate(() => [
    window.ApexErrorText('Could not download 3 required files, so the game was not started.'),
    window.ApexErrorText('Java 25 download failed (boom) - press PLAY to retry'),
    window.ApexErrorText('A game is already running (pid 4242)'),
    window.ApexErrorText('something nobody mapped')
  ]));
  await p.evaluate(() => { const el = document.querySelector('[data-java-auto]'); if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await sleep(1500);
  console.log('toast:', await p.evaluate(() => { const t = document.getElementById('toast'); return t ? [t.textContent, t.hidden] : null; }));
  await p.screenshot({ path: '/downloads/real-ar-v1718.png' });
  console.log('pageerrors:', errs.slice(0,3));
  await b.disconnect();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
