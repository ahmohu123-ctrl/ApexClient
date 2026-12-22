// Record the real launcher window for ~7s as JPEG frames, then ffmpeg turns them
// into the mp4. The frames come from the page itself, so what is recorded is what
// the window shows, animations included.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let browser = null;
  for (let i = 0; i < 40; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9246', defaultViewport: null, timeout: 2000 }); break; } catch (e) { await sleep(400); } }
  if (!browser) {
    // the app was started without a debugging port; connect to the one we open now
    console.log('NO_BROWSER'); return;
  }
  const pages = await browser.pages();
  const page = pages.find((p) => /index\.html/.test(p.url()) && !/aclient/.test(p.url())) || pages[0];
  await page.bringToFront(); await sleep(1500);
  const dir = '/tmp/recnight';
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const client = await page.createCDPSession();
  let n = 0;
  client.on('Page.screencastFrame', async (f) => {
    try { fs.writeFileSync(dir + '/f' + String(n++).padStart(4, '0') + '.jpg', Buffer.from(f.data, 'base64')); } catch (e) {}
    try { await client.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {}
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
  await sleep(7200);
  await client.send('Page.stopScreencast');
  console.log('FRAMES ' + n);
  try { browser.disconnect(); } catch (e) {}
})();
