const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let browser = null;
  for (let i = 0; i < 40; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9246', defaultViewport: null, timeout: 2000 }); break; } catch (e) { await sleep(400); } }
  if (!browser) { console.log('NO_BROWSER'); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  await page.bringToFront(); await sleep(800);
  const out = {};
  // versions
  await page.click('[data-route="versions"]'); await sleep(1500);
  out.versionsAll = await page.evaluate(() => Array.from(document.querySelectorAll('#version-list li')).filter(e=>!e.hidden).length);
  await page.click('#view-versions input[type="search"]', { clickCount: 3 });
  await page.type('#view-versions input[type="search"]', '1.20', { delay: 40 }); await sleep(1500);
  out.versionsSearch26 = await page.evaluate(() => Array.from(document.querySelectorAll('#version-list li')).filter(e=>!e.hidden).length);
  await page.screenshot({ path: '/downloads/chk-versions.png' });
  // servers
  await page.click('[data-route="servers"]'); await sleep(1500);
  out.serversAll = await page.evaluate(() => Array.from(document.querySelectorAll('#server-list li')).filter(e=>!e.hidden).length);
  await page.click('#view-servers input[type="search"]', { clickCount: 3 });
  await page.type('#view-servers input[type="search"]', 'zzz', { delay: 40 }); await sleep(1500);
  out.serversSearchArabic = await page.evaluate(() => Array.from(document.querySelectorAll('#server-list li')).filter(e=>!e.hidden).length);
  await page.screenshot({ path: '/downloads/chk-servers.png' });
  console.log(JSON.stringify(out));
  try { browser.disconnect(); } catch (e) {}
})();
