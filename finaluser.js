// A brand-new user, from nothing: no config, no profile, no account, no version,
// no mod. Everything the launcher needs to do for a first-timer, done in the real
// app with the real engine, in English, with a picture of each step.
const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CFG = path.join(os.homedir(), '.config/Apex Client');
const BACKUP = '/tmp/cfg-before-finaluser';
const steps = [];
function note(name, data) {
  const rec = Object.assign({ step: name, at: new Date().toISOString().slice(11, 19) }, data || {});
  steps.push(rec);
  console.log('STEP ' + name + ' ' + JSON.stringify(data || {}).slice(0, 900));
}

(async () => {
  try { execSync('pkill -x electron || true'); } catch (e) {}
  await sleep(1000);
  // a genuinely empty machine: the whole config goes away, not just the lock
  try { execSync('rm -rf ' + BACKUP); } catch (e) {}
  if (fs.existsSync(CFG)) { try { fs.renameSync(CFG, BACKUP); note('config-moved-aside', { from: CFG, to: BACKUP }); } catch (e) { note('config-move-failed', { err: String(e.message) }); } }
  note('fresh-start', { configExists: fs.existsSync(CFG) });
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9261', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/finaluser.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 120; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9261', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
  await page.bringToFront(); await sleep(5000);
  note('url', { url: page.url() });

  const arabicOnScreen = () => page.evaluate(() => {
    const vis = (el) => { if (!el || !el.offsetParent) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none'; };
    const out = [];
    Array.prototype.forEach.call(document.querySelectorAll('body *'), (el) => {
      if (el.children.length) return;
      const t = (el.textContent || '').trim();
      if (!t || !/[\u0600-\u06FF]/.test(t)) return;
      if (!vis(el)) return;
      if (el.closest('#lang-toggle') || el.tagName === 'OPTION') return;
      out.push((el.id ? '#' + el.id : '.' + String(el.className).split(' ')[0]) + ' = ' + t.slice(0, 40));
    });
    return out;
  });

  // 1. first run, exactly as it opens
  note('first-run', await page.evaluate(() => ({
    lang: document.documentElement.lang, dir: document.documentElement.dir,
    route: document.body.getAttribute('data-route'),
    profile: (document.querySelector('.profile-name, #profile-chip') || {}).textContent || '',
    account: (document.getElementById('account-name') || {}).textContent || '',
    play: (document.getElementById('play-label') || {}).textContent || '',
    version: (document.getElementById('apex-ver-label') || {}).textContent || '',
    bg: getComputedStyle(document.getElementById('hero') || document.body).backgroundImage.slice(0, 120),
    sound: !!(window.ApexSound && window.ApexSound.stats)
  })));
  note('first-run-arabic', { arabic: await arabicOnScreen() });
  await page.screenshot({ path: '/downloads/final-01-first-run.png' });

  // 2. every route, in English, collecting what is on screen and what is left in Arabic
  const routes = ['home', 'versions', 'download-mods', 'installed-mods', 'servers', 'profiles', 'settings', 'downloads'];
  const routeReport = {};
  for (const r of routes) {
    const clicked = await page.evaluate((route) => {
      const btn = document.querySelector('[data-route="' + route + '"]');
      if (!btn) return 'no-nav';
      btn.click();
      return 'ok';
    }, r).catch((e) => 'err ' + e.message);
    await sleep(1800);
    routeReport[r] = {
      clicked,
      shown: await page.evaluate(() => document.body.getAttribute('data-route')),
      arabic: await arabicOnScreen(),
    };
    await page.screenshot({ path: '/downloads/final-route-' + r + '.png' });
  }
  note('routes', routeReport);

  // 3. the profile a new user has to make before anything else
  await page.click('[data-route="profiles"]'); await sleep(1200);
  await page.click('#new-profile'); await sleep(1000);
  const profileOptions = await page.evaluate(() => {
    const v = document.getElementById('profile-version');
    return v ? Array.prototype.map.call(v.options, (o) => o.value).slice(0, 6) : [];
  });
  note('profile-dialog', { open: await page.evaluate(() => !document.getElementById('profile-dialog').hidden), versions: profileOptions });
  await page.type('#profile-name', 'Survival', { delay: 20 });
  const MCVER = process.env.MCVER || 'auto';
  await page.evaluate((want0) => {
    const v = document.getElementById('profile-version');
    const want = want0 === 'auto' ? v.options[0] : (Array.prototype.find.call(v.options, (o) => o.value === want0) || v.options[0]);
    v.value = want.value; v.dispatchEvent(new Event('change', { bubbles: true }));
    const l = document.getElementById('profile-loader');
    if (l) { l.value = 'fabric'; l.dispatchEvent(new Event('change', { bubbles: true })); }
  }, MCVER);
  await sleep(400);
  await page.screenshot({ path: '/downloads/final-02-profile-dialog.png' });
  await page.click('#profile-save'); await sleep(2500);
  note('profile-created', await page.evaluate(() => ({
    dialogOpen: !document.getElementById('profile-dialog').hidden,
    error: (document.getElementById('profile-error') || {}).textContent || '',
    toast: (document.querySelector('.toast, #toast') || {}).textContent || ''
  })));
  await page.screenshot({ path: '/downloads/final-03-profile-created.png' });

  // 4. the account a new user signs in with
  await page.click('#account-chip'); await sleep(1200);
  await page.type('#offline-name', 'Ahmed', { delay: 25 });
  await page.click('#offline-signin'); await sleep(2000);
  note('account', await page.evaluate(() => ({
    dialogOpen: !document.getElementById('account-dialog').hidden,
    name: (document.getElementById('account-name') || {}).textContent || '',
    error: (document.getElementById('offline-error') || {}).textContent || ''
  })));
  await page.screenshot({ path: '/downloads/final-04-account.png' });

  // 5. the version
  await page.click('[data-route="versions"]'); await sleep(2500);
  const versionRows = await page.evaluate(() => document.querySelectorAll('#version-list [data-version]').length);
  note('versions', { rows: versionRows });
  const picked = await page.evaluate((want) => {
    const row = document.querySelector('#version-list [data-version="' + want + '"]')
      || Array.prototype.find.call(document.querySelectorAll('#version-list [data-version]'), (r) => /^\d+(\.\d+)+$/.test(r.getAttribute('data-version')));
    if (!row) return null;
    const btn = row.querySelector('[data-action="install-version"]');
    if (!btn) return { id: row.getAttribute('data-version'), btn: 'none' };
    btn.click();
    return { id: row.getAttribute('data-version'), btn: 'clicked' };
  }, MCVER === 'auto' ? (profileOptions[0] || '') : MCVER);
  note('install-pressed', picked);
  let installed = null;
  for (let i = 0; i < 60; i += 1) {
    await sleep(5000);
    installed = await page.evaluate((want) => {
      const row = document.querySelector('#version-list [data-version="' + want + '"]');
      const btn = row && row.querySelector('[data-action="install-version"]');
      return { label: btn ? btn.textContent.trim() : '', busy: btn ? btn.getAttribute('data-busy') : null };
    }, picked && picked.id);
    if (i % 3 === 0) console.log('install wait ' + i + ' ' + JSON.stringify(installed));
    if (installed && !installed.busy && /installed/i.test(installed.label)) break;
    if (installed && !installed.busy && /install(?!ed)/i.test(installed.label) && i > 4) break;
  }
  note('install-result', installed);
  await page.screenshot({ path: '/downloads/final-05-installed.png' });

  // 6. the mod: the bundled Apex Menu, installed into that profile
  await page.click('[data-route="installed-mods"]'); await sleep(2000);
  note('installed-mods-before', await page.evaluate(() => ({
    count: document.querySelectorAll('#installed-grid .mc').length,
    titles: Array.prototype.map.call(document.querySelectorAll('#installed-grid .mc-title'), (e) => e.textContent.trim()).slice(0, 8),
    installApex: !!document.getElementById('install-apex-menu')
  })));
  if (await page.$('#install-apex-menu')) { await page.click('#install-apex-menu'); await sleep(4000); }
  note('installed-mods-after', await page.evaluate(() => ({
    count: document.querySelectorAll('#installed-grid .mc').length,
    titles: Array.prototype.map.call(document.querySelectorAll('#installed-grid .mc-title'), (e) => e.textContent.trim()).slice(0, 8),
    toast: (document.querySelector('.toast, #toast') || {}).textContent || ''
  })));
  await page.screenshot({ path: '/downloads/final-06-mod.png' });

  // 7. play
  await page.click('[data-route="home"]'); await sleep(1500);
  const played = await page.evaluate(() => {
    const b = document.getElementById('play-button');
    if (!b) return 'no-button';
    b.click();
    return 'clicked';
  });
  note('play', { played });
  await sleep(20000);
  await page.screenshot({ path: '/downloads/final-07-playing.png' });
  await sleep(30000);
  note('play-state', await page.evaluate(() => ({
    label: (document.getElementById('play-label') || {}).textContent || '',
    status: (document.getElementById('status-text') || {}).textContent || '',
    toast: (document.querySelector('.toast, #toast') || {}).textContent || ''
  })));
  try { execSync('DISPLAY=:99 scrot -o /downloads/final-08-screen.png'); } catch (e) { console.log('scrot ' + e.message); }

  // 8. the log the launcher wrote, and the game record
  try {
    const glog = path.join(CFG, 'ApexClient/game/profiles');
    note('profiles-on-disk', { dirs: fs.existsSync(glog) ? fs.readdirSync(glog) : [] });
  } catch (e) {}
  note('page-errors', { errors });
  fs.writeFileSync('/tmp/finaluser-steps.json', JSON.stringify(steps, null, 1));
  try { browser.disconnect(); } catch (e) {}
  try { proc.kill('SIGKILL'); } catch (e) {}
  try { xvfb.kill(); } catch (e) {}
  console.log('DONE');
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); try { fs.writeFileSync('/tmp/finaluser-steps.json', JSON.stringify(steps, null, 1)); } catch (e2) {} process.exit(1); });
