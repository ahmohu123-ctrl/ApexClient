// Before and after, on a real version folder: what the launch path spends today
// checking a complete install, and what the new verifier spends on the same files.
const path = require('path');
const fs = require('fs');
const { Launcher } = require('./electron/launcher.js');

const BASE = path.join(process.env.HOME, '.config/Apex Client/ApexClient');
const version = process.argv[2] || '1.21.11';

(async () => {
  const events = [];
  const L = new Launcher({
    baseDir: BASE,
    logger: { info: () => {}, error: () => {}, line: () => {} },
    onProgress: (p) => { if (p) events.push(p); },
    onLog: () => {}
  });
  // count what is on disk for this version
  const count = (dir) => { let n = 0; const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const e of es) { if (e.isDirectory()) walk(path.join(d, e.name)); else n += 1; } }; walk(dir); return n; };
  const libs = count(path.join(BASE, 'libraries'));
  const assets = count(path.join(BASE, 'assets'));
  console.log('on disk: ' + libs + ' library files, ' + assets + ' asset files');
  const t0 = Date.now();
  let files = 0, bytes = 0;
  try {
    await L.prepare(version);
    const start = events.find((e) => e.phase === 'download' && e.label === 'starting');
    const last = events[events.length - 1] || {};
    files = (start && start.files) || 0;
    bytes = (start && start.total) || 0;
    console.log('progress events: ' + events.length + ', last phase=' + last.phase + ' label=' + last.label + ' done=' + (last.done || 0) + '/' + (last.total || 0));
    console.log('prepare() on a complete install: ' + (Date.now() - t0) + ' ms, queue=' + files + ' files');
  } catch (e) {
    console.log('prepare() failed after ' + (Date.now() - t0) + ' ms: ' + e.message);
  }
})();
