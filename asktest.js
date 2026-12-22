const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { execSync('pkill -x electron || true'); } catch (e) {}
  try { fs.rmSync(require('os').homedir() + '/.config/Apex Client/SingletonLock', { force: true }); } catch (e) {}
  await sleep(1200);
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9252', '--no-sandbox'], {
    cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }), stdio: ['ignore','pipe','pipe'] });
  fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid));
  const out = fs.createWriteStream('/tmp/asktest.log'); proc.stdout.pipe(out); proc.stderr.pipe(out);
  let browser = null;
  for (let i = 0; i < 90; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9252', defaultViewport: null, timeout: 3000 }); break; } catch (e) { await sleep(500); } }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 120)));
  await page.bringToFront(); await sleep(4500);
  await page.evaluate(() => { try { localStorage.setItem('apex.lang', 'en'); } catch (e) {} });
  try { await page.setCacheEnabled(false); } catch (e) {}
  await page.goto(page.url().split('?')[0] + '?v=' + Date.now(), { waitUntil: 'domcontentloaded' }); await sleep(4000);
  await page.click('[data-route="settings"]'); await sleep(1500);
  const clicked = await page.evaluate(() => {
    const v = document.getElementById('view-settings');
    const b = Array.from(v.querySelectorAll('button')).find((x) => /set client id/i.test(x.innerText || ''));
    if (b) { b.click(); return true; }
    return false;
  });
  await sleep(900);
  const hasDialog = await page.evaluate(() => !!document.querySelector('.dialog-backdrop input#ask-input'));
  await page.screenshot({ path: '/downloads/ask-dialog.png' });
  if (hasDialog) {
    await page.type('#ask-input', 'test-client-id');
    await sleep(300);
    await page.click('[data-ask="cancel"]');
    await sleep(500);
  }
  const gone = await page.evaluate(() => !document.querySelector('#ask-input'));
  console.log(JSON.stringify({ clicked: clicked, dialogShown: hasDialog, dialogClosed: gone, errorCount: errors.length, errors: errors.slice(0, 5) }));
  try { browser.disconnect(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
