const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://ahmohu123-ctrl.github.io/apexmenu/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r => setTimeout(r, 2500));
  const rows = await p.evaluate(() => Array.from(document.querySelectorAll('table tr')).map(tr => tr.innerText.replace(/\s+/g,' ').trim()).filter(t => /26\.4\.1|26\.3|1\.21\.1/.test(t)).slice(0,12));
  console.log(JSON.stringify(rows, null, 1));
  const el = await p.$('table');
  if (el) { await el.scrollIntoView(); await new Promise(r => setTimeout(r, 700)); }
  await p.screenshot({ path: '/downloads/live-matrix.png' });
  console.log('pageerrors', errs.slice(0,3));
  await b.close();
})();
