const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9228', '--no-sandbox', '--user-data-dir=/tmp/apex-crash-ud2'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9228', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2200);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluate(() => window.ApexUI.setLanguage('en'));
  const res = await p.evaluate(async () => {
    const r = await window.apexDesktop.crashAnalyze({ gameDir: '/tmp/crashgame', crashFile: '/tmp/crashgame/crash-reports/crash-2026-12-22_03.10.02-client.txt' });
    window.ApexCrash.show(r);
    return r.analysis;
  });
  await sleep(700);
  await p.screenshot({ path: '/downloads/crash-real-en.png' });
  await p.evaluate(() => window.ApexUI.setLanguage('ar'));
  await sleep(700);
  await p.evaluate(async () => {
    const r = await window.apexDesktop.crashAnalyze({ gameDir: '/tmp/crashgame', crashFile: '/tmp/crashgame/crash-reports/crash-2026-12-22_03.10.02-client.txt' });
    window.ApexCrash.show(r);
  });
  await sleep(600);
  await p.screenshot({ path: '/downloads/crash-real-ar.png' });
  const shown = await p.evaluate(() => ({ title: document.getElementById('crash-title').textContent, btn: document.getElementById('crash-fix').textContent }));
  console.log(JSON.stringify({ kind: res.kind, detail: res.detail, certain: res.certain, shown, errs: errs.slice(0,3) }, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
