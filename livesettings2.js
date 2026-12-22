// Settings, control by control, against the real engine. The visible view is the
// one without the hidden attribute (the app hides views, it does not add is-active).
const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP = /sign out|log out|disconnect|delete|remove|reset|uninstall|play|launch|browse|open folder/i;
(async () => {
  // a previous run may still hold the app's single-instance lock, which makes a new
  // instance exit before DevTools is up
  try { execSync('pkill -x electron || true'); } catch (e) {}
  try { fs.rmSync(require('os').homedir() + '/.config/Apex Client/SingletonLock', { force: true }); } catch (e) {}
  await sleep(1200);
  try { const old = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10); if (old > 0) process.kill(old, 'SIGKILL'); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9251', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore','pipe','pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/livesettings2.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9251', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  let page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  const errors = [];
  const watch = (p) => { p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 140))); };
  watch(page);
  await page.bringToFront(); await sleep(4500);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(4000);
  await page.click('[data-route="settings"]'); await sleep(1800);
  const tabs = await page.evaluate(() => {
    const v = document.getElementById('view-settings');
    if (!v) return [];
    return Array.from(v.querySelectorAll('button')).map((b, i) => ({ i, label: (b.innerText || '').trim().slice(0, 30), cls: String(b.className).slice(0, 30) })).filter((x) => x.label && x.label.length < 26);
  });
  fs.appendFileSync('/tmp/set2.jsonl', JSON.stringify({ tabsFound: tabs.length }) + '\n');
  let clicked = 0, skipped = 0;
  const reattach = async () => {
    const ps = await browser.pages().catch(() => []);
    const p2 = ps.find((x) => /index\.html/.test(x.url()) && !/aclient/.test(x.url())) || ps[0];
    if (p2 && p2 !== page) { page = p2; try { await page.bringToFront(); page.setDefaultTimeout(3000); } catch (e) {} watch(page); }
    return page;
  };
  for (const t of tabs.slice(0, 40)) {
    if (SKIP.test(t.label)) { skipped++; continue; }
    const before = errors.length;
    try {
      await page.evaluate((idx) => { const v = document.getElementById('view-settings'); const bs = Array.from(v.querySelectorAll('button')); if (bs[idx]) bs[idx].click(); }, t.i);
      clicked++; await sleep(400);
      if (errors.length > before) fs.appendFileSync('/tmp/set2.jsonl', JSON.stringify({ control: t.label, errors: errors.slice(before, before + 2) }) + '\n');
    } catch (e) {
      fs.appendFileSync('/tmp/set2.jsonl', JSON.stringify({ control: t.label, threw: String(e.message).slice(0, 100) }) + '\n');
      await reattach(); await sleep(600);
      try { await page.click('[data-route="settings"]'); await sleep(1200); } catch (e2) {}
    }
  }
  try { await reattach(); await page.screenshot({ path: '/downloads/set2-final.png' }); } catch (e) { fs.appendFileSync('/tmp/set2.jsonl', JSON.stringify({ shot: 'failed' }) + '\n'); }
  fs.appendFileSync('/tmp/set2.jsonl', JSON.stringify({ done: true, clicked: clicked, skipped: skipped, errorCount: errors.length, errors: errors.slice(0, 8) }) + '\n');
  console.log('DONE clicked=' + clicked + ' skipped=' + skipped + ' errors=' + errors.length);
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
