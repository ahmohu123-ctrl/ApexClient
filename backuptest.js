// A backup that cannot be restored is not a backup: this takes a snapshot of a real
// profile folder, breaks the profile the way a bad mod would, rolls it back, and
// then compares the folder to the snapshot file by file, hash by hash.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { Backups } = require('./electron/backup.js');

const sha1 = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const listFiles = (dir, rel = '', out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? path.join(rel, e.name) : e.name;
    if (e.isDirectory()) listFiles(path.join(dir, e.name), r, out);
    else out.push(r);
  }
  return out.sort();
};

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-backup-'));
const profile = { id: 'p1', name: 'PvP', version: '1.21.11', loader: 'fabric' };
const dir = path.join(base, 'game', 'profiles', profile.id);
fs.mkdirSync(path.join(dir, 'mods'), { recursive: true });
fs.mkdirSync(path.join(dir, 'config'), { recursive: true });
fs.writeFileSync(path.join(dir, 'mods', 'sodium.jar'), 'sodium-bytes');
fs.writeFileSync(path.join(dir, 'mods', 'lithium.jar'), 'lithium-bytes');
fs.writeFileSync(path.join(dir, 'options.txt'), 'fov:0.5\nguiScale:3\n');
fs.writeFileSync(path.join(dir, 'config', 'sodium-options.json'), '{"quality":2}');
const before = {};
for (const f of listFiles(dir)) before[f] = sha1(path.join(dir, f));

const log = { info: (m) => console.log('  log: ' + m), error: (m) => console.log('  err: ' + m) };
const B = new Backups({ baseDir: base, logger: log });
const snap = B.snapshot(profile.id, profile, 'before installing a mod that broke it');
console.log('snapshot files=' + snap.files.length + ' bytes=' + snap.bytes);

// the damage a bad install does: a new jar, a jar removed by a bad update, settings changed
fs.writeFileSync(path.join(dir, 'mods', 'broken-mod.jar'), 'broken-bytes');
fs.rmSync(path.join(dir, 'mods', 'lithium.jar'));
fs.writeFileSync(path.join(dir, 'options.txt'), 'fov:0.2\nguiScale:1\n');
fs.writeFileSync(path.join(dir, 'config', 'sodium-options.json'), '{"quality":0}');
const broken = listFiles(dir);
console.log('after the change: ' + broken.join(', '));

const out = B.restore(profile.id, snap.id, profile);
const after = {};
for (const f of listFiles(dir)) after[f] = sha1(path.join(dir, f));

const same = JSON.stringify(before) === JSON.stringify(after);
const details = [];
for (const f of Object.keys(before)) if (after[f] !== before[f]) details.push('differs: ' + f);
for (const f of Object.keys(after)) if (!(f in before)) details.push('left behind: ' + f);
console.log('restore reported: files=' + out.files + ' removed=' + JSON.stringify(out.removed) + ' verified=' + out.verified);
console.log('folder matches the snapshot exactly: ' + same + (details.length ? ' -> ' + details.join('; ') : ''));
console.log(same && out.verified ? 'PASS rollback put the profile back exactly as it was' : 'FAIL rollback did not restore the profile');
fs.rmSync(base, { recursive: true, force: true });
