const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9223', '--no-sandbox', '--user-data-dir=/tmp/apex-veil-ud2'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS', log.slice(-300)); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  const states = [
    ['1-ready',    () => window.ApexVeil.show()],
    ['2-starting', () => window.ApexVeil.at(38, 'k.veil_starting', 'Starting the game', false)],
    ['3-loading',  () => window.ApexVeil.at(74, 'k.veil_loading', 'Loading your world', true)],
    ['4-failed',   () => window.ApexVeil.fail('the game did not start')]
  ];
  const out = {};
  for (const lang of ['en', 'ar']) {
    await p.evaluate(l => window.ApexUI.setLanguage(l), lang);
    await sleep(600);
    for (const [name, fn] of states) {
      if (name === '1-ready') await p.evaluate(() => { window.ApexVeil.show(); });
      else await p.evaluate(fn);
      await sleep(500);
      const txt = await p.evaluate(() => ({
        title: document.getElementById('apex-veil-title').textContent,
        step: document.getElementById('apex-veil-step').textContent
      }));
      out[lang + '-' + name] = txt;
      await p.screenshot({ path: '/downloads/veil-' + lang + '-' + name + '.png' });
    }
  }
  console.log(JSON.stringify({ out, errs: errs.slice(0, 3) }, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
