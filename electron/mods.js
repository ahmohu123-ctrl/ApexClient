'use strict';
// Modrinth: real search, real downloads into the version's mods folder, and the
// installed list read back from the jars on disk.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const https = require('https');
const yauzl = require('yauzl');
const crypto = require('crypto');
const { buildZip } = require('./zip');

const API = 'https://api.modrinth.com/v2';
const UA = 'ApexClient/1.1.0 (github.com/ahmohu123-ctrl/ApexClient)';

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        getJson(res.headers.location).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('Modrinth HTTP ' + res.statusCode)); return; }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
      // a body cut off mid-stream used to leave this promise unsettled: the card
      // stayed on "DOWNLOADING 0%" and nothing ever said why
      res.on('error', reject);
      res.on('aborted', () => reject(new Error('the connection closed before the answer finished')));
    }).on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('Modrinth did not answer within 15 seconds')));
  });
}

function download(url, dest, onBytes) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + '.part';
    const file = fs.createWriteStream(tmp);
    let settled = false;
    // A failed download used to leave <file>.part behind, and the next attempt
    // APPENDED to it: a retry wrote a second copy on top of the truncated one and
    // moved the result into mods/ as a valid-looking jar.
    const fail = (e) => {
      if (settled) return;
      settled = true;
      try { file.close(); } catch (e2) {}
      try { fs.rmSync(tmp, { force: true }); } catch (e3) {}
      reject(e);
    };
    const ok = (v) => { if (settled) return; settled = true; resolve(v); };
    const go = (target) => {
      https.get(target, { headers: { 'User-Agent': UA } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); go(res.headers.location); return; }
        if (res.statusCode !== 200) { res.resume(); fail(new Error('HTTP ' + res.statusCode)); return; }
        res.on('error', fail);
        res.on('aborted', () => fail(new Error('the download was cut off')));
        res.on('data', (c) => onBytes && onBytes(c.length));
        res.pipe(file);
        file.on('error', fail);
        file.on('finish', () => file.close(() => {
          // a locked destination must fail this one file, not the app
          try {
            try { fs.renameSync(tmp, dest); }
            catch (e) {
              try { fs.rmSync(dest, { force: true }); } catch (e2) {}
              fs.renameSync(tmp, dest);
            }
            ok(dest);
          } catch (e) {
            fail(new Error('Could not save ' + path.basename(dest) + ' (' + (e.code || e.message) + ')'));
          }
        }));
      }).on('error', fail);
    };
    go(url);
  });
}

function readEntry(zipPath, names) {
  return new Promise((resolve) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err || !zip) return resolve(null);
      let settled = false;
      const finish = (val) => { if (!settled) { settled = true; try { zip.close(); } catch (e) {} resolve(val); } };
      zip.on('entry', (entry) => {
        if (names.includes(entry.fileName)) {
          zip.openReadStream(entry, (e2, stream) => {
            if (e2 || !stream) return finish(null);
            let data = '';
            stream.setEncoding('utf8');
            stream.on('data', (c) => (data += c));
            stream.on('end', () => finish({ name: entry.fileName, text: data }));
          });
        } else {
          zip.readEntry();
        }
      });
      zip.on('end', () => finish(null));
      zip.on('error', () => finish(null));
      zip.readEntry();
    });
  });
}

async function readJarMeta(full) {
  try {
    const entry = await readEntry(full, ['fabric.mod.json', 'META-INF/mods.toml', 'mcmod.info', 'quilt.mod.json']);
    if (!entry) return null;
    if (entry.name === 'fabric.mod.json') {
      const j = JSON.parse(entry.text);
      return { id: j.id, name: j.name || j.id, version: j.version };
    }
    if (entry.name === 'META-INF/mods.toml') return parseToml(entry.text);
    if (entry.name === 'quilt.mod.json') {
      const j = JSON.parse(entry.text);
      const q = (j.quilt_loader && j.quilt_loader.metadata) || {};
      return { id: q.id, name: q.name || q.id, version: q.version };
    }
    if (entry.name === 'mcmod.info') {
      const j = JSON.parse(entry.text);
      const m = Array.isArray(j) ? j[0] : (j.modList && j.modList[0]) || j;
      return { id: m.modid, name: m.name || m.modid, version: m.version };
    }
  } catch (e) { /* unreadable jar: no metadata */ }
  return null;
}

function parseToml(text) {
  const modId = (text.match(/^\s*modId\s*=\s*["']([^"']+)["']/m) || [])[1];
  let version = (text.match(/^\s*version\s*=\s*["']([^"']+)["']/m) || [])[1];
  // Forge lets a jar carry ${file.jarVersion}; never show that template to a player
  if (version && /\$\{/.test(version)) version = undefined;
  const display = (text.match(/^\s*displayName\s*=\s*["']([^"']+)["']/m) || [])[1];
  return { id: modId, version, name: display || modId };
}

// a readable name from a file name, for jars whose metadata has no name:
// drop version and loader tokens, keep the author's casing where there is any
function tidyName(file) {
  const base = String(file || '').replace(/\.jar(\.disabled)?$/i, '');
  const keep = base.split(/[-_]/).filter((t) => t &&
    !/^v?\d+(\.\d+)*([+-].*)?$/i.test(t) &&
    !/^(fabric|forge|neoforge|quilt|mc|release|sources|dev|all)$/i.test(t));
  const name = (keep.length ? keep : [base]).join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
  return name || base;
}

// the version a jar name carries, for jars whose metadata has none
function versionFromName(file) {
  const m = String(file || '').match(/-(\d+\.\d+(?:\.\d+)?(?:[+-][A-Za-z0-9._-]+)?)\.jar/i);
  return m ? m[1] : null;
}

// Versions are compared piece by piece, numerically where both pieces are numbers,
// so 8.2.0 beats 6.0.1 and 0.8.15 sits below 8.2.0.
function compareVersions(a, b) {
  const pa = String(a).split(/[.+-]/).map((x) => x.trim());
  const pb = String(b).split(/[.+-]/).map((x) => x.trim());
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const x = pa[i] || '0';
    const y = pb[i] || '0';
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) {
      if (nx !== ny) return nx < ny ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

class Mods {
  constructor(opts) {
    this.baseDir = opts.baseDir;
    this.onProgress = opts.onProgress || (() => {});
    this.onLog = opts.onLog || (() => {});
    this.iconCache = new Map();
  }

  // Real Modrinth icon for a mod, looked up by its id/slug, then by name.
  async iconFor(id, name) {
    const key = id || name;
    if (!key) return null;
    if (this.iconCache.has(key)) return this.iconCache.get(key);
    let icon = null;
    try {
      const project = await getJson(API + '/project/' + encodeURIComponent(key));
      icon = project && project.icon_url ? project.icon_url : null;
    } catch (e) { icon = null; }
    if (!icon && name) {
      try {
        const res = await getJson(API + '/search?query=' + encodeURIComponent(name) + '&limit=1');
        icon = res && res.hits && res.hits[0] ? res.hits[0].icon_url : null;
      } catch (e) { icon = null; }
    }
    this.iconCache.set(key, icon);
    return icon;
  }

  // Mods that ship with the launcher (assets/mods/index.json): for a matching
  // profile the jar is copied in, and an existing copy is replaced when its sha1
  // no longer matches the bundled one, so a new build actually lands. Older
  // apexmenu jars are removed so a profile never holds two copies, a jar the
  // user disabled stays disabled, and a missing jar never blocks the game.
  assetsRoot() {
    const packed = process.resourcesPath ? path.join(process.resourcesPath, 'assets') : null;
    const dev = path.join(__dirname, '..', 'assets');
    const ok = (dir) => { try { return !!dir && fs.existsSync(path.join(dir, 'mods', 'index.json')); } catch (e) { return false; } };
    if (ok(packed)) return packed;
    if (ok(dev)) return dev;
    return packed || dev;
  }

  bundledIndex() {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.assetsRoot(), 'mods', 'index.json'), 'utf8'));
    } catch (e) {
      // An unreadable index is not the same as "this version has no build": the
      // screen used to say there was no build for him when the file could not be
      // parsed, which is a different and misleading answer.
      this.indexError = (e && e.message) ? e.message : String(e);
      this.onLog('BUNDLED index could not be read: ' + this.indexError);
      return null;
    }
  }

  async ensureBundledMods(gameVersion, loader, profileId) {
    const out = { added: [], replaced: [], moved: [], skipped: [] };
    const index = this.bundledIndex();
    if (!index) {
      out.error = 'The list of mods that ship with the launcher could not be read (' + this.indexError + '), so APEX Menu was not installed.';
      out.skipped.push(out.error);
      return out;
    }
    const entry = index[String(gameVersion)] && index[String(gameVersion)][(loader || 'fabric')];
    if (!entry || !entry.file) {
      // no build for this version: the log line is not enough, the window has to
      // say it, so the caller gets the gap as data and the versions that do work
      const want = String(gameVersion);
      const ld = (loader && loader !== 'vanilla') ? loader : 'fabric';
      const available = Object.keys(index)
        .filter((v) => index[v] && index[v][ld] && index[v][ld].file)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      out.missing = { version: want, loader: ld, available };
      this.onLog('BUNDLED apexmenu: no entry for ' + want + ' / ' + ld + ' - builds exist for ' + (available.join(', ') || 'none'));
      return out;
    }
    let buf = null;
    try {
      const src0 = path.join(this.assetsRoot(), 'mods', entry.file);
      const st = fs.statSync(src0);
      this.onLog('BUNDLED apexmenu present=true size=' + st.size + ' path=' + src0);
      buf = fs.readFileSync(src0);
      if (entry.sha1) {
        const got = crypto.createHash('sha1').update(buf).digest('hex');
        if (got !== entry.sha1) throw new Error('sha1 mismatch (' + got.slice(0, 8) + ')');
      }
    } catch (e) {
      this.onLog('BUNDLED apexmenu present=false error=' + e.message + ' root=' + this.assetsRoot());
      out.skipped.push(entry.file + ': ' + (e && e.message ? e.message : e));
      return out;
    }
    const dir = this.modsDir(gameVersion, profileId);
    try { await fsp.mkdir(dir, { recursive: true }); } catch (e) { /* reported below */ }
    // Sweep stale APEX Menu jars FIRST, before any early return. A profile that
    // already had the new jar (or a disabled copy) returned early and kept the old
    // one beside it, so the mod list showed two APEX Menu rows - the 1.1.0 one and
    // the current one - and the settings screen's version line could read either.
    try {
      for (const f of await fsp.readdir(dir)) {
        if (!/^apexmenu.*\.jar$/i.test(f)) continue;
        if (f === entry.file) continue;
        try {
          const to = await this.stashFile(dir, f);
          out.moved.push({ file: f, to });
          this.onLog('MOVED stale ' + f + ' -> ' + to);
        } catch (e) {
          this.onLog('MOVED stale ' + f + ' result=error:' + (e && e.message ? e.message : e) + ' (left in place)');
        }
      }
    } catch (e) { /* listing is best effort */ }
    const target = path.join(dir, entry.file);
    const disabled = target + '.disabled';
    try {
      if (fs.existsSync(disabled)) {
        out.skipped.push(entry.file + ' (disabled by the user)');
        this.onLog('BUNDLED apexmenu: ' + entry.file + ' is disabled in this profile - left as it is');
        return out;
      }
      let current = null;
      if (fs.existsSync(target)) current = crypto.createHash('sha1').update(fs.readFileSync(target)).digest('hex');
      if (current === entry.sha1) {
        out.skipped.push(entry.file + ' (up to date)');
        this.onLog('BUNDLED apexmenu up to date: ' + entry.file + ' sha1=' + String(entry.sha1).slice(0, 8));
      } else if (current) {
        fs.writeFileSync(target, buf);
        out.replaced.push(entry.file);
        this.onLog('REPLACED ' + target + ' old=' + current.slice(0, 8) + ' new=' + String(entry.sha1).slice(0, 8) + ' size=' + buf.length);
      } else {
        fs.writeFileSync(target, buf);
        out.added.push(entry.file);
        this.onLog('COPIED to=' + target + ' result=ok size=' + buf.length);
      }
    } catch (e) {
      this.onLog('COPIED to=' + target + ' result=error:' + (e && e.message ? e.message : e));
      out.skipped.push(entry.file + ': ' + (e && e.message ? e.message : e));
      return out;
    }
    // a profile must never carry two APEX Menu jars: the older one is moved to
    // mods-disabled, never deleted, and the move is reported so it is not silent
    try {
      for (const f of await fsp.readdir(dir)) {
        if (!/^apexmenu.*\.jar$/i.test(f)) continue;
        if (f === entry.file) continue;
        try {
          const to = await this.stashFile(dir, f);
          out.moved.push({ file: f, to });
          this.onLog('MOVED stale ' + f + ' -> ' + to);
        } catch (e) {
          this.onLog('MOVED stale ' + f + ' result=error:' + (e && e.message ? e.message : e) + ' (left in place)');
        }
      }
    } catch (e) { /* listing is best effort */ }
    return out;
  }

  // A jar the launcher does not want in the mods folder is never deleted: it is
  // moved to <profile>/mods-disabled, which the game does not read, and the
  // path is logged so the user can put it back whenever they like.
  stashDir(dir) {
    return path.join(path.dirname(dir), 'mods-disabled');
  }

  async stashFile(dir, name) {
    const stash = this.stashDir(dir);
    await fsp.mkdir(stash, { recursive: true });
    let target = path.join(stash, name);
    if (fs.existsSync(target)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      target = path.join(stash, name.replace(/\.jar$/i, '') + '.' + stamp + '.jar');
    }
    await fsp.rename(path.join(dir, name), target);
    return target;
  }

  // A profile keeps its mods in its own folder, so a new profile starts clean
  // and never sees another profile's mods. There is no shared folder to fall
  // back to: a launch with no profile is refused, so a jar written into
  // game/mods-<version> would sit where nothing reads it. That is how a mod
  // installed before the first PLAY disappeared from both screens. Everything
  // that writes asks for a folder and gets a sentence instead.
  modsDir(gameVersion, profileId) {
    if (!profileId) {
      throw new Error('There is no profile yet, so there is no mods folder to use. Create a profile first, then try again.');
    }
    return path.join(this.baseDir, 'game', 'profiles', String(profileId), 'mods');
  }

  // The read-only callers use this one: with no profile there is nothing
  // installed yet, which is an empty answer, not a folder somewhere else.
  modsDirIfAny(gameVersion, profileId) {
    if (!profileId) return null;
    return path.join(this.baseDir, 'game', 'profiles', String(profileId), 'mods');
  }

  async search({ query = '', loader = '', gameVersion = '', category = '', sort = 'downloads', limit = 12, offset = 0, projectType = 'mod' } = {}) {
    const facets = [['project_type:' + (projectType || 'mod')]];
    if (loader && (projectType || 'mod') === 'mod') facets.push(['categories:' + loader]);
    if (gameVersion) facets.push(['versions:' + gameVersion]);
    if (category && category !== 'all') facets.push(['categories:' + category]);
    const index = { downloads: 'downloads', relevance: 'relevance', updated: 'updated', newest: 'newest', follows: 'follows' }[sort] || 'downloads';
    const url = API + '/search?query=' + encodeURIComponent(query) +
      '&facets=' + encodeURIComponent(JSON.stringify(facets)) +
      '&index=' + index + '&limit=' + limit + '&offset=' + offset;
    const data = await getJson(url);
    return {
      total: data.total_hits,
      hits: (data.hits || []).map((h) => ({
        id: h.project_id,
        slug: h.slug,
        title: h.title,
        description: h.description,
        icon: h.icon_url,
        downloads: h.downloads,
        follows: h.follows,
        author: h.author,
        categories: h.categories,
        versions: (h.versions || []).slice(-1),
        updated: h.date_modified,
        url: 'https://modrinth.com/mod/' + (h.slug || h.project_id)
      }))
    };
  }

  async tags() {
    const list = await getJson(API + '/tag/category');
    return list.filter((t) => t.project_type === 'mod').map((t) => t.name);
  }

  async versions(projectId, { loader = 'fabric', gameVersion = '' } = {}) {
    const q = [];
    if (loader) q.push('loaders=' + encodeURIComponent(JSON.stringify([loader])));
    if (gameVersion) q.push('game_versions=' + encodeURIComponent(JSON.stringify([gameVersion])));
    const url = API + '/project/' + projectId + '/version' + (q.length ? '?' + q.join('&') : '');
    return getJson(url);
  }

  // where a non-mod project belongs: the folder Minecraft itself reads
  contentDir(kind, gameVersion, profileId) {
    const folder = kind === 'resourcepack' ? 'resourcepacks' : kind === 'shader' ? 'shaderpacks' : 'modpacks';
    return path.join(path.dirname(this.modsDir(gameVersion, profileId)), folder);
  }

  async install(projectId, { loader = 'fabric', gameVersion = '', profileId = null, projectType = 'mod', onProgress } = {}) {
    // a resource pack or a shader is not a mod: Modrinth tags those versions
    // with the "minecraft" loader, and they belong in their own folder
    const kind = projectType || 'mod';
    const wantLoader = kind === 'mod' ? loader : 'minecraft';
    let versions = await this.versions(projectId, { loader: wantLoader, gameVersion });
    if (!versions || !versions.length) versions = await this.versions(projectId, { loader: wantLoader, gameVersion: '' });
    if (!versions || !versions.length) versions = await this.versions(projectId, { loader: '', gameVersion });
    if (!versions || !versions.length) {
      // "no file matches" alone leaves him with nowhere to go: the versions that
      // DO exist for this mod are the answer, so they travel with the failure
      let available = [];
      try {
        const all = await this.versions(projectId, { loader: wantLoader, gameVersion: '' });
        const seen = {};
        for (const v of (all || [])) {
          for (const gv of (v.game_versions || [])) if (!seen[gv]) { seen[gv] = 1; available.push(gv); }
        }
        available = available.slice(0, 8);
      } catch (e) { /* the message still stands without the list */ }
      const err = new Error('No file matches ' + wantLoader + ' / ' + gameVersion);
      err.code = 'no-version';
      err.available = available;
      err.loader = wantLoader;
      throw err;
    }
    const v = versions[0];
    const file = (v.files || []).find((f) => f.primary) || (v.files || [])[0];
    if (!file) throw new Error('No file in that version');
    const dir = kind === 'mod' ? this.modsDir(gameVersion, profileId) : this.contentDir(kind, gameVersion, profileId);
    // The API name is not a path: a name carrying ../ wrote outside the mods
    // folder. Keep the name, drop anything that can leave the folder.
    const safeName = path.basename(String(file.filename || '').replace(/[\\/]/g, '_')).replace(/[<>:"|?*]/g, '_') || (projectId + '.jar');
    const dest = path.join(dir, safeName);
    const total = file.size || 0;
    let done = 0;
    const started = Date.now();
    const emit = () => {
      const speed = done / Math.max(1, (Date.now() - started) / 1000);
      const payload = { phase: 'mod', label: safeName, done, total, percent: total ? (done / total) * 100 : 0, speed };
      if (onProgress) onProgress(payload);
      this.onProgress(payload);
    };
    emit();
    await download(file.url, dest, (n) => { done += n; emit(); });
    // Modrinth hands out sha1 and sha512 with every file and nothing checked them:
    // a truncated jar looked installed and crashed the game later.
    const want = file.hashes && (file.hashes.sha1 || file.hashes.sha512);
    if (want) {
      const algo = file.hashes.sha1 ? 'sha1' : 'sha512';
      const got = await new Promise((res2, rej2) => {
        const h = crypto.createHash(algo);
        const st = fs.createReadStream(dest);
        st.on('data', (d) => h.update(d));
        st.on('end', () => res2(h.digest('hex')));
        st.on('error', rej2);
      }).catch(() => null);
      if (got && got.toLowerCase() !== String(want).toLowerCase()) {
        try { fs.rmSync(dest, { force: true }); } catch (e) {}
        throw new Error('The downloaded file did not match its checksum, so it was deleted. Try again.');
      }
    }
    return { file: safeName, path: dest, version: v.version_number, project: projectId, size: done };
  }

  // Copy .jar files the user picked from their disk into the version's mods
  // folder. No network, no renaming beyond collision-safe suffixes.
  async importFiles(gameVersion, filePaths, profileId) {
    const list = Array.isArray(filePaths) ? filePaths : [];
    if (!list.length) return { imported: [], skipped: [] };
    const dir = this.modsDir(gameVersion, profileId);
    await fsp.mkdir(dir, { recursive: true });
    const imported = [];
    const skipped = [];
    for (const src of list) {
      const base = path.basename(String(src));
      if (!/\.jar$/i.test(base)) { skipped.push({ file: base, reason: 'not a .jar' }); continue; }
      try {
        const stat = await fsp.stat(src);
        if (!stat.isFile() || stat.size === 0) { skipped.push({ file: base, reason: 'empty or not a file' }); continue; }
        let name = base;
        let n = 1;
        while (fs.existsSync(path.join(dir, name))) {
          name = base.replace(/\.jar$/i, '') + '-' + n + '.jar';
          n += 1;
        }
        await fsp.copyFile(src, path.join(dir, name));
        imported.push({ file: name, size: stat.size });
      } catch (err) {
        skipped.push({ file: base, reason: err && err.message ? err.message : String(err) });
      }
    }
    return { imported, skipped, dir };
  }

  // A real, empty mod project on disk: a manifest the game loaders understand
  // plus a project.json the launcher reads back.
  async create({ name, description = '', gameVersion = '', loader = 'fabric' } = {}) {
    const clean = String(name || '').trim();
    if (clean.length < 2) throw new Error('Give the project a name (at least 2 characters).');
    const id = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'new-mod';
    const dir = path.join(this.baseDir, 'projects', id);
    fs.mkdirSync(path.join(dir, 'src/main/resources'), { recursive: true });
    const project = {
      id, name: clean, description, gameVersion: gameVersion || '', loader,
      createdAt: new Date().toISOString(), type: 'local-project'
    };
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(project, null, 2));
    if (loader === 'fabric' || loader === 'quilt') {
      fs.writeFileSync(path.join(dir, 'fabric.mod.json'), JSON.stringify({
        schemaVersion: 1, id, version: '1.0.0', name: clean, description,
        authors: [], depends: { minecraft: gameVersion || '*', fabricloader: '>=0.15.0' },
        entrypoints: { main: ['com.apex.' + id.replace(/-/g, '') + '.Main'] }
      }, null, 2));
    } else {
      const toml = [
        'modLoader="javafml"',
        'loaderVersion="[47,)"',
        'license="MIT"',
        '',
        '[[mods]]',
        'modId="' + id + '"',
        'version="1.0.0"',
        'displayName="' + clean + '"',
        'description="' + String(description).replace(/"/g, "'") + '"',
        ''
      ].join('\n');
      fs.writeFileSync(path.join(dir, 'mods.toml'), toml);
    }
    return { project, dir };
  }

  async projects() {
    const dir = path.join(this.baseDir, 'projects');
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return []; }
    return names.map((n) => {
      try { return JSON.parse(fs.readFileSync(path.join(dir, n, 'project.json'), 'utf8')); } catch (e) { return null; }
    }).filter(Boolean);
  }

  async list(gameVersion, profileId) {
    const dir = this.modsDirIfAny(gameVersion, profileId);
    if (!dir) return [];
    let names = [];
    try { names = await fsp.readdir(dir); } catch { return []; }
    const jars = names.filter((n) => /\.jar(\.disabled)?$/i.test(n));
    const out = [];
    for (const file of jars) {
      const full = path.join(dir, file);
      const enabled = !/\.disabled$/i.test(file);
      let meta = null;
      try {
        const entry = await readEntry(full, ['fabric.mod.json', 'META-INF/mods.toml', 'mcmod.info', 'quilt.mod.json']);
        if (entry && entry.name === 'fabric.mod.json') {
          const j = JSON.parse(entry.text);
          meta = { id: j.id, name: j.name || j.id, version: j.version };
        } else if (entry && entry.name === 'META-INF/mods.toml') {
          meta = parseToml(entry.text);
        } else if (entry && entry.name === 'quilt.mod.json') {
          const j = JSON.parse(entry.text);
          const q = (j.quilt_loader && j.quilt_loader.metadata) || {};
          meta = { id: q.id, name: q.name || q.id, version: q.version };
        } else if (entry && entry.name === 'mcmod.info') {
          const j = JSON.parse(entry.text);
          const m = Array.isArray(j) ? j[0] : (j.modList && j.modList[0]) || j;
          meta = { id: m.modid, name: m.name || m.modid, version: m.version };
        }
      } catch (e) { meta = null; }
      out.push({
        file,
        enabled,
        icon: null,
        name: (meta && meta.name) || tidyName(file),
        id: (meta && meta.id) || null,
        version: (meta && meta.version) || versionFromName(file),
        // a jar that a virus scanner is holding, or one removed between readdir
        // and stat, used to reject the whole list: he saw an empty screen
        size: (() => { try { return fs.statSync(full).size || 0; } catch (e) { return 0; } })()
      });
    }
    // One request per mod, one after another, meant a hundred sequential round
    // trips before the list painted, and one hung connection froze it for good.
    // Six at a time, each with a timeout, and a mod without an icon is a blank
    // tile rather than a stall.
    let cursor = 0;
    const worker = async () => {
      while (cursor < out.length) {
        const item = out[cursor++];
        try { item.icon = await this.iconFor(item.id, item.name); } catch (e) { item.icon = null; }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    out.sort((a, b) => a.name.localeCompare(b.name));
    // One row per mod, not one per file. Two jars of the same mod is not a display
    // problem: whichever loads, the other can break it, and the player blames the
    // mod. The id comes from the jar's own metadata, never from the filename.
    const groups = new Map();
    for (const item of out) {
      const key = String(item.id || item.name || item.file).toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    const rows = [];
    for (const [key, items] of groups) {
      items.sort((a, b) => compareVersions(String(b.version || ''), String(a.version || '')));
      const newest = items[0];
      const enabledFiles = items.filter((i) => i.enabled);
      rows.push({
        key,
        name: newest.name,
        id: newest.id,
        version: newest.version,
        enabled: enabledFiles.length > 0,
        icon: newest.icon,
        size: items.reduce((sum, i) => sum + (i.size || 0), 0),
        count: items.length,
        files: items.map((i) => i.file),
        versions: items.map((i) => ({ version: i.version, file: i.file, enabled: i.enabled })),
        // more than one enabled copy is the state that can break a game
        duplicate: enabledFiles.length > 1,
        mixed: enabledFiles.length > 0 && enabledFiles.length < items.length
      });
    }
    rows.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return rows;
  }

  /** Every jar in the folder that belongs to one mod, whatever its filename says. */
  async filesForMod(gameVersion, modKey, profileId) {
    const rows = await this.list(gameVersion, profileId);
    const want = String(modKey || '').toLowerCase();
    const row = rows.find((r) => String(r.key) === want || String(r.id || '').toLowerCase() === want);
    if (!row) throw new Error('NotFound: no mod called ' + modKey + ' is in the folder');
    return row;
  }

  /**
   * A toggle acts on the mod, not on one file: pressing it off means the mod is
   * off, however many jars it has. The answer is read back from the folder.
   */
  async toggleMod(gameVersion, modKey, profileId, enabled) {
    const dir = this.modsDir(gameVersion, profileId);
    const row = await this.filesForMod(gameVersion, modKey, profileId);
    const moved = [];
    const failed = [];
    for (const file of row.files) {
      const from = path.join(dir, file);
      const isOff = /\.disabled$/i.test(file);
      if (enabled === !isOff) continue;                 // already where it should be
      const to = enabled ? from.replace(/\.disabled$/i, '') : from + '.disabled';
      try {
        await fsp.rename(from, to);
        moved.push(path.basename(to));
      } catch (e) {
        const code = e && (e.code === 'EPERM' || e.code === 'EBUSY' || e.code === 'EACCES') ? 'Locked' : 'RenameFailed';
        failed.push(code + ': ' + file + ' (' + ((e && e.message) || e) + ')');
      }
    }
    const after = await this.filesForMod(gameVersion, modKey, profileId).catch(() => null);
    if (failed.length) throw new Error(failed.join(' / '));
    return { key: row.key, enabled: after ? after.enabled : false, files: after ? after.files : [], moved };
  }

  /**
   * Keep the newest jar enabled and disable the older copies. Nothing is deleted:
   * a disabled jar is one rename away from coming back, a deleted one is gone.
   */
  async disableOlder(gameVersion, modKey, profileId) {
    const dir = this.modsDir(gameVersion, profileId);
    const row = await this.filesForMod(gameVersion, modKey, profileId);
    const enabled = row.versions.filter((v) => v.enabled);
    if (enabled.length < 2) return { key: row.key, disabled: [], kept: enabled.map((v) => v.file) };
    const disabled = [];
    for (const v of enabled.slice(1)) {
      const from = path.join(dir, v.file);
      const to = from + '.disabled';
      try { await fsp.rename(from, to); disabled.push(path.basename(to)); }
      catch (e) { throw new Error('RenameFailed: ' + v.file + ' (' + ((e && e.message) || e) + ')'); }
    }
    const after = await this.filesForMod(gameVersion, modKey, profileId);
    return { key: row.key, disabled, kept: after.versions.filter((v) => v.enabled).map((v) => v.file) };
  }

  // A toggle is an operation on the mods folder and nothing else: the jar is moved
  // to its disabled name or back, and the answer is what the disk says afterwards.
  // There is no index of "what the launcher installed" to fall out of step with a
  // jar the player dropped in by hand - the folder is the only truth, which is why
  // the in-game menu and this screen can never disagree.
  async toggle(gameVersion, file, profileId) {
    const dir = this.modsDir(gameVersion, profileId);
    const from = path.join(dir, file);
    if (!fs.existsSync(from)) {
      throw new Error('NotFound: ' + file + ' is not in ' + dir);
    }
    const to = /\.disabled$/i.test(file) ? from.replace(/\.disabled$/i, '') : from + '.disabled';
    if (fs.existsSync(to)) {
      throw new Error('AlreadyExists: ' + path.basename(to) + ' is already there');
    }
    try {
      await fsp.rename(from, to);
    } catch (e) {
      // the game, a virus scanner or a permission can hold a jar; the switch must
      // not move and the reason must reach the screen
      const code = e && (e.code === 'EPERM' || e.code === 'EBUSY' || e.code === 'EACCES') ? 'Locked' : 'RenameFailed';
      throw new Error(code + ': ' + ((e && e.message) || e));
    }
    // read the folder back instead of trusting the call we just made
    const stillThere = fs.existsSync(from);
    const nowThere = fs.existsSync(to);
    if (stillThere || !nowThere) {
      throw new Error('RenameFailed: after the move ' + path.basename(from) + (stillThere ? ' is still enabled' : ' is missing'));
    }
    return { file: path.basename(to), enabled: !/\.disabled$/i.test(to), dir, fromDisk: true };
  }

  async remove(gameVersion, file, profileId) {
    const dir = this.modsDir(gameVersion, profileId);
    await fsp.rm(path.join(dir, file), { force: true });
    return { removed: file };
  }

  // ---------------------------------------------- performance mod set
  // The four that carry most of the frame-rate win on Fabric, plus three
  // optional ones. Every file comes from Modrinth for this exact profile
  // version; when no build exists for it the entry says so instead of
  // pretending, and a failed download never blocks the game.
  perfManifestPath(profileId) {
    const dir = this.modsDirIfAny('', profileId);
    return dir ? path.join(dir, '.apex-perf.json') : null;
  }


  // Sodium needs OpenGL 4.5 and refuses to start below it, so the version the
  // client itself reports is what decides whether it is installed at all.
  glVersionFromLog(profileId) {
    const dirs = [];
    const mine = this.modsDirIfAny('', profileId);
    if (mine) dirs.push(path.join(path.dirname(mine), 'logs'));
    try { dirs.push(path.join(this.baseDir, 'game', 'logs')); } catch (e) {}
    for (const dir of dirs) {
      let text = null;
      try { text = fs.readFileSync(path.join(dir, 'latest.log'), 'utf8'); } catch (e) { continue; }
      const m = String(text).match(/OpenGL[^0-9\n]{0,48}(\d+)\.(\d+)/i);
      if (m) return { major: parseInt(m[1], 10), minor: parseInt(m[2], 10), raw: m[0].trim() };
    }
    return null;
  }

  glSupports(gl, needed) {
    if (!gl) return false;
    const [maj, min] = String(needed).split('.').map((n) => parseInt(n, 10));
    if (gl.major > maj) return true;
    if (gl.major < maj) return false;
    return gl.minor >= min;
  }

  readPerfManifest(profileId) {
    const p = this.perfManifestPath(profileId);
    if (!p) return {};
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return {}; }
  }

  writePerfManifest(profileId, data) {
    try {
      const p = this.perfManifestPath(profileId);
      if (!p) return;
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify(data, null, 2));
    } catch (e) { this.onLog('PERF manifest write failed: ' + (e && e.message ? e.message : e)); }
  }

  async perfStatus({ profileId } = {}) {
    const dir = this.modsDirIfAny('', profileId);
    const man = this.readPerfManifest(profileId);
    const items = PERF_PROJECTS.map((p) => {
      const rec = man[p.slug] || {};
      const installed = !!(dir && rec.file && fs.existsSync(path.join(dir, rec.file)));
      return {
        slug: p.slug, name: p.name, required: p.required, installed,
        file: installed ? rec.file : null, version: installed ? rec.version : null
      };
    });
    const required = items.filter((i) => i.required);
    return {
      items,
      dir,
      installedRequired: required.filter((i) => i.installed).length,
      requiredTotal: required.length,
      installedOptional: items.filter((i) => !i.required && i.installed).length,
      optionalTotal: items.filter((i) => !i.required).length
    };
  }

  // An exact build for the profile version wins. A build for the same minor
  // line (26.4 for 26.4.1) is the fallback, and it is labelled as such in the
  // log so a mismatch is never silent.
  async pickPerfVersion(slug, loader, gameVersion) {
    let list = [];
    try { list = await this.versions(slug, { loader, gameVersion }); } catch (e) { list = []; }
    list = (list || []).filter((v) => (v.game_versions || []).indexOf(gameVersion) !== -1);
    if (list.length) return { version: list[0], match: 'exact' };
    const minor = String(gameVersion).replace(/\.\d+$/, '');
    try { list = await this.versions(slug, { loader }); } catch (e) { list = []; }
    const same = (list || []).filter((v) => (v.game_versions || []).some((g) => g === minor || String(g).indexOf(minor + '.') === 0));
    return same.length ? { version: same[0], match: 'minor-line' } : null;
  }

  async installPerf({ gameVersion, loader = 'fabric', profileId, includeOptional = false } = {}) {
    const dir = this.modsDir('', profileId);
    await fsp.mkdir(dir, { recursive: true });
    const man = this.readPerfManifest(profileId);
    const out = { installed: [], skipped: [], failed: [], warned: [] };
    const gl = this.glVersionFromLog(profileId);
    out.gl = gl ? gl.major + '.' + gl.minor : null;
    for (const p of PERF_PROJECTS) {
      if (!p.required && !includeOptional) continue;
      // A GPU below the card's recommended OpenGL version is a warning, not a
      // block. Measured on a 3.3 context Sodium 0.9.4 still started, so leaving
      // it out silently would take a working setup away from him. He is told,
      // and it is installed anyway; if the game then will not start, the mods
      // list lets him switch Sodium off.
      if (p.glMin && !this.glSupports(gl, p.glMin)) {
        const why = gl
          ? p.name + ' asks for OpenGL ' + p.glMin + ' and this graphics card reports ' + gl.major + '.' + gl.minor +
            '. It was still installed - if the game will not start, switch ' + p.name + ' off in Mods.'
          : p.name + ' asks for OpenGL ' + p.glMin + ' and the card version is not known yet. It was installed anyway - if the game will not start, switch ' + p.name + ' off in Mods.';
        out.warned = out.warned || [];
        out.warned.push({ slug: p.slug, reason: why });
        this.onLog('PERF slug=' + p.slug + ' result=installed-with-warning gl=' + (gl ? gl.major + '.' + gl.minor : 'unknown') + ' recommends=' + p.glMin);
        if (this.onNote) this.onNote(why);
      }
      const rec = man[p.slug] || {};
      if (rec.file && fs.existsSync(path.join(dir, rec.file))) {
        out.skipped.push({ slug: p.slug, file: rec.file });
        this.onLog('PERF slug=' + p.slug + ' result=skipped file=' + rec.file);
        continue;
      }
      try {
        const picked = await this.pickPerfVersion(p.slug, loader, gameVersion);
        if (!picked) {
          out.failed.push({ slug: p.slug, reason: 'no ' + loader + ' build for ' + gameVersion });
          this.onLog('PERF slug=' + p.slug + ' result=no-build for=' + gameVersion + ' loader=' + loader);
          continue;
        }
        const v = picked.version;
        const file = (v.files || []).find((f) => f.primary) || (v.files || [])[0];
        if (!file) throw new Error('that version has no file');
        const dest = path.join(dir, file.filename);
        const staged = dest + '.incoming';
        await download(file.url, staged, null);
        // a second enabled copy of the same mod crashes the game, so the older
        // one is parked in mods-disabled first; if that move fails nothing is
        // installed at all, because deleting the user's jar is not an option
        const moved = [];
        try {
          const mine = await readJarMeta(staged);
          if (mine && mine.id) {
            for (const n of await fsp.readdir(dir)) {
              if (n === file.filename) continue;
              if (!/\.jar$/i.test(n)) continue; // a disabled copy stays, the user turned it off
              const other = await readJarMeta(path.join(dir, n));
              if (!other || !other.id || other.id !== mine.id) continue;
              const to = await this.stashFile(dir, n);
              moved.push({ file: n, to });
              this.onLog('MOVED duplicate id=' + mine.id + ' file=' + n + ' -> ' + to);
            }
          }
          if (rec.file && rec.file !== file.filename && fs.existsSync(path.join(dir, rec.file))) {
            try { const to = await this.stashFile(dir, rec.file); moved.push({ file: rec.file, to }); this.onLog('MOVED previous ' + rec.file + ' -> ' + to); } catch (e) {}
          }
          try { fs.renameSync(staged, dest); }
          catch (e) {
            try { fs.rmSync(dest, { force: true }); } catch (e2) {}
            fs.renameSync(staged, dest);
          }
        } catch (e) {
          try { fs.rmSync(staged, { force: true }); } catch (e3) {}
          throw new Error('left the existing copy alone: ' + (e && e.message ? e.message : e));
        }
        man[p.slug] = { file: file.filename, version: v.version_number, match: picked.match };
        this.writePerfManifest(profileId, man);
        out.moved = (out.moved || []).concat(moved);
        out.installed.push({ slug: p.slug, file: file.filename, version: v.version_number, match: picked.match });
        this.onLog('PERF slug=' + p.slug + ' result=installed file=' + file.filename + ' version=' + v.version_number + ' match=' + picked.match);
      } catch (e) {
        out.failed.push({ slug: p.slug, reason: e && e.message ? e.message : String(e) });
        this.onLog('PERF slug=' + p.slug + ' result=error:' + (e && e.message ? e.message : e));
      }
    }
    const status = await this.perfStatus({ profileId });
    return Object.assign({ status }, out);
  }

  // ------------------------------------------------------------- optimize
  // Writes the frame-rate settings into the profile's own options.txt and
  // keeps the previous file, so one click is always undoable.
  profileDir(profileId) {
    return path.join(this.baseDir, 'game', 'profiles', String(profileId));
  }

  async optimizeOptions(profileId) {
    const dir = this.profileDir(profileId);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'options.txt');
    const wanted = {
      graphicsMode: 'fast',
      renderDistance: '8',
      simulationDistance: '8',
      particles: 'minimal',
      enableVsync: 'false',
      maxFps: '260',
      ao: 'false',
      entityShadows: 'false',
      biomeBlendRadius: '1',
      mipmapLevels: '4',
      cloudStatus: '0',
      entityDistanceScaling: '0.5'
    };
    let backup = null;
    const lines = [];
    if (fs.existsSync(file)) {
      const before = fs.readFileSync(file, 'utf8');
      backup = file + '.apex-backup-' + new Date().toISOString().replace(/[:.]/g, '-');
      fs.writeFileSync(backup, before);
      const seen = {};
      for (const raw of before.split(/\r?\n/)) {
        if (!raw.trim()) continue;
        const i = raw.indexOf(':');
        const key = i === -1 ? raw : raw.slice(0, i);
        if (Object.prototype.hasOwnProperty.call(wanted, key)) {
          if (!seen[key]) { lines.push(key + ':' + wanted[key]); seen[key] = 1; }
          continue;
        }
        lines.push(raw);
      }
      Object.keys(wanted).forEach((k) => { if (!seen[k]) lines.push(k + ':' + wanted[k]); });
    } else {
      Object.keys(wanted).forEach((k) => lines.push(k + ':' + wanted[k]));
    }
    fs.writeFileSync(file, lines.join('\n') + '\n');
    this.onLog('OPTIMIZE options=' + file + ' keys=' + Object.keys(wanted).length + ' backup=' + (backup || 'none (file was new)'));
    return { file, backup, keys: Object.keys(wanted) };
  }

  // --------------------------------------------------------- update all mods
  // Every installed jar is identified by its own sha1 through Modrinth, so the
  // match is the real project, not a guessed name.
  async checkUpdates({ gameVersion, loader = 'fabric', profileId } = {}) {
    const dir = this.modsDirIfAny('', profileId);
    if (!dir) return { updates: [], checked: 0, dir: null, reason: 'There is no profile yet, so there is nothing installed to check.' };
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return { updates: [], checked: 0, dir }; }
    const jars = names.filter((n) => /\.jar$/i.test(n));
    const updates = [];
    let checked = 0;
    for (const jar of jars) {
      const full = path.join(dir, jar);
      try {
        const sha1 = crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex');
        checked += 1;
        let v = null;
        try { v = await getJson(API + '/version_file/' + sha1 + '?algorithm=sha1'); } catch (e) { continue; }
        if (!v || !v.project_id) continue;
        const list = await this.versions(v.project_id, { loader, gameVersion });
        const latest = (list || [])[0];
        if (!latest || latest.id === v.id) continue;
        const file = (latest.files || []).find((f) => f.primary) || (latest.files || [])[0];
        if (!file || file.filename === jar) continue;
        updates.push({
          file: jar, project: v.project_id, from: v.version_number, to: latest.version_number,
          target: file.filename, url: file.url, name: v.name || jar
        });
      } catch (e) { /* one unreadable jar must not stop the scan */ }
    }
    this.onLog('UPDATES checked=' + checked + ' newer=' + updates.length + ' profile=' + (profileId || 'none'));
    return { updates, checked, dir };
  }

  async applyUpdates({ profileId, updates } = {}) {
    const dir = this.modsDir('', profileId);
    const done = [];
    const failed = [];
    for (const u of updates || []) {
      if (!u || !u.url || !u.target) continue;
      try {
        await download(u.url, path.join(dir, u.target), null);
        if (u.target !== u.file) { try { fs.rmSync(path.join(dir, u.file), { force: true }); } catch (e) {} }
        done.push(u);
        this.onLog('UPDATED ' + u.file + ' -> ' + u.target);
      } catch (e) {
        failed.push({ file: u.file, reason: e && e.message ? e.message : String(e) });
        this.onLog('UPDATE failed ' + u.file + ': ' + (e && e.message ? e.message : e));
      }
    }
    return { done, failed };
  }

  // ------------------------------------------------------ export / import
  async exportProfile(profileId, profile, destPath) {
    const dir = this.profileDir(profileId);
    const files = [];
    const walk = (rel) => {
      const full = path.join(dir, rel);
      let entries = [];
      try { entries = fs.readdirSync(full, { withFileTypes: true }); } catch (e) { return; }
      for (const ent of entries) {
        const childRel = rel ? rel + '/' + ent.name : ent.name;
        if (ent.isDirectory()) {
          if (ent.name === 'logs' || ent.name === 'saves' || ent.name === 'screenshots' || ent.name === 'crash-reports') continue;
          walk(childRel);
        } else {
          const abs = path.join(dir, childRel);
          try {
            const st = fs.statSync(abs);
            if (st.size > 64 * 1024 * 1024) continue;
            files.push({ name: childRel, data: fs.readFileSync(abs) });
          } catch (e) { /* a locked file is skipped, not fatal */ }
        }
      }
    };
    walk('');
    const meta = { apexProfile: 1, profile: profile || { id: profileId }, exportedAt: new Date().toISOString(), files: files.length };
    files.push({ name: 'apex-profile.json', data: Buffer.from(JSON.stringify(meta, null, 2)) });
    const zip = buildZip(files);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, zip);
    this.onLog('EXPORT profile=' + profileId + ' files=' + files.length + ' bytes=' + zip.length + ' to=' + destPath);
    return { path: destPath, files: files.length, bytes: zip.length };
  }

  async importProfile(zipPath, newId) {
    const dir = this.profileDir(newId);
    fs.mkdirSync(dir, { recursive: true });
    const AdmZipLike = require('extract-zip');
    await AdmZipLike(zipPath, { dir: dir });
    let meta = null;
    try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'apex-profile.json'), 'utf8')); } catch (e) { meta = null; }
    this.onLog('IMPORT profile=' + newId + ' from=' + zipPath + ' meta=' + (meta && meta.profile ? meta.profile.name : 'none'));
    return { dir, meta };
  }
}

const PERF_PROJECTS = [
  { slug: 'sodium', name: 'Sodium', required: true, glMin: '4.5' },
  { slug: 'lithium', name: 'Lithium', required: true },
  { slug: 'ferrite-core', name: 'Ferrite Core', required: true },
  { slug: 'immediatelyfast', name: 'ImmediatelyFast', required: true },
  { slug: 'iris', name: 'Iris Shaders', required: false, glMin: '4.5' },
  { slug: 'entityculling', name: 'Entity Culling', required: false },
  { slug: 'krypton', name: 'Krypton', required: false }
];

module.exports = { Mods };
