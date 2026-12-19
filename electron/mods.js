'use strict';
// Modrinth: real search, real downloads into the version's mods folder, and the
// installed list read back from the jars on disk.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const https = require('https');
const yauzl = require('yauzl');
const crypto = require('crypto');

const API = 'https://api.modrinth.com/v2';
const UA = 'ApexClient/1.1.0 (github.com/ahmohu123-ctrl/ApexClient)';

function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }, (res) => {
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
    }).on('error', reject);
  });
}

function download(url, dest, onBytes) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + '.part';
    const file = fs.createWriteStream(tmp);
    const go = (target) => {
      https.get(target, { headers: { 'User-Agent': UA } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); go(res.headers.location); return; }
        if (res.statusCode !== 200) { res.resume(); file.close(); fs.rmSync(tmp, { force: true }); reject(new Error('HTTP ' + res.statusCode)); return; }
        res.on('data', (c) => onBytes && onBytes(c.length));
        res.pipe(file);
        file.on('finish', () => file.close(() => {
          // a locked destination must fail this one file, not the app
          try {
            try { fs.renameSync(tmp, dest); }
            catch (e) {
              try { fs.rmSync(dest, { force: true }); } catch (e2) {}
              fs.renameSync(tmp, dest);
            }
            resolve(dest);
          } catch (e) {
            try { fs.rmSync(tmp, { force: true }); } catch (e3) {}
            reject(new Error('Could not save ' + path.basename(dest) + ' (' + (e.code || e.message) + ')'));
          }
        }));
      }).on('error', (e) => { file.close(); fs.rmSync(tmp, { force: true }); reject(e); });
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
        } else if (/\.(png|jpg|class)$/i.test(entry.fileName) === false || true) {
          zip.readEntry();
        }
      });
      zip.on('end', () => finish(null));
      zip.on('error', () => finish(null));
      zip.readEntry();
    });
  });
}

function parseToml(text) {
  const modId = (text.match(/^\s*modId\s*=\s*["']([^"']+)["']/m) || [])[1];
  const version = (text.match(/^\s*version\s*=\s*["']([^"']+)["']/m) || [])[1];
  const display = (text.match(/^\s*displayName\s*=\s*["']([^"']+)["']/m) || [])[1];
  return { id: modId, version, name: display || modId };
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
  // profile the jar is copied in once, and an existing or disabled copy is left
  // exactly as it is. A missing or broken jar never blocks the game.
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
    } catch (e) { return {}; }
  }

  async ensureBundledMods(gameVersion, loader, profileId) {
    const out = { added: [], skipped: [] };
    const index = this.bundledIndex();
    const entry = index[gameVersion] && index[gameVersion][(loader || 'fabric')];
    if (!entry || !entry.file) { this.onLog('BUNDLED apexmenu: no entry for ' + gameVersion + ' / ' + (loader || 'fabric')); return out; }
    try {
      const src0 = path.join(this.assetsRoot(), 'mods', entry.file);
      const st = fs.statSync(src0);
      this.onLog('BUNDLED apexmenu present=true size=' + st.size + ' path=' + src0);
    } catch (e) {
      this.onLog('BUNDLED apexmenu present=false error=' + e.message + ' root=' + this.assetsRoot());
    }
    const dir = this.modsDir(gameVersion, profileId);
    try { await fsp.mkdir(dir, { recursive: true }); } catch (e) { /* reported below */ }
    const target = path.join(dir, entry.file);
    if (fs.existsSync(target) || fs.existsSync(target + '.disabled')) {
      out.skipped.push(entry.file);
      return out;
    }
    try {
      const src = path.join(this.assetsRoot(), 'mods', entry.file);
      const buf = fs.readFileSync(src);
      if (entry.sha1) {
        const got = crypto.createHash('sha1').update(buf).digest('hex');
        if (got !== entry.sha1) throw new Error('sha1 mismatch (' + got.slice(0, 8) + ')');
      }
      fs.writeFileSync(target, buf);
      out.added.push(entry.file);
      this.onLog('COPIED to=' + target + ' result=ok size=' + buf.length);
      this.onLog('bundled mod installed: ' + entry.file + ' -> ' + target);
    } catch (e) {
      this.onLog('COPIED to=' + target + ' result=error:' + (e && e.message ? e.message : e));
      out.skipped.push(entry.file + ': ' + (e && e.message ? e.message : e));
    }
    return out;
  }

  // A profile keeps its mods in its own folder, so a new profile starts clean
  // and never sees another profile's mods.
  modsDir(gameVersion, profileId) {
    if (profileId) return path.join(this.baseDir, 'game', 'profiles', String(profileId), 'mods');
    return path.join(this.baseDir, 'game', 'mods' + (gameVersion ? '-' + gameVersion : ''));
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

  async install(projectId, { loader = 'fabric', gameVersion = '', profileId = null, onProgress } = {}) {
    const versions = await this.versions(projectId, { loader, gameVersion });
    if (!versions || !versions.length) {
      const loose = await this.versions(projectId, { loader, gameVersion: '' });
      if (!loose || !loose.length) throw new Error('No file matches ' + loader + ' / ' + gameVersion);
      versions.push(...loose.slice(0, 1));
    }
    const v = versions[0];
    const file = (v.files || []).find((f) => f.primary) || (v.files || [])[0];
    if (!file) throw new Error('No file in that version');
    const dir = this.modsDir(gameVersion, profileId);
    const dest = path.join(dir, file.filename);
    const total = file.size || 0;
    let done = 0;
    const started = Date.now();
    const emit = () => {
      const speed = done / Math.max(1, (Date.now() - started) / 1000);
      const payload = { phase: 'mod', label: file.filename, done, total, percent: total ? (done / total) * 100 : 0, speed };
      if (onProgress) onProgress(payload);
      this.onProgress(payload);
    };
    emit();
    await download(file.url, dest, (n) => { done += n; emit(); });
    return { file: file.filename, path: dest, version: v.version_number, project: projectId, size: done };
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
    const dir = this.modsDir(gameVersion, profileId);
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
        name: (meta && meta.name) || file.replace(/\.jar(\.disabled)?$/i, ''),
        id: (meta && meta.id) || null,
        version: (meta && meta.version) || null,
        size: (fs.statSync(full).size || 0)
      });
    }
    for (const item of out) {
      item.icon = await this.iconFor(item.id, item.name);
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }

  async toggle(gameVersion, file, profileId) {
    const dir = this.modsDir(gameVersion, profileId);
    const from = path.join(dir, file);
    if (!fs.existsSync(from)) throw new Error('Not found: ' + file);
    const to = /\.disabled$/i.test(file) ? from.replace(/\.disabled$/i, '') : from + '.disabled';
    await fsp.rename(from, to);
    return { file: path.basename(to), enabled: !/\.disabled$/i.test(to) };
  }

  async remove(gameVersion, file, profileId) {
    const dir = this.modsDir(gameVersion, profileId);
    await fsp.rm(path.join(dir, file), { force: true });
    return { removed: file };
  }
}

module.exports = { Mods };
