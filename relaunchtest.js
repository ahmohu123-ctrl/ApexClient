// The launcher half, exercised on a real file: what it reads, what it refuses, and
// that it deletes the request so a relaunch cannot happen twice.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Launcher } = (() => { try { return require('./electron/launcher.js'); } catch (e) { return {}; } })();

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-relaunch-'));
  const file = path.join(dir, 'apex-relaunch.json');
  const L = Object.create(Launcher && Launcher.prototype ? Launcher.prototype : {});
  L.onLog = () => {};

  // 1. a fresh request naming a world
  fs.writeFileSync(file, JSON.stringify({ world: 'apex-verify', at: Date.now(), reason: 'install' }));
  const a = L.takeRelaunchRequest(dir);
  const gone = !fs.existsSync(file);

  // 2. the same file again: nothing left to honour
  const b = L.takeRelaunchRequest(dir);

  // 3. a stale request from a crash ten minutes ago
  fs.writeFileSync(file, JSON.stringify({ world: 'apex-verify', at: Date.now() - 600000 }));
  const c = L.takeRelaunchRequest(dir);

  // 4. a name that is not a folder
  fs.writeFileSync(file, JSON.stringify({ world: '.', at: Date.now() }));
  const d = L.takeRelaunchRequest(dir);

  console.log(JSON.stringify({ fresh: a, deleted: gone, second: b, stale: c, dotWorld: d }, null, 1));
  fs.rmSync(dir, { recursive: true, force: true });
})();
