const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { execSync('pkill -x electron || true'); } catch (e) {}
  try { fs.rmSync(require('os').homedir() + '/.config/Apex Client/SingletonLock', { force: true }); } catch (e) {}
  await sleep(1200);
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9255', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore','pipe','pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/soundtest.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9255', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 140)));
  await page.bringToFront(); await sleep(4500);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  await page.goto(page.url().split('?')[0] + '?v=' + Date.now(), { waitUntil: 'domcontentloaded' }); await sleep(4000);

  // do the files come down the wire?
  const files = await page.evaluate(async () => {
    const out = {};
    for (const f of ['assets/sound/hover.wav', 'assets/sound/click.wav']) {
      try { const r = await fetch(f); const b = await r.arrayBuffer(); out[f] = { status: r.status, bytes: b.byteLength }; }
      catch (e) { out[f] = { error: String(e.message).slice(0, 80) }; }
    }
    return out;
  });

  // hover a few nav items, then press one
  const navs = await page.$$eval('.nav-item', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; }));
  for (const n of navs.slice(0, 4)) { await page.mouse.move(n.x, n.y); await sleep(250); }
  await page.mouse.move(navs[2].x, navs[2].y); await sleep(200);
  await page.mouse.down(); await page.mouse.up(); await sleep(600);
  await page.mouse.move(navs[3].x, navs[3].y); await sleep(200);
  await page.mouse.down(); await page.mouse.up(); await sleep(1200);

  const state = await page.evaluate(() => {
    const s = window.ApexSound ? window.ApexSound.stats : null;
    // prove a real file decodes: load one into an element and read its duration
    return new Promise((resolve) => {
      const a = new Audio('assets/sound/click.wav');
      a.addEventListener('loadedmetadata', () => resolve({ stats: s, duration: a.duration, readyState: a.readyState }));
      a.addEventListener('error', () => resolve({ stats: s, audioError: (a.error && a.error.code) || 'unknown' }));
      setTimeout(() => resolve({ stats: s, timeout: true, readyState: a.readyState }), 3000);
    });
  });
  await page.screenshot({ path: '/downloads/sound-frame.png' });
  console.log(JSON.stringify({ files: files, state: state, errorCount: errors.length, errors: errors.slice(0, 5) }, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
