const puppeteer = require('puppeteer-core');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const ENV99 = Object.assign({}, process.env, { DISPLAY: ':99' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (m) => { try { fs.appendFileSync('/tmp/progress.log', new Date().toISOString().slice(11,19) + ' ' + m + '\n'); } catch (e) {} };
(async () => {
  mark('ATTACH');
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9244', defaultViewport: null, timeout: 8000 });
  const pages = await b.pages();
  const p = pages.find((x) => /index\.html/.test(x.url())) || pages[0];
  mark('PAGE ' + p.url());
  const forget = await Promise.race([p.evaluate(() => window.apexDesktop.forgetGame()).catch((e) => 'ERR ' + e.message), sleep(6000).then(() => 'TIMEOUT')]);
  mark('FORGET ' + JSON.stringify(forget));
  const launched = await Promise.race([p.evaluate(() => window.apexDesktop.launch({
    versionId: '1.21.11', username: 'Hud', memoryMb: 2048,
    profile: { id: 'handoff', name: 'Handoff', version: '1.21.11', loader: 'fabric' },
    quickPlayWorld: 'apex-verify'
  })).catch((e) => ({ err: e.message })), sleep(8000).then(() => ({ err: 'TIMEOUT' }))]);
  mark('LAUNCH ' + JSON.stringify(launched));
  const logNow = () => {
    let out = '';
    try { out += fs.readFileSync(path.join(BASE, 'game/profiles/handoff/logs/latest.log'), 'utf8'); } catch (e) {}
    try {
      const dir = path.join(BASE, 'logs');
      const files = fs.readdirSync(dir).filter((f) => /^game-.*\.log$/.test(f))
        .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
      if (files.length) out += fs.readFileSync(path.join(dir, files[0].f), 'utf8');
    } catch (e) {}
    return out;
  };
  for (let i = 0; i < 150; i++) { if (/in a world after/.test(logNow())) { mark('IN_WORLD'); break; } await sleep(1000); }
  await sleep(2000);
  const wid = execFileSync('xdotool', ['search', '--name', 'Minecraft'], { env: ENV99 }).toString().trim().split('\n')[0];
  execFileSync('xdotool', ['windowsize', wid, '1440', '900'], { env: ENV99 });
  execFileSync('xdotool', ['windowmove', wid, '0', '0'], { env: ENV99 });
  await sleep(1500);
  execFileSync('xdotool', ['key', '--window', wid, 'Escape'], { env: ENV99 });
  await sleep(2000);
  execFileSync('scrot', ['-o', process.env.APEX_SHOT || '/downloads/apex-pause.png'], { env: ENV99 });
  mark('SHOT');
  try { await b.disconnect(); } catch (e) {}
})();
