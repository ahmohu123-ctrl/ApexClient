// Press PLAY on the profile that just failed, on the same machine, with the same
// config: the only thing that changed is the classpath the launcher builds.
const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { execSync('pkill -x electron || true'); } catch (e) {}
  try { fs.rmSync(require('os').homedir() + '/.config/Apex Client/SingletonLock', { force: true }); } catch (e) {}
  await sleep(1200);
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9262', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/playonly.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9262', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url())) || pages[0];
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  await page.bringToFront(); await sleep(5000);
  console.log('HOME ' + JSON.stringify(await page.evaluate(() => ({
    profile: (document.querySelector('.profile-name') || {}).textContent || '',
    version: (document.getElementById('play-version') || {}).textContent || '',
    label: (document.getElementById('play-label') || {}).textContent || ''
  }))));
  await page.evaluate(() => document.getElementById('play-button').click());
  for (let i = 0; i < 10; i += 1) {
    await sleep(6000);
    const st = await page.evaluate(() => ({
      label: (document.getElementById('play-label') || {}).textContent || '',
      status: (document.getElementById('status-text') || {}).textContent || ''
    }));
    console.log('t+' + (i + 1) * 6 + 's ' + JSON.stringify(st));
    if (/running|playing|stop/i.test(st.label)) break;
  }
  await page.screenshot({ path: '/downloads/playfix-ui.png' });
  try { execSync('DISPLAY=:99 scrot -o /downloads/playfix-screen.png'); } catch (e) {}
  console.log('ERRORS ' + JSON.stringify(errors));
  try { browser.disconnect(); } catch (e) {}
  try { proc.kill('SIGKILL'); } catch (e) {}
  try { xvfb.kill(); } catch (e) {}
  console.log('DONE');
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });
