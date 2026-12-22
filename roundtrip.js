const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9226', '--no-sandbox', '--user-data-dir=/tmp/apex-rt-ud'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9226', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); return; }
  const pages = await b.pages(); const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2000);
  const out = await p.evaluate(() => {
    const prof = { versionId: '1.21.11', loader: 'fabric', memoryMb: 5120,
      toggles: { g1gc: true, precompile: false, autoFreeRam: true, multiThreadedChunks: false },
      mods: [{ projectId: 'modmenu', versionId: '17.1.0' }, { projectId: 'sodium', versionId: '0.6.9' }] };
    const code = window.__apexPack.code(prof);
    const back = window.__apexPack.decode(code);
    return { code, length: code.length, back };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL');
})();
