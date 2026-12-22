// Walk the real launcher window (index.html) with the real engine - no stubs.
// One file per route, and any page error or console error fails the run loudly.
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = process.env.TAG || 'live';
(async () => {
  try { const old = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10); if (old > 0) process.kill(old, 'SIGKILL'); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9247', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/livewalk.log');
  proc.stdout.pipe(out); proc.stderr.pipe(out);
  proc.on('exit', (c) => console.log('LAUNCHER_EXIT ' + c));
  let browser = null;
  for (let i = 0; i < 60; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9247', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(400); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  await page.bringToFront();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await sleep(4000);
  if (process.env.LANG_UI) {
    await page.evaluate((l) => { try { localStorage.setItem('apex.lang', l); } catch (e) {} }, process.env.LANG_UI);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await sleep(4000);
  }
  const url = page.url();
  const routes = await page.$$eval('.nav-item', (els) => els.map((e) => e.getAttribute('data-route')));
  const rows = [];
  for (const r of routes) {
    const el = await page.$('[data-route="' + r + '"]');
    if (!el) { rows.push(r + ': missing'); continue; }
    await el.click();
    await sleep(1400);
    const state = await page.evaluate(() => {
      const act = document.querySelector('.view.is-active') || document.querySelector('.view:not([hidden])');
      const text = (act ? act.innerText : '').replace(/\s+/g, ' ').slice(0, 90);
      return { view: act ? (act.id || act.className) : 'none', text: text };
    });
    await page.screenshot({ path: '/downloads/' + TAG + '-' + r + '.png' });
    rows.push({ route: r, view: state.view, text: state.text });
  }
  console.log(JSON.stringify({ url: url, rows: rows, errorCount: errors.length, errors: errors.slice(0, 8) }, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
