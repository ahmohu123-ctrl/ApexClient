const puppeteer = require('puppeteer-core');
const V = process.argv[2];
const ID = 'opt-' + V;
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1200));
  const res = await p.evaluate((v, id) => window.apexDesktop.launch({
    versionId: v, username: 'OptTest', memoryMb: 2048,
    profile: { id: id, name: 'Optimize ' + v, version: v, loader: 'fabric' }
  }), V, ID);
  console.log('LAUNCH ' + JSON.stringify(res));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
