const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file:///tmp/apexclient/index.html?focus=demo&lang=ar&v=60', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 400));
  await p.click('.focus-row[data-key="spotify.exe"] [data-focus-toggle]');
  await p.click('.focus-row[data-key="msedge.exe"] [data-focus-toggle]');
  await new Promise(r => setTimeout(r, 350));
  const txt = await p.$eval('#focus-before', el => ({ text: el.textContent, dir: el.getAttribute('dir'), cs: getComputedStyle(el).direction }));
  await p.screenshot({ path: '/downloads/shots/focus-ar-final2.png' });
  console.log(JSON.stringify({ txt, errs }));
  await b.close();
})();
