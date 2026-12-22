// Title-screen capture, second attempt.
// The first instrument copied the pause-screen harness and only removed quickPlayWorld:
// it never dropped the "apex-shot" marker the mod waits for, so maybeCapture() returned
// on every frame and the run could only ever report "no [apex-shot] line". This one arms
// the marker, waits for the mod's own line, and copies the file the mod wrote.
const { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (m) => { try { fs.appendFileSync('/tmp/progress.log', new Date().toISOString().slice(11, 19) + ' ' + m + '\n'); } catch (e) {} };
const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const GAME = path.join(BASE, 'game/profiles/handoff');
const GLOG = path.join(GAME, 'logs/latest.log');
const ENV99 = Object.assign({}, process.env, { DISPLAY: ':99' });
const T0 = Date.now();

const logText = () => {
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
const waitFor = async (re, ms, label) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const g = logText();
    const m = g.match(re);
    if (m) return m;
    await sleep(500);
  }
  console.log('TIMEOUT waiting for ' + label);
  return null;
};

(async () => {
  mark('BOOT2');
  // ---- prekill the launcher this script started last time (verified pid only)
  try {
    const oldPid = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10);
    if (oldPid > 0) { try { process.kill(oldPid, 'SIGKILL'); console.log('prekill ' + oldPid); } catch (e) {} }
    fs.unlinkSync('/tmp/apex-launcher.pid');
  } catch (e) {}
  const http = require('http');
  const portAlive = () => new Promise((res) => {
    const req = http.get({ host: '127.0.0.1', port: 9244, path: '/json/version', timeout: 800 }, (r) => { r.resume(); res(true); });
    req.on('error', () => res(false));
    req.on('timeout', () => { req.destroy(); res(false); });
  });
  for (let i = 0; i < 12 && (await portAlive()); i++) { console.log('old port still up, waiting ' + i); await sleep(500); }

  // ---- nothing may be left over from an earlier attempt
  try { fs.unlinkSync(path.join(GAME, 'apex-shot')); } catch (e) {}
  try { fs.unlinkSync(path.join(GAME, 'apex-next')); } catch (e) {}
  try { fs.writeFileSync(GLOG, ''); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}

  mark('SPAWN_XVFB');
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }

  // verify mode, and NO world: the point is the screen the client opens by itself
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9244', '--no-sandbox'],
    {
      cwd: '/tmp/ac-push', env: Object.assign({}, process.env, {
        DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1',
        JAVA_TOOL_OPTIONS: '-Dapexmenu.verify=true',
      }), stdio: ['ignore', 'pipe', 'pipe'],
    });
  try { fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid)); } catch (e) {}
  const childOut = fs.createWriteStream('/tmp/launcher-out.log');
  proc.stdout.pipe(childOut);
  proc.stderr.pipe(childOut);
  proc.on('exit', (code, sig) => { console.log('LAUNCHER_EXIT code=' + code + ' sig=' + sig); try { childOut.end(); } catch (e) {} });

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
  })).catch((e) => console.log('launch threw: ' + e.message));
  mark('LAUNCHED');

  // ---- the title screen itself
  const opened = await waitFor(/\[apex-screen\] title screen opened (\d+)x(\d+) rows=(\d+) class=(\S+)/, 180000, 'title screen');
  console.log('title screen: ' + (opened ? opened[0] : 'never opened'));
  if (!opened) {
    const g = logText();
    console.log(JSON.stringify({
      apexLines: (g.match(/.*\[apex-[a-z-]+\].*/g) || []).slice(-12),
      tail: g.split('\n').slice(-25),
    }, null, 1));
    try { await b.close(); } catch (e) {}
    proc.kill('SIGKILL'); xvfb.kill(); return;
  }

  // ---- the window the frame is taken at: 1440x900, GUI scale 2 -> 720x450
  try {
    const wid = execFileSync('xdotool', ['search', '--name', 'Minecraft'], { env: ENV99 }).toString().trim().split('\n')[0];
    execFileSync('xdotool', ['windowsize', wid, '1440', '900'], { env: ENV99 });
    execFileSync('xdotool', ['windowmove', wid, '0', '0'], { env: ENV99 });
    console.log('window resized: ' + wid);
  } catch (e) { console.log('resize failed: ' + e.message); }
  await sleep(1500);
  const reopened = await waitFor(/\[apex-screen\] title screen opened (720|1440)x(\d+)/, 20000, 'resized title screen');
  console.log('after resize: ' + (reopened ? reopened[0] : 'no second init logged'));

  // ---- let it settle: past the reveal animation and well past 30 drawn frames
  const fr = await waitFor(/\[apex-render\] frame (\d+) screen=ApexTitleScreen size=(\d+x\d+)/, 60000, 'render frames');
  console.log('render: ' + (fr ? fr[0] : 'no frame line'));
  const frames = fr ? +fr[1] : 0;
  const need = Math.max(0, 40 - frames);
  await sleep(1500 + need * 40);

  // ---- arm the marker, then wait for the mod's own line
  const marker = path.join(GAME, 'apex-shot');
  const before = new Set(fs.existsSync(path.join(GAME, 'screenshots')) ? fs.readdirSync(path.join(GAME, 'screenshots')) : []);
  fs.writeFileSync(marker, '');
  mark('MARKER_DROPPED');
  const shot = await waitFor(/\[apex-shot\] (\S+\.png) guiScale=(\d+) window=(\d+)x(\d+)/, 30000, 'apex-shot line');
  console.log('shot line: ' + (shot ? shot[0] : 'none'));
  let copied = null;
  if (shot) {
    const src = path.join(GAME, 'screenshots', shot[1]);
    const dst = '/downloads/apex-title-ingame.png';
    try {
      fs.copyFileSync(src, dst);
      const st = fs.statSync(dst);
      copied = { src, dst, bytes: st.size };
      console.log('copied ' + JSON.stringify(copied));
    } catch (e) { console.log('copy failed: ' + e.message); }
  } else {
    const after = fs.existsSync(path.join(GAME, 'screenshots')) ? fs.readdirSync(path.join(GAME, 'screenshots')) : [];
    console.log('screenshots dir now: ' + JSON.stringify(after));
    console.log('new since marker: ' + JSON.stringify(after.filter((f) => !before.has(f))));
  }
  // outside view as a second opinion, never as the evidence
  try { execFileSync('scrot', ['-o', '/downloads/apex-title-outside.png'], { env: ENV99 }); } catch (e) { console.log('scrot failed: ' + e.message); }
  const g2 = logText();
  console.log(JSON.stringify({
    title: opened[0],
    resized: reopened ? reopened[0] : null,
    frames,
    shot: shot ? shot[0] : null,
    copied,
    lastApex: (g2.match(/.*\[apex-(screen|render|shot|verify)\].*/g) || []).slice(-8),
  }, null, 1));
  try { fs.unlinkSync(marker); } catch (e) {}
  try { await b.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
