// Deep pass: the account dialog, the loader dialog and every search box, in the
// real app with the real engine. English on purpose.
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
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9254', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore','pipe','pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/livedeep.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9254', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 140)));
  await page.bringToFront(); await sleep(4500);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  await page.goto(page.url().split('?')[0] + '?v=' + Date.now(), { waitUntil: 'domcontentloaded' }); await sleep(4000);
  const res = {};

  // 1. account dialog
  await page.click('#account-chip'); await sleep(1200);
  res.account = await page.evaluate(() => {
    const d = document.getElementById('account-dialog');
    return { open: d && !d.hidden, title: document.getElementById('account-title').textContent.trim(),
      cancel: document.getElementById('account-cancel').textContent.trim(),
      offline: document.getElementById('offline-signin').textContent.trim(),
      signout: document.getElementById('account-signout').textContent.trim() };
  });
  await page.screenshot({ path: '/downloads/deep-account.png' });
  await page.click('#account-cancel'); await sleep(600);
  res.accountClosed = await page.evaluate(() => document.getElementById('account-dialog').hidden);

  // 2. new profile dialog (the loader dialog's neighbour, same dialog styles)
  await page.click('#new-profile'); await sleep(1000);
  res.profile = await page.evaluate(() => {
    const d = document.getElementById('profile-dialog');
    return { open: d && !d.hidden, title: (document.getElementById('profile-title') || {}).textContent };
  });
  await page.screenshot({ path: '/downloads/deep-profile.png' });
  await page.keyboard.press('Escape'); await sleep(700);

  // 3. loader dialog: shown through its own element, the trigger is a vanilla profile
  await page.evaluate(() => { const d = document.getElementById('loader-dialog'); if (d) d.hidden = false; });
  await sleep(400);
  res.loader = await page.evaluate(() => ({
    title: document.getElementById('loader-title').textContent.trim(),
    note: document.getElementById('loader-note').textContent.trim().slice(0, 70),
    cancel: document.getElementById('loader-cancel').textContent.trim(),
    confirm: document.getElementById('loader-confirm').textContent.trim()
  }));
  await page.screenshot({ path: '/downloads/deep-loader.png' });
  await page.evaluate(() => { const d = document.getElementById('loader-dialog'); if (d) d.hidden = true; });

  // 4. search boxes
  const searches = [['versions', '#view-versions input[type="search"]', '1.21', '#view-versions'],
                    ['mods', '#mods-search', 'sodium', '#view-download-mods'],
                    ['installed', '#installed-search', 'ferrite', '#view-installed-mods'],
                    ['servers', '#view-servers input[type="search"]', 'test', '#view-servers'],
                    ['downloads', '#downloads-search', '1.21', '#view-downloads']];
  const routes = { versions: 'versions', mods: 'download-mods', installed: 'installed-mods', servers: 'servers', downloads: 'downloads' };
  res.searches = {};
  for (const [name, sel, term, viewSel] of searches) {
    await page.click('[data-route="' + routes[name] + '"]'); await sleep(1200);
    try {
      await page.click(sel, { clickCount: 3 });
      await page.type(sel, term, { delay: 30 });
      await sleep(1600);
      const n = await page.evaluate((v) => document.querySelectorAll(v + ' .dc, ' + v + ' .mc, ' + v + ' .vrow, ' + v + ' tr, ' + v + ' .server-row, ' + v + ' .dl-row').length, viewSel);
      const empty = await page.evaluate((v) => /nothing|no results|مفيش/i.test((document.querySelector(v) || {}).innerText || ''), viewSel);
      res.searches[name] = { term: term, items: n, saysNothing: empty };
      await page.screenshot({ path: '/downloads/deep-search-' + name + '.png' });
    } catch (e) { res.searches[name] = { threw: String(e.message).slice(0, 90) }; }
  }
  res.errorCount = errors.length;
  res.errors = errors.slice(0, 6);
  console.log(JSON.stringify(res, null, 1));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
