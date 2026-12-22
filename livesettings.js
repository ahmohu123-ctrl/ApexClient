// Settings only: click each control, and if a click reloads the window, re-attach
// instead of dying. Reports which control reloaded the page.
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP = /sign out|log out|disconnect|delete|remove|reset|uninstall|play|launch/i;
(async () => {
  try { const old = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10); if (old > 0) process.kill(old, 'SIGKILL'); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9249', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/livesettings.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 60; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9249', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(400); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const attach = async () => {
    const pages = await browser.pages();
    const p = pages.find((x) => /index\.html/.test(x.url()) && !/aclient/.test(x.url())) || pages[0];
    if (!p) return null;
    try { await p.bringToFront(); p.setDefaultTimeout(3000); } catch (e) {}
    return p;
  };
  let page = await attach();
  const errors = [];
  const watch = (p) => { p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 140))); };
  watch(page);
  await sleep(4000);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(3500);
  await page.click('[data-route="settings"]'); await sleep(1500);
  const tabs = await page.$$eval('.view-settings .tab, .view-settings .v3-tab, .settings-tab', (els) => els.map((e) => (e.innerText || '').trim()));
  const lines = [];
  for (const t of tabs) {
    try {
      await page.evaluate((label) => {
        const els = Array.from(document.querySelectorAll('.view-settings .tab, .view-settings .v3-tab, .settings-tab'));
        const el = els.find((e) => (e.innerText || '').trim() === label);
        if (el) el.click();
      }, t);
      await sleep(700);
      const n = await page.evaluate(() => document.querySelectorAll('.view-settings button, .view-settings select, .view-settings input').length);
      lines.push({ tab: t, controls: n });
      fs.appendFileSync('/tmp/settings-progress.jsonl', JSON.stringify({ tab: t, controls: n }) + '\n');
    } catch (e) { lines.push({ tab: t, threw: String(e.message).slice(0, 100) }); }
  }
  await page.screenshot({ path: '/downloads/ix-settings-tabs.png' });
  console.log(JSON.stringify({ tabs: lines, errorCount: errors.length, errors: errors.slice(0, 8) }, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
