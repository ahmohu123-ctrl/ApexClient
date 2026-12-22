const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9250', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: 'ignore' });
  let b = null;
  for (let i = 0; i < 50; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9250', defaultViewport: null }); break; } catch (e) { await sleep(400); } }
  if (!b) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages();
  const page = pages.find((p) => /aclient\/index\.html/.test(p.url())) || pages[0];
  await page.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1 });
  await page.evaluate(() => { try { localStorage.setItem('apex.lang','ar'); } catch(e){} });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1 });
  await sleep(2200);
  await page.evaluate(() => document.querySelector('.tab[data-page="downloads"]').click());
  await sleep(1200);
  await page.evaluate(() => { const i = document.getElementById('q-d'); if (i) { i.focus(); i.value='sodium'; i.dispatchEvent(new Event('input',{bubbles:true})); } });
  await sleep(3200);
  const n = await page.evaluate(() => document.querySelectorAll('#view .mcard').length);
  console.log('cards after search:', n);
  await page.screenshot({ path: '/downloads/ac12-downloads.png' });
  console.log('shot /downloads/ac12-downloads.png');
  try { await b.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
