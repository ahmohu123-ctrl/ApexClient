const net = require('net');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const blocker = net.createServer(s => s.end());
  await new Promise((res, rej) => blocker.listen(47823, '127.0.0.1', res).on('error', rej));
  console.log('blocker holding 47823');
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9222', '--no-sandbox', '--user-data-dir=/tmp/apex-ud-test2'],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore','pipe','pipe'] });
  let log=''; proc.stdout.on('data',d=>log+=d); proc.stderr.on('data',d=>log+=d);
  await sleep(20000);
  let b=null;
  try { b = await puppeteer.connect({browserURL:'http://127.0.0.1:9222',defaultViewport:null}); } catch(e) {}
  let pages = [];
  if (b) { pages = (await b.pages()).map(p=>p.url()); await b.disconnect(); }
  console.log('after 20s with the port taken: electron alive =', proc.exitCode === null, 'pages =', JSON.stringify(pages));
  console.log('log tail:', log.split('\n').filter(l=>/port|WARN|listen|EADDR/.test(l)).slice(-3).join(' | '));
  proc.kill('SIGKILL'); blocker.close();
  await sleep(500);
})();
