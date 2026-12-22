const { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const GLOG = path.join(BASE, 'game/profiles/handoff/logs/latest.log');
const LLOG = path.join(BASE, 'logs/launcher.log');
(async () => {
  try { fs.writeFileSync(GLOG, ''); } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9232', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, {
      DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1',
      JAVA_TOOL_OPTIONS: '-Dapexmenu.verify=true -Dapexmenu.verify.hud=true'
    }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 60; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9232', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.evaluate(() => window.apexDesktop.forgetGame()).catch(() => {});
  await p.evaluate(() => window.apexDesktop.launch({
    versionId: '1.21.11', username: 'Hud', memoryMb: 2048,
    profile: { id: 'handoff', name: 'Handoff', version: '1.21.11', loader: 'fabric' },
    quickPlayWorld: 'apex-verify'
  })).catch(() => {});
  let hit = false;
  for (let i = 0; i < 200; i++) {
    const g = (() => { try { return fs.readFileSync(GLOG, 'utf8'); } catch (e) { return ''; } })();
    if (/\[apex-hud\] fps snapped/.test(g)) { hit = true; break; }
    await sleep(1000);
  }
  await sleep(1200);
  try { execFileSync('scrot', ['-o', '/downloads/hud-grid.png'], { env: Object.assign({}, process.env, { DISPLAY: ':99' }) }); } catch (e) { console.log('scrot failed: ' + e.message); }
  const g = (() => { try { return fs.readFileSync(GLOG, 'utf8'); } catch (e) { return ''; } })();
  console.log(JSON.stringify({ hit, lines: (g.match(/.*\[apex-hud\].*/g) || []).slice(0, 6) }, null, 1));
  try { await b.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
