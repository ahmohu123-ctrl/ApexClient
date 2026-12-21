const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9223', '--no-sandbox', '--user-data-dir=/tmp/apex-veil-ud'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS', log.slice(-400)); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await p.evaluate(() => window.ApexVeil.show());
  await sleep(600);
  await p.screenshot({ path: '/downloads/veil-1-ready.png' });

  await p.evaluate(() => window.ApexVeil.at(38, 'Starting the game', false));
  await sleep(600);
  await p.screenshot({ path: '/downloads/veil-2-starting.png' });

  await p.evaluate(() => window.ApexVeil.at(74, 'Loading your world', true));
  await sleep(600);
  await p.screenshot({ path: '/downloads/veil-3-loading.png' });

  await p.evaluate(() => window.ApexVeil.fail('the game did not start'));
  await sleep(600);
  await p.screenshot({ path: '/downloads/veil-4-failed.png' });

  // and the same screen in Arabic, which is the language he reads
  await p.evaluate(() => { if (window.ApexUI && window.ApexUI.setLanguage) window.ApexUI.setLanguage('ar'); });
  await sleep(700);
  await p.evaluate(() => window.ApexVeil.show());
  await sleep(500);
  await p.screenshot({ path: '/downloads/veil-5-arabic.png' });
  const ar = await p.evaluate(() => ({ lang: document.documentElement.lang, title: document.getElementById('apex-veil-title').textContent, step: document.getElementById('apex-veil-step').textContent }));
  console.log(JSON.stringify({ ar, errs: errs.slice(0, 4) }));
  await b.close(); proc.kill('SIGKILL');
})();
