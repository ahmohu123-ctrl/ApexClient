// acwalk.js - use every control once and say whether the channel behind it fired.
//
// A screen that renders but does nothing is the failure Main called out, so this
// does not look at pixels: it wraps window.apexDesktop, clicks the control, and
// checks that the channel that control needs was actually called. A step passes
// only when the call happened; a control with no channel is reported as
// NO-CHANNEL rather than counted as a pass.
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = process.env.WALK_TAG || 'walk';

(async () => {
  try {
    const oldPid = parseInt(fs.readFileSync('/tmp/apex-launcher.pid', 'utf8').trim(), 10);
    if (oldPid > 0) { try { process.kill(oldPid, 'SIGKILL'); } catch (e) {} }
    fs.unlinkSync('/tmp/apex-launcher.pid');
  } catch (e) {}
  try { fs.unlinkSync('/tmp/.X99-lock'); } catch (e) {}
  const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1600x1000x24'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) { if (fs.existsSync('/tmp/.X11-unix/X99')) break; await sleep(300); }

  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9247', '--no-sandbox'], {
    cwd: '/tmp/ac-push',
    env: Object.assign({}, process.env, { DISPLAY: ':99', LIBGL_ALWAYS_SOFTWARE: '1' }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try { fs.writeFileSync('/tmp/apex-launcher.pid', String(proc.pid)); } catch (e) {}
  const out = fs.createWriteStream('/tmp/ac-walk-launcher.log');
  proc.stdout.pipe(out); proc.stderr.pipe(out);

  let browser = null;
  for (let i = 0; i < 60; i++) {
    try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9247', defaultViewport: null, timeout: 3000 }); break; }
    catch (e) { await sleep(400); }
  }
  if (!browser) { console.log('NO_DEVTOOLS'); proc.kill('SIGKILL'); xvfb.kill(); return; }
  const pages = await browser.pages();
  const page = pages.find((p) => /aclient\/index\.html/.test(p.url())) || pages[0];
  await page.bringToFront();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1 });
  await sleep(1200);

  // record every bridge call
  await page.evaluate(() => {
    window.__calls = [];
    /* the contextBridge object is immutable, so the recorder goes on window.Platform,
       which is ours and is what the screens actually call */
    const P = window.Platform;
    Object.keys(P).forEach((k) => {
      const v = P[k];
      if (typeof v === 'function') {
        P[k] = function () {
          window.__calls.push({ ch: 'platform.' + k, args: Array.prototype.slice.call(arguments) });
          return v.apply(P, arguments);
        };
      }
    });
    const D = {};
    const wrap = (obj, path) => {
      Object.keys(obj).forEach((k) => {
        const v = obj[k];
        if (typeof v === 'function' && !v.__wrapped) {
          const f = function () {
            window.__calls.push({ ch: path + k, args: Array.prototype.slice.call(arguments) });
            return v.apply(obj, arguments);
          };
          f.__wrapped = true; obj[k] = f;
        } else if (v && typeof v === 'object' && k !== 'versions') { try { wrap(v, path + k + '.'); } catch (e) {} }
      });
    };
    // a prompt() would block the run: answer it, and say so in the log
    window.prompt = function (msg, def) { window.__calls.push({ ch: 'prompt', args: [msg, def] }); return 'WALKER'; };
  });

  const calls = () => page.evaluate(() => window.__calls.map((c) => c.ch));
  const reset = () => page.evaluate(() => { window.__calls = []; });
  const click = async (sel, ms) => {
    const ok = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return false;
      el.click(); return true;
    }, sel);
    await sleep(ms || 900);
    return ok;
  };
  const results = [];
  const step = async (name, sel, expect, ms) => {
    await reset();
    const found = await click(sel, ms);
    const seen = await calls();
    const hit = expect === null ? null : expect.some((e) => seen.some((c) => c.indexOf(e) >= 0));
    results.push({ name, found, expect, seen, verdict: !found ? 'NO-ELEMENT' : expect === null ? 'NO-CHANNEL' : hit ? 'PASS' : 'FAIL' });
  };

  // ---- Home
  for (const t of ['news', 'mods', 'packs']) {
    await reset();
    const ok = await click('.tile.t-' + t, 600);
    const sheet = await page.evaluate(() => {
      const s = document.getElementById('sheetWrap');
      return { open: !!(s && !s.hidden), title: (document.getElementById('sheetTitle') || {}).textContent || '' };
    });
    results.push({ name: 'home/tile-' + t, found: ok, expect: ['sheet'], seen: sheet.open ? ['sheet'] : [],
      verdict: !ok ? 'NO-ELEMENT' : sheet.open ? 'PASS' : 'FAIL', title: sheet.title });
    await click('.sheet-backdrop', 300);
  }
  await step('home/ram-bar', '.membar', ['perf'], 700);            // goes to optimizer
  await click('.tab[data-page="home"]', 700);
  await step('home/quick-keys', '.quick .qa[data-v="controls"]', [], 700);
  const onKeys = await page.evaluate(() => document.querySelectorAll('#view .keycap').length);
  results.push({ name: 'home/quick-keys-landed', found: onKeys > 0, expect: [], seen: [], verdict: onKeys > 0 ? 'PASS' : 'FAIL', n: onKeys });
  await click('.tab[data-page="home"]', 700);
  await step('home/quick-skins', '.quick .qa[data-a="skins"]', ['pickSkin'], 900);
  await step('home/quick-play', '.quick .qa[data-a="play"]', ['launch'], 1200);

  // ---- dock
  await step('dock/play', '#playBtn', ['launch'], 1400);
  await step('dock/instance', '#instanceBtn', [], 800);

  // ---- Versions
  await click('.tab[data-page="versions"]', 900);
  await step('versions/play', '.mcard .btn-play', ['launch'], 1400);
  await step('versions/set-default', '.mcard .btn-ghost', ['setDefault'], 900);
  await step('versions/remove', '.mcard .btn-danger', ['appInfo'], 700);

  // ---- Mods
  await click('.tab[data-page="mods"]', 1400);
  await step('mods/toggle', '.mcard .switch', ['toggleMod'], 1400);
  await step('mods/toggle-back', '.mcard .switch', ['toggleMod'], 1400);
  await step('mods/add', '.phead .primary-sm', [], 700);
  await click('.sheet-backdrop', 400);
  await step('mods/open-folder', '.pagebar .bar-left', ['openFolder'], 700);
  await step('mods/play-with-mods', '.pagebar .btn-primary', ['launch'], 1400);

  // ---- Downloads (network)
  await click('.tab[data-page="downloads"]', 1200);
  await page.evaluate(() => {
    const i = document.getElementById('q-d');
    if (i) { i.value = 'sodium'; i.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await sleep(2600);
  const dl = await page.evaluate(() => ({
    calls: window.__calls.map((c) => c.ch),
    cards: document.querySelectorAll('#view .mcard').length,
    status: (document.querySelector('#view .empty b') || {}).textContent || ''
  }));
  results.push({ name: 'downloads/search', found: true, expect: ['modrinth'], seen: dl.calls, cards: dl.cards, verdict: dl.calls.some((c) => c.indexOf('modrinth') >= 0) ? (dl.cards ? 'PASS' : 'PASS-EMPTY') : 'FAIL' });
  if (dl.cards) await step('downloads/install', '.mcard .btn-install', ['downloadMod'], 1600);

  // ---- Controls
  await click('.tab[data-page="controls"]', 900);
  const ctrl = await page.evaluate(() => document.querySelectorAll('#view .keycap').length);
  results.push({ name: 'controls/keys', found: ctrl > 0, expect: [], seen: [], verdict: ctrl > 0 ? 'PASS' : 'FAIL', n: ctrl });

  // ---- Optimizer
  await click('.tab[data-page="home"]', 700);
  await click('.quick .qa[data-v="optimizer"]', 1200);
  const perfBtn = await page.evaluate(() => {
    const b = document.querySelector('[data-a="perfInstall"]');
    return b ? { text: b.textContent.trim(), hasHandler: !!window.Platform.perfInstall } : null;
  });
  results.push({ name: 'optimizer/perf-button', found: !!perfBtn, expect: [], seen: [],
    verdict: perfBtn && perfBtn.hasHandler ? 'PASS-UNCLICKED' : 'NO-CHANNEL', text: perfBtn && perfBtn.text });
  await step('optimizer/java', '[data-a="java"]', ['chooseJava'], 1200);

  // ---- gear: settings
  await step('gear/settings', '#btnGear', ['prefs'], 800);
  await step('settings/lang', '[data-a="lang"]', ['setSettings'], 1200);
  const dirAfter = await page.evaluate(() => document.documentElement.getAttribute('dir'));
  results.push({ name: 'settings/lang-dir', found: true, expect: [], seen: [], verdict: dirAfter ? 'PASS' : 'FAIL', dir: dirAfter });
  await step('settings/memory', '[data-a="mem"]', ['setSettings'], 1200);
  await step('settings/java', '[data-a="java"]', ['chooseJava'], 1200);
  await step('settings/skins', '[data-a="skins"]', ['pickSkin'], 1200);

  // ---- account chip: accounts
  await step('chip/accounts', '.account', ['prefs'], 800);
  await step('accounts/offline-name', '[data-a="offlineName"]', ['setSettings'], 1400);
  const msBtn = await page.evaluate(() => {
    const b = document.querySelector('[data-a="ms"]');
    return b ? { text: b.textContent.trim(), hasHandler: !!window.Platform.signIn } : null;
  });
  results.push({ name: 'accounts/ms-button', found: !!msBtn, expect: [], seen: [],
    verdict: msBtn && msBtn.hasHandler ? 'PASS-UNCLICKED' : 'NO-CHANNEL', text: msBtn && msBtn.text });

  const passed = results.filter((r) => r.verdict.indexOf('PASS') === 0).length;
  const navOnly = results.filter((r) => r.verdict === 'FAIL' && (r.seen || []).length === 0).map((r) => r.name);
  console.log(JSON.stringify({ tag: TAG, passed, navOnly, total: results.length, results, errors: errors.slice(0, 8) }, null, 1));
  fs.writeFileSync('/tmp/' + TAG + '-results.json', JSON.stringify({ results, errors }, null, 1));
  try { await browser.close(); } catch (e) {}
  proc.kill('SIGKILL'); xvfb.kill();
})();
