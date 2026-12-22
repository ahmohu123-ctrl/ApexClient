const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9226', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9226', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const out = {};
  for (const lang of ['en', 'ar']) {
    await p.evaluate((l) => window.ApexUI.setLanguage(l), lang);
    await sleep(500);
    await p.evaluate(() => document.getElementById('nav-profiles').click());
    await sleep(900);
    // a real backup of the real active profile, through the button
    const took = await p.evaluate(() => {
      const btn = document.getElementById('backup-now');
      if (!btn) return 'no button';
      btn.click();
      return 'clicked';
    });
    await sleep(2500);
    out[lang] = await p.evaluate(() => ({
      heading: Array.from(document.querySelectorAll('.pf-h')).map((h) => h.textContent),
      rows: Array.from(document.querySelectorAll('#backup-list .pf-row')).map((r) => r.textContent.trim().slice(0, 90)),
      status: (document.getElementById('backup-status') || {}).textContent || null
    }));
    out[lang].took = took;
    // the mod check, on the same profile
    const chk = await p.evaluate(() => {
      const btn = document.getElementById('conflict-check');
      if (!btn) return 'no button';
      btn.click();
      return 'clicked';
    });
    await sleep(3500);
    out[lang].check = await p.evaluate(() => ({
      rows: Array.from(document.querySelectorAll('#conflict-list .pf-row')).map((r) => r.textContent.trim().slice(0, 140)),
      status: (document.getElementById('conflict-status') || {}).textContent || null
    }));
    out[lang].checkTook = chk;
    await p.screenshot({ path: '/downloads/backups-' + lang + '.png' });
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
