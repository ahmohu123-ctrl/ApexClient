const net = require('net');
const { spawn, execSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const blocker = net.createServer(s => s.end());
  await new Promise((res, rej) => blocker.listen(47823, '127.0.0.1', res).on('error', rej));
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9222', '--no-sandbox', '--user-data-dir=/tmp/apex-ud-test2'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore','pipe','pipe'] });
  let log=''; proc.stdout.on('data',d=>log+=d); proc.stderr.on('data',d=>log+=d);
  await sleep(18000);
  let wins = '';
  try { wins = execSync('DISPLAY=:99 wmctrl -l').toString(); } catch(e) { wins = 'wmctrl failed'; }
  console.log('windows while the port is taken:', JSON.stringify(wins.trim()));
  console.log('electron alive:', proc.exitCode === null);
  // release the port, then press the default button (Retry) on the dialog
  await new Promise(r => blocker.close(r));
  console.log('port released');
  try { execSync('DISPLAY=:99 xdotool search --name "Apex Client" windowactivate --sync key Return', {timeout: 8000}); } catch(e) { console.log('xdotool:', e.message.slice(0,80)); }
  await sleep(6000);
  let b=null;
  try { b = await puppeteer.connect({browserURL:'http://127.0.0.1:9222',defaultViewport:null,connectTimeout:5000}); } catch(e) { console.log('connect failed', e.message.slice(0,60)); }
  if (b) { const pages = await b.pages(); console.log('pages after Retry:', JSON.stringify(pages.map(p=>p.url()))); await b.disconnect(); }
  console.log('log:', log.split('\n').filter(l=>/port|WARN|listen|EADDR/.test(l)).slice(-3).join(' | '));
  proc.kill('SIGKILL');
  await sleep(300);
  process.exit(0);
})();
