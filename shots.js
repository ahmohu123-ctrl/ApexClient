const puppeteer = require('puppeteer-core');
const routes = [
  ['home', ''],
  ['versions', '?screen=versions'],
  ['mods', '?screen=installed-mods'],
  ['settings', '?screen=settings'],
  ['download-mods', '?screen=download-mods']
];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  for (const [name, q] of routes) {
    const p = await b.newPage();
    await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file:///tmp/apexclient/index.html' + q + (q ? '&' : '?') + 'v=70', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 700));
    await new Promise(r => setTimeout(r, 500));
    const info = await p.evaluate(() => ({
      route: document.body.getAttribute('data-route'),
      updateBarHidden: document.getElementById('update-bar').hidden,
      status: (document.getElementById('status-text')||{}).textContent,
      modRows: document.querySelectorAll('.mod-card, .row, .v3-row').length,
      bodyH: document.body.scrollHeight, bodyW: document.body.scrollWidth
    }));
    await p.screenshot({ path: '/downloads/shots/ui-' + name + '.png' });
    console.log(name, JSON.stringify(info), errs.length ? 'ERR:' + errs[0] : '');
    await p.close();
  }
  await b.close();
})();
