const { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (m) => { try { fs.appendFileSync('/tmp/progress.log', new Date().toISOString().slice(11,19) + ' ' + m + '\n'); } catch (e) {} };
const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const GLOG = path.join(BASE, 'game/profiles/handoff/logs/latest.log');
const ENV99 = Object.assign({}, process.env, { DISPLAY: ':99' });
const killPort = (port) => {
  try {
    const out = require('child_process').execSync("ss -ltnp 2>/dev/null | grep ':" + port + "' || true", { encoding: 'utf8' });
    const pids = [...out.matchAll(/pid=(\d+)/g)].map((m) => Number(m[1]));
    for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); console.log('killed port holder ' + pid); } catch (e) {} }
  } catch (e) {}
};
const T0 = Date.now();
(async () => {
  mark('BOOT');
  console.log('BOOT');
  // PREKILL: a launcher left over from an earlier run holds the single-instance lock and
  // never exposes the debug port. Kill exactly the pid this script started last time -
  // a pattern match here once killed the shell that was running the harness itself.
  try {
    const oldPid = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10);
    if (oldPid > 0) { try { process.kill(oldPid, 'SIGKILL'); console.log('prekill ' + oldPid); } catch (e) {} }
    fs.unlinkSync('/tmp/apex-launcher.pid');
  } catch (e) {}
  // wait until the old launcher's debug port is really gone: a new instance that starts
  // while the old one still holds the single-instance lock exits with code 0 and no
  // window, which is indistinguishable from a launcher that died on PLAY
  const http = require('http');
  const portAlive = () => new Promise((res) => {
    const req = http.get({ host: '127.0.0.1', port: 9244, path: '/json/version', timeout: 800 }, (r) => { r.resume(); res(true); });
    req.on('error', () => res(false));
    req.on('timeout', () => { req.destroy(); res(false); });
  });
  for (let i = 0; i < 12 && (await portAlive()); i++) { console.log('old port still up, waiting ' + i); await sleep(500); }
  try { fs.writeFileSync(GLOG, ''); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  killPort(9244);
  await sleep(1500);
  mark('SPAWN_XVFB');
  console.log('SPAWN_XVFB');
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9244', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, {
      DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1',
      JAVA_TOOL_OPTIONS: '-Dapexmenu.verify=true'
    }), stdio: ['ignore', 'pipe', 'pipe'] });
  // the child's pipes have to be drained: a launcher writing a full pipe buffer blocks
  // before it ever opens the debug port, and that looks exactly like a dead launcher
  try { fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid)); } catch (e) {}
  const childOut = fs.createWriteStream('/tmp/launcher-out.log');
  proc.stdout.pipe(childOut);
  proc.stderr.pipe(childOut);
  proc.on('exit', (code, sig) => { console.log('LAUNCHER_EXIT code=' + code + ' sig=' + sig); try { childOut.end(); } catch (e) {} });
  mark('CONNECT_LOOP');
  console.log('CONNECT_LOOP');
  let b = null;
  for (let i = 0; i < 60; i++) {
    try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9244', defaultViewport: null, timeout: 4000 }); console.log('PORT_UP after ' + i + ' tries'); break; }
    catch (e) { if (i % 5 === 0) console.log('waiting for port, try ' + i); await sleep(500); }
  }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(3000);
  await p.evaluate(() => window.ApexUI.setLanguage('ar')); await sleep(800);
  const chip = await p.evaluate(() => { const c = document.getElementById('account-chip'); return c ? { name: document.getElementById('account-name').textContent, state: document.getElementById('account-state').textContent } : null; });
  console.log('chip before: ' + JSON.stringify(chip));
  await p.evaluate(() => document.getElementById('account-chip').click());
  await sleep(1200);
  const dlg = await p.evaluate(() => {
    const d = document.getElementById('account-dialog');
    return { open: d && !d.hidden, title: (document.getElementById('account-title')||{}).textContent,
      hasOffline: !!document.getElementById('offline-name'), hasMs: !!document.getElementById('ms-signin'),
      buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).slice(0, 5) };
  });
  console.log('account dialog: ' + JSON.stringify(dlg));
  // offline name path
  await p.evaluate(() => { const i2 = document.getElementById('offline-name'); i2.value = 'AhmedTest'; i2.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.evaluate(() => document.getElementById('offline-signin').click());
  await sleep(1500);
  const after = await p.evaluate(() => ({ name: document.getElementById('account-name').textContent, state: document.getElementById('account-state').textContent, dialogOpen: !document.getElementById('account-dialog').hidden }));
  console.log('chip after offline name: ' + JSON.stringify(after));
  await p.screenshot({ path: '/downloads/walk-account.png' });
  killPort(9244); try { proc.kill('SIGKILL'); } catch (e) {} try { xvfb.kill(); } catch (e) {}
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });
