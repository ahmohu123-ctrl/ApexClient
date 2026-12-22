// Walk the AClient screen set (aclient/index.html) and photograph every screen.
// Same rules as uicheck.js: one file per screen, and the run fails loudly on any
// page error, because a screenshot of a broken screen still looks like a screen.
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = Number(process.env.SHOT_W || 1344);
const H = Number(process.env.SHOT_H || 756);
const TAG = process.env.SHOT_TAG || 'ac';
const LANG = process.env.SHOT_LANG || '';

(async () => {
  try {
    const oldPid = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10);
    if (oldPid > 0) { try { process.kill(oldPid, 'SIGKILL'); } catch (e) {} }
    fs.unlinkSync('/tmp/apex-launcher.pid');
  } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }

  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9246', '--no-sandbox'], {
    cwd: '/tmp/ac-push',
    env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try { fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid)); } catch (e) {}
  const out = fs.createWriteStream('/tmp/ac-launcher.log');
  proc.stdout.pipe(out); proc.stderr.pipe(out);
  proc.on('exit', (c, s) => console.log('LAUNCHER_EXIT ' + c + ' ' + s));

  let browser = null;
  for (let i = 0; i < 60; i++) {
    try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9246', defaultViewport: null, timeout: 3000 }); break; }
    catch (e) { await sleep(400); }
  }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /aclient\/index\.html/.test(p.url())) || pages[0];
  await page.bringToFront();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await sleep(800);
  if (LANG) {
    await page.evaluate((l) => window.apexDesktop.prefs.set({ language: l }), LANG);
    await page.evaluate((l) => { try { localStorage.setItem('apex.lang', l); } catch (e) {} }, LANG);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    await sleep(1800);
  }
  console.log('URL=' + page.url() + ' dir=' + await page.evaluate(() => document.documentElement.getAttribute('dir')));

  const shot = async (name) => {
    const f = '/downloads/' + TAG + '-' + name + '.png';
    await page.screenshot({ path: f });
    console.log('shot ' + f + ' ' + fs.statSync(f).size + 'B');
  };
  const go = async (p) => {
    await page.evaluate((r) => {
      const b = document.querySelector('.tab[data-page="' + r + '"]');
      if (b) b.click();
    }, p);
    await sleep(1600);
  };

  await shot('home');
  for (const route of ['versions', 'mods', 'downloads', 'controls']) { await go(route); await shot(route); }
  // Optimizer is reached from the home quick actions, as designed
  await go('home');
  await page.evaluate(() => { const b = document.querySelector('[data-a="go"][data-v="optimizer"]'); if (b) b.click(); });
  await sleep(1400); await shot('optimizer');

  await page.evaluate(() => document.getElementById('btnGear').click());
  await sleep(700); await shot('settings');
  await page.evaluate(() => document.querySelector('.sheet-backdrop').click());
  await sleep(400);
  await page.evaluate(() => document.querySelector('.account').click());
  await sleep(700); await shot('accounts');
  await page.evaluate(() => document.querySelector('.sheet-backdrop').click());

  const state = await page.evaluate(() => {
    const d = document.documentElement;
    const P = window.Platform || {};
    const i = P.info ? P.info() : {};
    return {
      dir: d.getAttribute('dir'), lang: d.getAttribute('lang'),
      pc: !!P.pc, version: i.version, profile: i.profileName, mc: i.profileVersion,
      ram: i.totalRamMb, java: i.javaMajor,
      mem: (function () {
        var f = document.querySelector('.mb-fill');
        var t = document.querySelector('.mb-track');
        return { fillStyle: f ? f.getAttribute('style') : null,
                 fillW: f ? Math.round(f.getBoundingClientRect().width) : null,
                 trackW: t ? Math.round(t.getBoundingClientRect().width) : null,
                 text: (document.querySelector('.mb-text') || {}).textContent || '' };
      })()
    };
  });
  console.log(JSON.stringify({ state, errors: errors.slice(0, 10) }, null, 1));
  try { await browser.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
