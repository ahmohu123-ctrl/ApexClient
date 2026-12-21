const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(800);
  await p.evaluate(() => window.ApexUI.setLanguage('ar')); await sleep(600);
  // go to the settings route where the java controls live
  await p.evaluate(() => { try { window.ApexUI.setRoute('versions'); } catch (e) {} });
  await sleep(1200);
  const auto = await p.evaluate(() => {
    const el = document.querySelector('[data-java-auto]');
    if (!el) return 'no button';
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return 'clicked';
  });
  console.log('auto-detect:', auto);
  for (let i = 0; i < 16; i++) {
    await sleep(400);
    const st = await p.evaluate(() => {
      const t = document.getElementById('toast'), s = document.getElementById('status-text');
      return { toast: t ? t.textContent : null, hidden: t ? t.hidden : null, status: s ? s.textContent : null };
    });
    console.log((i*0.4).toFixed(1)+'s', JSON.stringify(st));
    if (st.toast && !st.hidden) { await p.screenshot({ path: '/downloads/real-ar-toast.png' }); break; }
  }
  await b.disconnect();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
