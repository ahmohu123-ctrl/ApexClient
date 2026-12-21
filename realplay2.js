const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(800);
  await p.evaluate(() => window.ApexUI.setLanguage('ar')); await sleep(600);
  const box = await p.evaluate(() => { const b = document.getElementById('play-button'); const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height, disabled: b.disabled }; });
  console.log('button box', JSON.stringify(box));
  await p.mouse.click(box.x, box.y);
  let last = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    const st = await p.evaluate(() => {
      const s = document.getElementById('status-text'), t = document.getElementById('toast'), pill = document.getElementById('status-pill');
      const lab = document.getElementById('play-label');
      return { s: s ? s.textContent : null, pill: pill ? pill.hidden : null, toast: t ? t.textContent : null, th: t ? t.hidden : null, btn: lab ? lab.textContent : null };
    });
    const k = JSON.stringify(st);
    if (k !== last) { console.log((i*0.5)+'s', k); last = k; }
    if (st.s) await p.screenshot({ path: '/downloads/real-ar-status.png' });
    if (st.toast && !st.th) await p.screenshot({ path: '/downloads/real-ar-toast.png' });
  }
  await b.disconnect();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
