const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9225', '--no-sandbox', '--user-data-dir=/tmp/apex-veilar-ud'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9225', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const out = {};
  for (const lang of ['ar', 'en']) {
    await p.evaluate(l => window.ApexUI.setLanguage(l), lang);
    await sleep(600);
    await p.evaluate(() => window.ApexVeil.show('k.veil_ready', 'Getting the mod ready', 'k.veil_closing', 'Closing the game'));
    await sleep(600);
    out[lang] = await p.evaluate(() => ({
      title: document.getElementById('apex-veil-title').textContent,
      step: document.getElementById('apex-veil-step').textContent,
      dir: getComputedStyle(document.getElementById('apex-veil-title')).direction
    }));
    await p.screenshot({ path: '/downloads/veil-' + lang + '-handover.png' });
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
