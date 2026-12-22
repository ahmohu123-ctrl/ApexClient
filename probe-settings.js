const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { const old = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10); if (old > 0) process.kill(old, 'SIGKILL'); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9250', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore','pipe','pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/probe-settings.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9250', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  await page.bringToFront(); await sleep(4500);
  await page.click('[data-route="settings"]'); await sleep(1500);
  const info = await page.evaluate(() => {
    const views = Array.from(document.querySelectorAll('[class*="view"]')).slice(0, 20).map((v) => ({ cls: String(v.className).slice(0, 60), id: v.id, hidden: v.hidden, kids: v.children.length, buttons: v.querySelectorAll('button').length }));
    return { route: document.body.dataset.route || '', views: views, allButtons: document.querySelectorAll('button').length, allSelects: document.querySelectorAll('select').length };
  });
  console.log(JSON.stringify(info, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
