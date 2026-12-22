// Click through the real launcher with the real engine, one control at a time.
// Anything that launches the game, deletes, uninstalls or resets is skipped on
// purpose: this pass is looking for broken controls and page errors, not for
// changes to the profile. Every click is reported with what happened.
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP = /play|launch|uninstall|delete|remove|reset|sign out|log out|disconnect|install version|download java/i;
(async () => {
  try { const old = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10); if (old > 0) process.kill(old, 'SIGKILL'); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9248', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/liveinteract.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 60; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9248', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(400); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  await page.bringToFront();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
  await sleep(4000);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(4000);
  const routes = await page.$$eval('.nav-item', (els) => els.map((e) => e.getAttribute('data-route')));
  const report = [];
  for (const r of routes) {
    await page.click('[data-route="' + r + '"]'); await sleep(1200);
    const controls = await page.evaluate(() => {
      const view = document.querySelector('.view.is-active') || document.querySelector('.view:not([hidden])');
      if (!view) return [];
      const els = Array.from(view.querySelectorAll('button, [role="button"], .tab, .v3-tab'));
      return els.map((e, i) => ({ i, label: (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40), cls: e.className.toString().slice(0, 40) }));
    });
    let clicked = 0, skipped = 0;
    for (const c of controls) {
      if (!c.label || SKIP.test(c.label)) { skipped++; continue; }
      const before = errors.length;
      try {
        await page.evaluate((idx) => {
          const view = document.querySelector('.view.is-active') || document.querySelector('.view:not([hidden])');
          const els = Array.from(view.querySelectorAll('button, [role="button"], .tab, .v3-tab'));
          if (els[idx]) els[idx].click();
        }, c.i);
        clicked++;
        await sleep(500);
        if (errors.length > before) report.push({ route: r, control: c.label, errors: errors.slice(before, before + 2) });
        // dismiss any dialog the click opened
        await page.keyboard.press('Escape'); await sleep(200);
      } catch (e) { report.push({ route: r, control: c.label, threw: String(e.message).slice(0, 120) }); }
    }
    await page.screenshot({ path: '/downloads/ix-' + r + '.png' });
    const line = { route: r, controls: controls.length, clicked: clicked, skipped: skipped, errors: report.filter((x) => x.route === r) };
    report.push(line);
    fs.appendFileSync('/tmp/ix-progress.jsonl', JSON.stringify(line) + '\n');
    console.log('ROUTE ' + JSON.stringify(line));
  }
  console.log(JSON.stringify({ report: report, errorCount: errors.length, errors: errors.slice(0, 10) }, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
