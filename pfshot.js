const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9224', '--no-sandbox', '--user-data-dir=/tmp/apex-pf-ud2'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9224', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS', log.slice(-300)); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.evaluate(() => window.ApexUI.setLanguage('en'));
  await sleep(400);
  await p.evaluate(() => document.getElementById('nav-profiles').click());
  await sleep(900);
  await p.screenshot({ path: '/downloads/pf-en.png' });
  const state = await p.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('#profile-list .pf-row-name')).map(n => n.textContent.trim()),
    code: document.getElementById('pack-code').value,
    ram: document.getElementById('ram-value').textContent,
    verdict: document.getElementById('ram-verdict').textContent,
    toggles: Array.from(document.querySelectorAll('#optimizer-toggles input')).map(i => i.getAttribute('data-opt') + '=' + i.checked),
    select: document.getElementById('profile-select').value
  }));
  // move the slider and pick another profile, then read the state back
  await p.evaluate(() => { const s = document.getElementById('ram-slider'); s.value = '12288'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400);
  const afterSlider = await p.evaluate(() => ({ ram: document.getElementById('ram-value').textContent, verdict: document.getElementById('ram-verdict').textContent, code: document.getElementById('pack-code').value }));
  await p.evaluate(() => { const rows = document.querySelectorAll('#profile-list .pf-row'); if (rows[1]) rows[1].click(); });
  await sleep(500);
  const afterPick = await p.evaluate(() => ({ ram: document.getElementById('ram-value').textContent, code: document.getElementById('pack-code').value, active: document.querySelector('#profile-list .pf-row.is-active .pf-row-name').textContent.trim() }));
  await p.screenshot({ path: '/downloads/pf-en-picked.png' });
  await p.evaluate(() => window.ApexUI.setLanguage('ar'));
  await sleep(800);
  await p.screenshot({ path: '/downloads/pf-ar.png' });
  console.log(JSON.stringify({ state, afterSlider, afterPick, errs: errs.slice(0, 4) }, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
