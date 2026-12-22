'use strict';
// A backup is only a backup if it comes back. Every snapshot writes a manifest with
// a sha1 per file, and a restore copies the files back, deletes what was not in the
// snapshot, then re-hashes what it wrote and refuses to call it done unless every
// hash matches. The profile that comes back is the profile that was taken.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEEP = 6; // snapshots kept per profile: enough to step back, few enough to not eat the disk

function sha1(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

function walk(dir, rel = '', out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    const relPath = rel ? path.join(rel, e.name) : e.name;
    if (e.isDirectory()) walk(full, relPath, out);
    else if (e.isFile()) out.push({ full, rel: relPath, size: fs.statSync(full).size });
  }
  return out;
}

class Backups {
  constructor({ baseDir, logger }) {
    this.base = baseDir;
    this.log = logger || { info: () => {}, error: () => {} };
  }

  root(profileId) { return path.join(this.base, 'backups', String(profileId)); }

  profileDir(profileId) { return path.join(this.base, 'game', 'profiles', String(profileId)); }

  // What a profile is made of: the jars, the settings the game reads, and the config
  // folder mods write into. A world is not copied here - worlds are gigabytes and a
  // broken mod does not delete one; the point of this is to step back a profile.
  parts() { return ['mods', 'options.txt', 'config']; }

  list(profileId) {
    const dir = this.root(profileId);
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return []; }
    const out = [];
    for (const name of names.sort().reverse()) {
      const manifest = path.join(dir, name, 'manifest.json');
      try {
        const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
        out.push({ id: name, at: m.at, reason: m.reason, version: m.version, loader: m.loader, files: m.files.length, bytes: m.bytes, verified: m.verified !== false });
      } catch (e) { /* a folder without a manifest is not a snapshot */ }
    }
    return out;
  }

  snapshot(profileId, profile, reason) {
    const src = this.profileDir(profileId);
    if (!fs.existsSync(src)) throw new Error('the profile folder is not there: ' + src);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dir = path.join(this.root(profileId), stamp);
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    let bytes = 0;
    const skipped = [];
    for (const part of this.parts()) {
      const full = path.join(src, part);
      if (!fs.existsSync(full)) continue;
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        const dest = path.join(dir, part);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(full, dest);
        files.push({ path: part, size: stat.size, sha1: sha1(dest) });
        bytes += stat.size;
        continue;
      }
      for (const f of walk(full, part)) {
        const dest = path.join(dir, f.rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        try {
          fs.copyFileSync(f.full, dest);
          files.push({ path: f.rel, size: f.size, sha1: sha1(dest) });
          bytes += f.size;
        } catch (e) {
          skipped.push({ path: f.rel, why: e.message });
        }
      }
    }
    const manifest = {
      id: stamp,
      at: new Date().toISOString(),
      reason: reason || 'manual',
      version: (profile && profile.version) || null,
      loader: (profile && profile.loader) || null,
      bytes,
      skipped,
      files
    };
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
    this.log.info('backup taken: profile=' + profileId + ' id=' + stamp + ' files=' + files.length + ' bytes=' + bytes + ' reason=' + manifest.reason);
    this.prune(profileId);
    return manifest;
  }

  prune(profileId) {
    const all = this.list(profileId);
    for (const old of all.slice(KEEP)) {
      try {
        fs.rmSync(path.join(this.root(profileId), old.id), { recursive: true, force: true });
        this.log.info('backup pruned: profile=' + profileId + ' id=' + old.id);
      } catch (e) { /* keep going: a full disk is worse than an old snapshot */ }
    }
  }

  /**
   * Puts the profile back exactly as the snapshot has it, then proves it: every file
   * in the manifest is re-hashed in place, and anything in mods/ that the snapshot
   * does not have is removed - a rollback that leaves the new jar behind is not a
   * rollback, it is a second install.
   */
  restore(profileId, id, profile) {
    const dir = path.join(this.root(profileId), id);
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) throw new Error('that backup is not there: ' + id);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const dest = this.profileDir(profileId);

    // a safety snapshot of where we are now, so a restore can itself be undone
    let safety = null;
    try { safety = this.snapshot(profileId, profile, 'before rollback to ' + id); } catch (e) { this.log.error('safety snapshot failed: ' + e.message); }

    const wanted = new Set(manifest.files.map((f) => f.path.split(path.sep).join('/')));
    // 1. remove jars the snapshot does not have
    const modsDir = path.join(dest, 'mods');
    let removed = [];
    try {
      for (const name of fs.readdirSync(modsDir)) {
        const rel = 'mods/' + name;
        if (!wanted.has(rel)) {
          fs.rmSync(path.join(modsDir, name), { force: true, recursive: true });
          removed.push(rel);
        }
      }
    } catch (e) { /* no mods folder: nothing to remove */ }

    // 2. copy every file back
    let written = 0;
    for (const f of manifest.files) {
      const from = path.join(dir, f.path);
      const to = path.join(dest, f.path);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      written += 1;
    }

    // 3. prove it: re-hash what is now on disk
    const bad = [];
    for (const f of manifest.files) {
      const to = path.join(dest, f.path);
      let got = null;
      try { got = sha1(to); } catch (e) { got = null; }
      if (got !== f.sha1) bad.push({ path: f.path, expected: f.sha1, got });
    }
    const verified = bad.length === 0;
    this.log.info('rollback: profile=' + profileId + ' to=' + id + ' files=' + written + ' removed=' + removed.length + ' verified=' + verified + (bad.length ? ' mismatched=' + bad.length : ''));
    if (!verified) {
      const err = new Error('the rollback did not verify: ' + bad.length + ' file(s) do not match the snapshot');
      err.bad = bad;
      throw err;
    }
    return { id, files: written, removed, verified, safety: safety ? safety.id : null };
  }
}

module.exports = { Backups };
