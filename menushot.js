const { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (m) => { try { fs.appendFileSync('/tmp/progress.log', new Date().toISOString().slice(11,19) + ' ' + m + '\n'); } catch (e) {} };
const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const GLOG = path.join(BASE, 'game/profiles/handoff/logs/latest.log');
const ENV99 = Object.assign({}, process.env, { DISPLAY: ':99' });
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
  mark('SPAWN_XVFB');
  console.log('SPAWN_XVFB');
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9244', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, {
      DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1',
      JAVA_TOOL_OPTIONS: '-Dapexmenu.verify=true' + (process.env.APEX_SCREEN ? ' -Dapexmenu.screen=' + process.env.APEX_SCREEN : '')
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
  await p.bringToFront(); await sleep(800);
  await p.evaluate(() => window.apexDesktop.forgetGame()).catch(() => {});
  await p.evaluate(() => window.apexDesktop.launch({
    versionId: '1.21.11', username: 'Hud', memoryMb: 2048,
    profile: { id: 'handoff', name: 'Handoff', version: '1.21.11', loader: 'fabric' },
    quickPlayWorld: 'apex-verify'
  })).catch(() => {});
  // the game's own log moved: the launcher now writes ApexClient/logs/game-<ts>.log and
  // leaves the profile's latest.log empty, so reading only latest.log made the harness
  // wait for a world that had already loaded
  const log = () => {
    let out = '';
    try { out += fs.readFileSync(GLOG, 'utf8'); } catch (e) {}
    try {
      const dir = path.join(BASE, 'logs');
      const files = fs.readdirSync(dir).filter((f) => /^game-.*\.log$/.test(f))
        .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).filter((x) => x.t >= T0 - 2000)
        .sort((a, b) => b.t - a.t);
      if (files.length) out += fs.readFileSync(path.join(dir, files[0].f), 'utf8');
    } catch (e) {}
    return out;
  };
  mark('LAUNCHED');
  let inWorld = false;
  for (let i = 0; i < 120; i++) { if (/in a world after/.test(log())) { inWorld = true; break; } await sleep(1000); }
  await sleep(1200);
  // a death screen swallows Escape: respawn first, so the pause screen is what ESC opens
  try {
    for (let i = 0; i < 2; i++) {
      execFileSync('xdotool', ['key', '--window', '$(xdotool search --name Minecraft | head -1)', 'space'], { env: ENV99, shell: '/bin/bash' });
      await sleep(1500);
    }
  } catch (e) {}
  // a bigger window, so the panel is laid out at the pixels it occupies
  try {
    const wid = execFileSync('xdotool', ['search', '--name', 'Minecraft'], { env: ENV99 }).toString().trim().split('\n')[0];
    execFileSync('xdotool', ['windowsize', wid, '1440', '900'], { env: ENV99 });
    execFileSync('xdotool', ['windowmove', wid, '0', '0'], { env: ENV99 });
  } catch (e) {}
  await sleep(1200);
  // ESC opens the pause screen; the APEX button on it opens the menu
  try { execFileSync('xdotool', ['key', '--window', '$(xdotool search --name Minecraft | head -1)', 'Escape'], { env: ENV99, shell: '/bin/bash' }); } catch (e) {}
  await sleep(1500);
  mark('WORLD=' + inWorld);
  if (process.env.APEX_PAUSESHOT === 'pause') {
    // the rows fade in one after another; a frame grabbed the instant the screen opens
    // shows the last row still empty
    await new Promise((r) => setTimeout(r, 2000));
    try { execFileSync('scrot', ['-o', '/downloads/apex-pause.png'], { env: ENV99 }); } catch (e) {}
  }
  mark('PAUSE_DONE');
  const g = log();
  const m = g.match(/\[apex-button\] APEX CLIENT SETTINGS (\d+),(\d+) (\d+)x(\d+)/);
  let clicked = null;
  if (m) {
    const bx = +m[1] + (+m[3]) / 2, by = +m[2] + (+m[4]) / 2;
    // screen coords: the game window sits inside the virtual display
    let ox = 0, oy = 0;
    try {
      const geo = execFileSync('xdotool', ['search', '--name', 'Minecraft'], { env: ENV99 }).toString().trim().split('\n')[0];
      const g2 = execFileSync('xdotool', ['getwindowgeometry', geo], { env: ENV99 }).toString();
      const px = /Position: (\d+),(\d+)/.exec(g2); const sx = /Geometry: (\d+)x(\d+)/.exec(g2);
      if (px && sx) { ox = +px[1]; oy = +px[2]; clicked = { bx, by, ox, oy, w: +sx[1], h: +sx[2] }; }
    } catch (e) {}
    // GUI pixels are scaled by the window's gui scale: derive it from the reported layout width
    const lay = /\[APEX LAYOUT\] screen=(\d+)x(\d+)/.exec(g);
    const scale = (lay && clicked) ? clicked.w / (+lay[1]) : 2;
    const cx = Math.round(ox + bx * scale), cy = Math.round(oy + by * scale);
    try { execFileSync('xdotool', ['mousemove', String(cx), String(cy), 'click', '1'], { env: ENV99 }); } catch (e) {}
    await sleep(1200);
    // the pause screen's own geometry differs from the button log's units; click the
    // APEX row where it is actually drawn in the frame instead
    for (const [px2, py2] of [[725, 400], [293, 187], [506, 291], [980, 530]]) {
      try { execFileSync('xdotool', ['mousemove', String(px2), String(py2), 'click', '1'], { env: ENV99 }); } catch (e) {}
      await sleep(700);
      if (/\[APEX LAYOUT\]/.test(log())) break;
    }
    clicked = Object.assign({}, clicked, { cx, cy, scale, layout: lay ? lay[0] : null });
  }
  await sleep(2500);
  // optional: open one tab before the shot, from its own drawn coordinates
  const wantTab = process.env.APEX_TAB;
  if (wantTab && clicked) {
    const gg = log();
    const re = new RegExp('\\[apex-tab\\] ' + wantTab.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&') + ' (\\d+),(\\d+) (\\d+)x(\\d+)');
    const m2 = gg.match(re);
    if (m2) {
      const tx = Math.round(clicked.ox + (+m2[1] + (+m2[3]) / 2) * clicked.scale);
      const ty = Math.round(clicked.oy + (+m2[2] + (+m2[4]) / 2) * clicked.scale);
      try { execFileSync('xdotool', ['mousemove', String(tx), String(ty), 'click', '1'], { env: ENV99 }); } catch (e) {}
      await sleep(1800);
    } else {
      console.log('tab not found in log: ' + wantTab);
    }
  }
  // the pause screen fades its buttons in; a frame grabbed mid-fade shows labels
  // missing that a player would never see missing
  await sleep(Number(process.env.APEX_SETTLE_MS || 0));
  mark('BEFORE_SHOT');
  try { execFileSync('scrot', ['-o', '/downloads/apex-' + (process.env.APEX_SCREEN || 'menu') + '.png'], { env: ENV99 }); } catch (e) { console.log('scrot failed: ' + e.message); }
  const g2 = log();
  console.log(JSON.stringify({
    inWorld, clicked,
    apex: (g2.match(/.*\[APEX LAYOUT\].*/g) || []).slice(-2),
    buttons: (g2.match(/.*\[apex-button\].*/g) || []).slice(-4),
    tabs: (g2.match(/.*\[apex-tab\].*/g) || []).slice(-3)
  }, null, 1));
  try { await b.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
