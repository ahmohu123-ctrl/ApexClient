const net = require('net');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const UD = '/tmp/apex-ud-test3';
  fs.rmSync(UD, { recursive: true, force: true });
  const blocker = net.createServer(s => s.end());
  await new Promise((res, rej) => blocker.listen(47823, '127.0.0.1', res).on('error', rej));
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9222', '--no-sandbox', '--user-data-dir=' + UD],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: process.env.DISPLAY }), stdio: ['ignore','pipe','pipe'] });
  let out=''; proc.stdout.on('data',d=>out+=d); proc.stderr.on('data',d=>out+=d);
  let b=null;
  for (let i=0;i<50;i++){ try { b=await puppeteer.connect({browserURL:'http://127.0.0.1:9222',defaultViewport:null,connectTimeout:3000}); break; } catch(e){ await sleep(700);} }
  if (!b) { console.log('NO DEVTOOLS'); proc.kill('SIGKILL'); blocker.close(); process.exit(1); }
  let p = null;
  for (let i=0;i<60;i++){ const pages = await b.pages(); p = pages.find(x=>/index\.html/.test(x.url())); if (p) break; await sleep(1000); }
  if (!p) { console.log('NO PAGE after wait'); proc.kill('SIGKILL'); blocker.close(); process.exit(1); }
  await p.bringToFront(); await sleep(2500);
  const r = await p.evaluate(() => {
    const bar = document.getElementById('store-bar');
    const t = document.getElementById('store-text');
    const rect = bar ? bar.getBoundingClientRect() : null;
    return { url: location.href, hidden: bar ? bar.hidden : null, text: t ? t.textContent.slice(0,90) : null,
      box: rect ? [Math.round(rect.width), Math.round(rect.height)] : null, lang: document.documentElement.lang };
  });
  console.log('nostore page:', JSON.stringify(r));
  await p.screenshot({ path: '/downloads/nostore-banner.png' });
  await b.disconnect();
  await sleep(300);
  proc.kill('SIGTERM'); await sleep(2000); try{proc.kill('SIGKILL');}catch(e){}
  blocker.close();
  // the log line
  const logs = [];
  (function walk(d){ for (const f of fs.readdirSync(d)) { const fp = d + '/' + f; const st = fs.statSync(fp); if (st.isDirectory()) walk(fp); else if (/\.log$/.test(f)) logs.push(fp); } })(UD);
  for (const f of logs) {
    const lines = fs.readFileSync(f, 'utf8').split('\n').filter(l => /WARN|port/.test(l));
    if (lines.length) console.log(f, '::', lines.slice(-3).join(' || '));
  }
  process.exit(0);
})();
