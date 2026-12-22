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
  p.on('console', (m) => { const t = m.text(); if (!/ALSA|dbus/i.test(t)) console.log('CONSOLE ' + m.type() + ': ' + t.slice(0, 200)); });
  p.on('pageerror', (e) => console.log('PAGEERROR ' + String(e.message).slice(0, 300)));
  await p.bringToFront(); await sleep(4000);
  try { await p.evaluate(() => window.ApexUI && window.ApexUI.setLanguage && window.ApexUI.setLanguage('ar')); } catch (e) {}
  await sleep(1500);
  for (let i = 0; i < 20; i++) {
    const ready = await p.evaluate(() => { const b = document.getElementById('play-button'); if (!b) return 'none'; const r = b.getBoundingClientRect(); return r.width > 40 && r.height > 10 ? 'ready' : 'zero'; }).catch(() => 'gone');
    if (ready === 'ready') { console.log('PLAY_READY after ' + i); break; }
    await sleep(500);
  }
  for (let i = 0; i < 30; i++) {
    const lab = await p.evaluate(() => { const l = document.getElementById('play-label'); return l ? l.textContent.trim() : ''; }).catch(() => '');
    if (lab) { console.log('LABEL_READY "' + lab + '" after ' + i); break; }
    if (i === 0) { try { await p.screenshot({ path: '/downloads/apex-pre-play.png' }); } catch (e) {} }
    await sleep(1000);
  }
  console.log('PLAY_HTML ' + await p.evaluate(() => { const b = document.getElementById('play-button'); return b ? b.outerHTML.slice(0, 300) : 'none'; }).catch(() => 'err'));
  const LOGP = path.join(BASE, 'logs/launcher.log');
  let died = false;
  proc.on('exit', (c, s) => { died = true; console.log('LAUNCHER_DIED code=' + c + ' sig=' + s + ' at ' + ((Date.now() - T0) / 1000).toFixed(1) + 's'); });
  const box = await p.evaluate(() => { const b = document.getElementById('play-button'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, pe: getComputedStyle(b).pointerEvents, disabled: b.disabled }; });
  console.log('PLAY_BOX ' + JSON.stringify(box));
  await p.mouse.click(box.x, box.y);
  console.log('CLICKED at ' + Math.round(box.x) + ',' + Math.round(box.y));
  const direct = await p.evaluate(() => { try { const b = document.getElementById('play-button'); b.click(); return 'clicked-again'; } catch (e) { return 'err ' + e.message; } });
  console.log('DIRECT ' + direct);
  for (let i = 0; i < 30 && !died; i++) {
    await sleep(1000);
    if (i % 4 === 0) {
      const st = await p.evaluate(() => { const s = document.getElementById('status-text'); const t = document.getElementById('toast'); return { s: s ? s.textContent.trim().slice(0, 110) : null, th: t && !t.hidden ? t.textContent.trim().slice(0, 140) : null }; }).catch(() => ({ s: 'page-gone' }));
      console.log(i + 's ' + JSON.stringify(st));
    }
  }
  console.log('DIED=' + died);
  try {
    const lines = fs.readFileSync(LOGP, 'utf8').split('\n');
    console.log('---- EXIT / launch lines since boot ----');
    lines.filter((l) => /EXIT |PLAY pressed|launch requested|launch finished|spawned|game exited early|LAUNCH FAILED|restart requested/.test(l)).slice(-18).forEach((l) => console.log(l.slice(0, 200)));
  } catch (e) { console.log('log read failed ' + e.message); }
  try { await p.screenshot({ path: '/downloads/apex-play-exit.png' }); } catch (e) {}
  killPort(9244);
  try { proc.kill('SIGKILL'); } catch (e) {}
  try { xvfb.kill(); } catch (e) {}
  process.exit(0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });
