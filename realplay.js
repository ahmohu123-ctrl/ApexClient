const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(1000);
  await p.evaluate(() => window.ApexUI.setLanguage('ar')); await sleep(600);
  console.log('play button html:', await p.evaluate(() => { const b=document.getElementById('play-button'); return b ? b.outerHTML.slice(0,200) : 'none'; }));
  await p.evaluate(() => document.getElementById('play-button').click());
  let last = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    const st = await p.evaluate(() => {
      const s = document.getElementById('status-text');
      const t = document.getElementById('toast');
      const pill = document.getElementById('status-pill');
      return { s: s ? s.textContent : null, th: t ? t.textContent : null, hidden: t ? t.hidden : null, pillHidden: pill ? pill.hidden : null };
    });
    const k = JSON.stringify(st);
    if (k !== last) { console.log(i * 0.5 + 's', k); last = k; }
    if (st.s) { await p.screenshot({ path: '/downloads/real-ar-status.png' }); }
    if (st.th && !st.hidden) { await p.screenshot({ path: '/downloads/real-ar-toast.png' }); }
  }
  await b.disconnect();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
