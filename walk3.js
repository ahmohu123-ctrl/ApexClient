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
  await p.evaluate(() => window.ApexUI.setLanguage('ar'));
  await sleep(800);
  // the escape hatch the message points at
  const forgot = await p.evaluate(() => { try { return window.apexDesktop.forgetGame().then(() => 'forgot'); } catch (e) { return 'err ' + e.message; } });
  console.log('forgetGame: ' + JSON.stringify(forgot));
  await sleep(1500);
  const box = await p.evaluate(() => { const b2 = document.getElementById('play-button'); const r = b2.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.click(box.x, box.y);
  console.log('PLAY pressed');
  let pid = null;
  for (let i = 0; i < 40 && !pid; i++) {
    await sleep(2000);
    const log = require('child_process').execSync("grep -ah 'spawned: pid=' '" + process.env.HOME + "/.config/Apex Client/ApexClient/logs/launcher.log' | tail -1", { encoding: 'utf8' }).trim();
    const m = log.match(/pid=(\d+)/);
    if (m) pid = Number(m[1]);
    if (i % 5 === 0) {
      const st = await p.evaluate(() => { const s2 = document.getElementById('status-text'); return s2 ? s2.textContent.trim().slice(0, 80) : null; });
      console.log((i + 1) * 2 + 's status: ' + JSON.stringify(st));
    }
  }
  console.log('game pid: ' + pid);
  if (pid) {
    await sleep(12000);   // let the game get up
    const before = await p.evaluate(() => { const s2 = document.getElementById('status-text'); return s2 ? s2.textContent.trim() : null; });
    console.log('before kill: ' + JSON.stringify(before));
    try { process.kill(pid, 'SIGKILL'); console.log('killed java ' + pid); } catch (e) { console.log('kill failed: ' + e.message); }
    for (let i = 0; i < 8; i++) {
      await sleep(3000);
      const st = await p.evaluate(() => { const s2 = document.getElementById('status-text'); const t = document.getElementById('toast'); return { s: s2 ? s2.textContent.trim().slice(0, 110) : null, t: t && !t.hidden ? t.textContent.trim().slice(0, 110) : null }; }).catch(() => ({ s: 'page-gone', t: null }));
      console.log((i + 1) * 3 + 's after kill: ' + JSON.stringify(st));
    }
    await p.screenshot({ path: '/downloads/walk-crash.png' });
  }
  killPort(9244); try { proc.kill('SIGKILL'); } catch (e) {} try { xvfb.kill(); } catch (e) {}
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });
