const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(500); }
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9231', '--no-sandbox'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let b = null;
  for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9231', defaultViewport: null }); break; } catch (e) { await sleep(500); } }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await b.pages(); const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  await p.bringToFront(); await sleep(2500);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const out = {};
  for (const lang of ['en', 'ar']) {
    await p.evaluate((l) => {
      localStorage.setItem('apex.servers.v1', JSON.stringify([
        { name: 'سيرفر التجربة', address: '127.0.0.1:25566' },
        { name: 'سيرفر مقفول', address: '127.0.0.1:25599' }
      ]));
      window.ApexUI.setLanguage(l);
      location.reload();
    }, lang);
    await sleep(3500);
    await p.evaluate(() => document.getElementById('nav-servers').click());
    await sleep(4000);
    out[lang + '_dom'] = await p.evaluate(() => {
      var notes = Array.from(document.querySelectorAll('#server-note')).map((n) => n.textContent);
      var anyNote = Array.from(document.querySelectorAll('.panel-note')).map((n) => n.textContent);
      return { rows: document.querySelectorAll('#server-list .row').length, notes: notes, anyNote: anyNote };
    });
    out[lang] = await p.evaluate(() => Array.from(document.querySelectorAll('#server-list .row')).map((r) => ({
      name: r.querySelector('.row-name').textContent,
      meta: r.querySelector('.row-meta').textContent
    })));
    await p.screenshot({ path: '/downloads/servers-' + lang + '.png' });
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close(); proc.kill('SIGKILL'); xvfb.kill();
})();
