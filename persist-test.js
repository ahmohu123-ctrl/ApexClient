const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UD = '/tmp/apex-ud-test';

async function runOnce(tag, opts) {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9222', '--no-sandbox', '--user-data-dir=' + UD],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', ELECTRON_DISABLE_SECURITY_WARNINGS: '1' }), stdio: ['ignore','pipe','pipe'] });
  let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
  let b = null;
  for (let i = 0; i < 40; i++) {
    try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null }); break; } catch (e) { await sleep(500); }
  }
  if (!b) { console.log(tag, 'NO DEVTOOLS', log.slice(-400)); proc.kill('SIGKILL'); return; }
  const pages = await b.pages();
  const p = pages.find(x => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  const out = {};
  out.url = p.url();
  out.storeAtStart = await p.evaluate(() => localStorage.getItem('apex.launcher.v1'));
  out.accountChip = await p.evaluate(() => { const n = document.getElementById('account-name'); const s = document.getElementById('account-state'); return n ? [n.textContent, s ? s.textContent : null] : null; });
  if (opts.type) {
    await p.evaluate(() => { const d = document.getElementById('account-dialog'); if (d) d.hidden = false; });
    await p.click('#offline-name').catch(()=>{});
    await p.evaluate(() => { const i = document.getElementById('offline-name'); i.value = ''; i.focus(); });
    await p.type('#offline-name', 'Ahmed', { delay: 40 });
    out.typed = await p.evaluate(() => document.getElementById('offline-name').value);
    if (opts.signIn) {
      await p.evaluate(() => document.getElementById('offline-signin').click());
      await sleep(900);
      out.afterSignIn = await p.evaluate(() => { const n = document.getElementById('account-name'); return n ? n.textContent : null; });
    }
  }
  out.storeAtEnd = await p.evaluate(() => localStorage.getItem('apex.launcher.v1'));
  await b.disconnect();
  await sleep(300);
  proc.kill('SIGTERM');
  await sleep(2500);
  try { proc.kill('SIGKILL'); } catch (e) {}
  await sleep(800);
  console.log(tag, JSON.stringify(out, null, 1));
}

(async () => {
  fs.rmSync(UD, { recursive: true, force: true });
  // run 1: type the name and press the offline sign-in button, then quit
  await runOnce('RUN1 (fresh profile, type + Sign in)', { type: true, signIn: true });
  // run 2: relaunch, same user data, read what came back
  await runOnce('RUN2 (relaunch after sign-in)', {});
  // run 3: type a name and quit WITHOUT pressing Sign in
  await runOnce('RUN3 (type only, no Sign in)', { type: true, signIn: false });
  // run 4: relaunch
  await runOnce('RUN4 (relaunch after typing only)', {});
  const files = fs.readdirSync(UD).filter(f => /Local Storage|Session Storage|Preferences/.test(f));
  console.log('userdata entries:', files.join(', '));
})();
