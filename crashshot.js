const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9227', '--no-sandbox', '--user-data-dir=/tmp/apex-crash-ud'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9227', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluate(() => window.ApexUI.setLanguage('en'));
  await sleep(400);

  const certain = { ok: true, crashFile: '/home/ahmed/.minecraft/crash-reports/crash-2026-12-22_03.10.02-client.txt',
    analysis: { certain: true, kind: 'mod-refused', title: 'A mod could not be loaded', detail: 'broken.jar',
      evidence: ['Mod file /mods/broken.jar failed to load', 'Mixin apply failed: broken.mixins.json'],
      action: { id: 'disable-mod', label: 'Disable broken.jar', does: 'Moves it out of this profile into a disabled folder. You can put it back with the same button.' } } };
  await p.evaluate((r) => window.ApexCrash.show(r), certain);
  await sleep(600);
  await p.screenshot({ path: '/downloads/crash-en.png' });
  const s1 = await p.evaluate(() => ({ title: document.getElementById('crash-title').textContent, btn: document.getElementById('crash-fix').textContent, hidden: document.getElementById('crash-fix').hidden }));

  const unsure = { ok: true, crashFile: null,
    analysis: { certain: false, kind: 'unknown', title: 'The reason is not certain from this report', detail: '',
      evidence: ['Description: Rendering overlay', 'java.lang.NullPointerException: Cannot invoke ...'], action: null } };
  await p.evaluate((r) => window.ApexCrash.show(r), unsure);
  await sleep(500);
  await p.screenshot({ path: '/downloads/crash-unsure-en.png' });
  const s2 = await p.evaluate(() => ({ title: document.getElementById('crash-title').textContent, hidden: document.getElementById('crash-fix').hidden }));

  await p.evaluate(() => window.ApexUI.setLanguage('ar'));
  await sleep(700);
  await p.evaluate((r) => window.ApexCrash.show(r), certain);
  await sleep(500);
  await p.screenshot({ path: '/downloads/crash-ar.png' });
  console.log(JSON.stringify({ s1, s2, errs: errs.slice(0, 3) }, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
