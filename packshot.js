const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9228', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9228', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const out = {};
  for (const pack of ['green', 'ember', 'sea']) {
    await p.evaluate((k) => { const c = document.querySelector('[data-pack-pick="' + k + '"]'); if (c) c.click(); }, pack);
    await sleep(600);
    out[pack] = await p.evaluate(() => {
      const hero = document.getElementById('hero');
      return { attr: hero && hero.getAttribute('data-pack'), still: hero && hero.classList.contains('is-still') };
    });
    await p.evaluate(() => document.getElementById('nav-home').click());
    await sleep(800);
    await p.screenshot({ path: '/downloads/pack-' + pack + '.png' });
    await p.evaluate(() => document.getElementById('nav-settings').click());
    await sleep(400);
    await p.evaluate(() => { const t = document.querySelector('[data-settings="appearance"]'); if (t) t.click(); });
    await sleep(400);
  }
  // still mode on the sea pack
  await p.evaluate(() => { const b2 = document.getElementById('pack-still'); if (b2) b2.click(); });
  await sleep(400);
  out.stillOn = await p.evaluate(() => document.getElementById('hero').classList.contains('is-still'));
  // a theme switch must not lose the pack
  await p.evaluate(() => { const c = document.querySelector('[data-theme-pick="glass-neon"]'); if (c) c.click(); });
  await sleep(600);
  out.afterThemeSwitch = await p.evaluate(() => ({
    pack: document.getElementById('hero').getAttribute('data-pack'),
    still: document.getElementById('hero').classList.contains('is-still'),
    theme: document.documentElement.getAttribute('data-theme')
  }));
  const prefs = await p.evaluate(() => window.apexDesktop.prefs.get());
  out.saved = prefs && prefs.prefs && { theme: prefs.prefs.theme, bgPack: prefs.prefs.bgPack, bgStill: prefs.prefs.bgStill };
  await p.evaluate(() => document.getElementById('nav-home').click());
  await sleep(700);
  await p.screenshot({ path: '/downloads/pack-still-neon.png' });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
