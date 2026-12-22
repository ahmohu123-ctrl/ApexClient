const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9225', '--no-sandbox', '--user-data-dir=/tmp/apex-pack-ud'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9225', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluate(() => window.ApexUI.setLanguage('en'));
  await p.evaluate(() => document.getElementById('nav-profiles').click());
  await sleep(800);

  // give the active profile a mod list and a distinctive setup, then take its code
  const made = await p.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('apex.profiles.v1') || '[]');
    return { stored: raw.length };
  });
  const code = await p.evaluate(() => {
    const p0 = window.__apexTestProfile;
    return null;
  });
  // drive it through the UI: change memory + a toggle, read the code
  await p.evaluate(() => { const s = document.getElementById('ram-slider'); s.value = '5120'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  await p.evaluate(() => { const b = document.querySelector('#optimizer-toggles input[data-opt="precompile"]'); b.checked = false; b.dispatchEvent(new Event('input', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(300);
  const before = await p.evaluate(() => ({
    code: document.getElementById('pack-code').value,
    ram: document.getElementById('ram-value').textContent,
    toggles: Array.from(document.querySelectorAll('#optimizer-toggles input')).map(i => i.getAttribute('data-opt') + '=' + i.checked)
  }));

  // wipe the store so the import has nothing local to match against
  await p.evaluate(() => { localStorage.removeItem('apex.profiles.v1'); localStorage.removeItem('apex.profile.active'); });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(2000);
  await p.evaluate(() => window.ApexUI.setLanguage('en'));
  await p.evaluate(() => document.getElementById('nav-profiles').click());
  await sleep(700);
  const rowsBefore = await p.evaluate(() => document.querySelectorAll('#profile-list .pf-row').length);
  await p.evaluate((c) => { const i = document.getElementById('pack-import'); i.value = c; document.getElementById('pack-import-btn').click(); }, before.code);
  await sleep(600);
  const after = await p.evaluate(() => ({
    rows: document.querySelectorAll('#profile-list .pf-row').length,
    active: document.querySelector('#profile-list .pf-row.is-active .pf-row-name') ? document.querySelector('#profile-list .pf-row.is-active .pf-row-name').textContent.trim() : null,
    ram: document.getElementById('ram-value').textContent,
    toggles: Array.from(document.querySelectorAll('#optimizer-toggles input')).map(i => i.getAttribute('data-opt') + '=' + i.checked),
    status: document.getElementById('pack-status').textContent,
    select: document.getElementById('profile-select').value
  }));
  await p.screenshot({ path: '/downloads/pack-import.png' });
  console.log(JSON.stringify({ codeLength: before.code.length, before, rowsBefore, after }, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
