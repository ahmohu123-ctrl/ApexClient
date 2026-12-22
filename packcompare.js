const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9229', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9229', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  // classic theme, so the picture itself is what we are judging
  await p.evaluate(() => { const c = document.querySelector('[data-theme-pick="classic"]'); if (c) c.click(); });
  await sleep(500);
  // 1. Default: his picture, nothing over it
  await p.evaluate(() => { const c = document.querySelector('[data-pack-pick="default"]'); if (c) c.click(); });
  await sleep(600);
  await p.evaluate(() => document.getElementById('nav-home').click());
  await sleep(900);
  await p.screenshot({ path: '/downloads/pack-default.png' });
  const def = await p.evaluate(() => ({ pack: document.getElementById('hero').getAttribute('data-pack') }));
  // 2. the same picture with the ember tint at half strength
  await p.evaluate(() => document.getElementById('nav-settings').click());
  await sleep(400);
  await p.evaluate(() => { const t = document.querySelector('[data-settings="appearance"]'); if (t) t.click(); });
  await sleep(400);
  await p.evaluate(() => { const c = document.querySelector('[data-pack-pick="ember"]'); if (c) c.click(); });
  await sleep(400);
  await p.evaluate(() => { document.getElementById('hero').style.setProperty('--pack-opacity', '0.5'); });
  await sleep(400);
  await p.evaluate(() => document.getElementById('nav-home').click());
  await sleep(900);
  await p.screenshot({ path: '/downloads/pack-ember-half.png' });
  const half = await p.evaluate(() => ({ pack: document.getElementById('hero').getAttribute('data-pack'), opacity: getComputedStyle(document.getElementById('hero'), '::before').opacity }));
  console.log(JSON.stringify({ def, half }, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
