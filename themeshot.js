const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9227', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9227', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.evaluate(() => document.getElementById('nav-settings').click());
  await sleep(600);
  await p.evaluate(() => { const t = document.querySelector('[data-settings="appearance"]'); if (t) t.click(); });
  await sleep(600);
  const out = {};
  for (const theme of ['classic', 'glass-gold', 'glass-neon']) {
    await p.evaluate((t) => { const c = document.querySelector('[data-theme-pick="' + t + '"]'); if (c) c.click(); }, theme);
    await sleep(700);
    out[theme] = await p.evaluate(() => ({
      attr: document.documentElement.getAttribute('data-theme'),
      on: Array.from(document.querySelectorAll('.theme-card.is-on')).map((c) => c.getAttribute('data-theme-pick')),
      saved: null
    }));
    await p.screenshot({ path: '/downloads/theme-' + theme + '-settings.png' });
    // and the home screen in that theme
    await p.evaluate(() => document.getElementById('nav-home').click());
    await sleep(700);
    await p.screenshot({ path: '/downloads/theme-' + theme + '-home.png' });
    await p.evaluate(() => document.getElementById('nav-settings').click());
    await sleep(500);
    await p.evaluate(() => { const t = document.querySelector('[data-settings="appearance"]'); if (t) t.click(); });
    await sleep(400);
  }
  const prefs = await p.evaluate(() => window.apexDesktop.prefs.get());
  out.savedTheme = prefs && prefs.prefs && prefs.prefs.theme;
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
