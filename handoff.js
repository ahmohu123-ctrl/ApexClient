// The full handoff, through the launcher's own code: launch into a world, install a
// mod that cannot hot-load, let the game hand itself back, and see the launcher put
// it back in the same world with the mod in it.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const LOG = path.join(BASE, 'logs', 'launcher.log');
const GAME = path.join(BASE, 'game', 'profiles', 'handoff');
const GLOG = path.join(GAME, 'logs', 'latest.log');
const OUT = '/downloads';
const WORLD = 'apex-verify';

const say = (s) => { const line = '[' + new Date().toISOString().slice(11, 19) + '] ' + s; console.log(line); };
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };

(async () => {
  for (const f of [LOG, GLOG]) { try { fs.writeFileSync(f, ''); } catch (e) {} }
  // a fresh request file must not exist before the game writes one
  try { fs.unlinkSync(path.join(GAME, 'apex-relaunch.json')); } catch (e) {}

  // a killed Xvfb leaves its lock behind, and the next one refuses to start on :99
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  await sleep(500);
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron',
    ['.', '--remote-debugging-port=9224', '--no-sandbox'],
    {
      cwd: '/tmp/ac-push',
      env: Object.assign({}, process.env, {
        DISPLAY: ':99',
        LIBGL_ALWAYS_SOFTWARE: '1',
        JAVA_TOOL_OPTIONS: '-Dapexmenu.verify=true -Dapexmenu.verify.handover=true -Djdk.attach.allowAttachSelf=true -XX:+EnableDynamicAgentLoading'
      })
    });
  let hostlog = '';
  proc.stdout.on('data', (d) => { hostlog += d; });
  proc.stderr.on('data', (d) => { hostlog += d; });

  let browser = null;
  for (let i = 0; i < 60; i++) {
    try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9224', defaultViewport: null }); break; } catch (e) { await sleep(500); }
  }
  if (!browser) { console.log('NO DEVTOOLS\n' + hostlog.slice(-800)); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront();
  await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 }).catch(() => {});
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));

  await p.evaluate(() => window.apexDesktop.forgetGame()).catch(() => {});
  const launched = await p.evaluate((world) => window.apexDesktop.launch({
    versionId: '1.21.11',
    username: 'Handoff',
    memoryMb: 2048,
    profile: { id: 'handoff', name: 'Handoff', version: '1.21.11', loader: 'fabric' },
    quickPlayWorld: world
  }), WORLD).catch((e) => ({ error: e.message }));
  say('launch answered: ' + JSON.stringify(launched));

  const frames = [];
  let veilSeen = false;
  const t0 = Date.now();
  let relaunchAsked = false, windowUp = false, worldJoined2 = false;
  let shot = 0;
  while (Date.now() - t0 < 18 * 60 * 1000) {
    const L = read(LOG);
    if (!relaunchAsked && /RELAUNCH asked by the game/.test(L)) { relaunchAsked = true; say('RELAUNCH asked by the game'); }
    if (!windowUp && /RELAUNCH window up/.test(L)) { windowUp = true; say('RELAUNCH window up'); }
    const veil = await p.evaluate(() => {
      const el = document.getElementById('apex-veil');
      if (!el) return false;
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity || '1') > 0.05;
    }).catch(() => false);
    if (veil) {
      veilSeen = true;
      const name = OUT + '/handoff-veil-' + String(shot).padStart(2, '0') + '.png';
      await p.screenshot({ path: name }).catch(() => {});
      frames.push(name);
      shot += 1;
      await sleep(700);
      if (shot > 12) break;
    }
    const G = read(GLOG);
    if (worldUp(G)) worldJoined2 = true;
    if (windowUp && worldJoined2) break;
    await sleep(900);
  }
  function worldUp(text) { return /Loaded \d+ advancements|Preparing spawn area: 100%/.test(text); }

  await sleep(6000);
  const L = read(LOG);
  const G = read(GLOG);
  const summary = {
    veilSeen, frames: frames.length, relaunchAsked, windowUp, worldJoined2,
    launcher: {
      relaunchAsked: (L.match(/.*RELAUNCH asked.*/g) || []).slice(0, 2),
      windowUp: (L.match(/.*RELAUNCH window up.*/g) || []).slice(0, 2),
      worldReady: (L.match(/.*RELAUNCH world ready.*/g) || []).slice(0, 2),
      quickPlay: (L.match(/.*rejoining world.*/g) || []).slice(0, 2),
      failed: (L.match(/.*RELAUNCH.*(failed|no record).*/g) || []).slice(0, 2),
      play: (L.match(/.*(PLAY pressed|launch requested|spawned: pid|launch finished).*/g) || []).slice(0, 6)
    },
    game: {
      hotload: (G.match(/.*\[APEX HOTLOAD\].*/g) || []).slice(0, 4),
      relaunch: (G.match(/.*\[apex-relaunch\].*/g) || []).slice(0, 4),
      modmenu: (G.match(/.*[Mm]od ?[Mm]enu.*/g) || []).slice(0, 4),
      saving: (G.match(/.*(Saving|saved|Saved).*/g) || []).slice(-6),
      saveComplete: (L.match(/.*save complete=.*/g) || []).slice(-3),
      joins: (G.match(/.*(Loaded \d+ advancements|Preparing spawn area: 100%|Loaded \d+ recipes).*/g) || []).slice(0, 4)
    },
    errs: errs.slice(0, 3),
    host: hostlog.slice(-500)
  };
  fs.writeFileSync('/tmp/handoff-summary.json', JSON.stringify(summary, null, 1));
  console.log(JSON.stringify(summary, null, 1));
  try { await browser.close(); } catch (e) {}
  proc.kill('SIGKILL');
  xvfb.kill();
  process.exit(0);
})();
