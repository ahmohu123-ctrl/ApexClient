'use strict';
// Minecraft launcher core: versions, libraries, assets, Java, and the game process.
// Everything here runs in the Electron main process (Node), never in the page.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const https = require('https');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const extract = require('extract-zip');

// one short OS question, answered with stdout or an empty string
function ask(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 15000 }, (err, stdout) => resolve(err ? '' : String(stdout || '')));
  });
}

const VERSION_MANIFEST = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';
const RESOURCES = 'https://resources.download.minecraft.net/';
const ADOPTIUM = (major) => 'https://api.adoptium.net/v3/assets/latest/' + (major || 21) + '/hotspot?architecture=x64&image_type=jre&os=' + (process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux') + '&vendor=eclipse';

function platformName() {
  const p = process.platform;
  return p === 'win32' ? 'windows' : p === 'darwin' ? 'osx' : 'linux';
}

function archName() {
  return process.arch === 'ia32' ? 'x86' : 'x64';
}

function ruleAllows(rules, features = {}) {
  if (!rules || !rules.length) return true;
  let allowed = false;
  for (const rule of rules) {
    const osOk = !rule.os || (rule.os.name === platformName() && (!rule.os.arch || rule.os.arch === archName()));
    const featOk = !rule.features || Object.keys(rule.features).every((k) => !!features[k] === rule.features[k]);
    if (osOk && featOk) allowed = rule.action === 'allow';
    else if (osOk && rule.action === 'disallow') allowed = false;
  }
  return allowed;
}

function getJson(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'ApexClient/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        getJson(res.headers.location).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('HTTP ' + res.statusCode + ' for ' + url));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
      // a connection that dies mid-body used to leave this promise unsettled for
      // ever: the caller waited with no message and no way out
      res.on('error', reject);
      res.on('aborted', () => reject(new Error('the connection closed before the answer finished')));
    }).on('error', reject);
    if (timeoutMs) { try { req.setTimeout(timeoutMs, () => req.destroy(new Error('timed out after ' + timeoutMs + 'ms'))); } catch (e) {} }
  });
}

function download(url, dest, onBytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, val) => { if (!settled) { settled = true; fn(val); } };
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + '.part';
    const file = fs.createWriteStream(tmp);
    // The rename runs inside a stream callback: an EPERM here (antivirus, or
    // the user has the file open) used to escape as an uncaught exception and
    // take the whole launcher down. It is a normal, recoverable failure.
    const save = () => {
      try {
        try { fs.renameSync(tmp, dest); }
        catch (e) {
          try { fs.rmSync(dest, { force: true }); } catch (e2) {}
          fs.renameSync(tmp, dest);
        }
        settle(resolve, dest);
      } catch (e) {
        try { fs.rmSync(tmp, { force: true }); } catch (e3) {}
        settle(reject, new Error('Could not save ' + path.basename(dest) + ' (' + (e.code || e.message) + ')'));
      }
    };
    file.on('error', (e) => { try { file.close(); } catch (e2) {} try { fs.rmSync(tmp, { force: true }); } catch (e3) {} settle(reject, e); });
    const go = (target) => {
      https.get(target, { headers: { 'User-Agent': 'ApexClient/1.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          go(res.headers.location);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          file.close();
          fs.rmSync(tmp, { force: true });
          reject(new Error('HTTP ' + res.statusCode + ' for ' + url));
          return;
        }
        res.on('error', (e) => {
          try { file.close(); } catch (e2) {}
          try { fs.rmSync(tmp, { force: true }); } catch (e3) {}
          settle(reject, e);
        });
        res.on('aborted', () => settle(reject, new Error('the download was cut off')));
        res.on('data', (chunk) => onBytes && onBytes(chunk.length));
        res.pipe(file);
        file.on('finish', () => file.close(save));
      }).on('error', (e) => { file.close(); fs.rmSync(tmp, { force: true }); reject(e); });
    };
    go(url);
  });
}

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

function hashFile(p) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    const s = fs.createReadStream(p);
    s.on('data', (d) => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', reject);
  });
}

class Launcher {
  constructor(opts) {
    this.logger = (opts && opts.logger) || null;
    this.baseDir = opts.baseDir;             // .../ApexClient
    this.onProgress = opts.onProgress || (() => {});
    this.onLog = opts.onLog || (() => {});
    this.onNotice = opts.onNotice || (() => {});
    this.child = null;
  }

  get paths() {
    const base = this.baseDir;
    return {
      base,
      versions: path.join(base, 'versions'),
      libraries: path.join(base, 'libraries'),
      assets: path.join(base, 'assets'),
      indexes: path.join(base, 'assets', 'indexes'),
      objects: path.join(base, 'assets', 'objects'),
      natives: path.join(base, 'natives'),
      java: path.join(base, 'runtime'),
      manifest: path.join(base, 'version_manifest_v2.json'),
      logs: path.join(base, 'logs')
    };
  }

  async manifest() {
    const p = this.paths.manifest;
    if (await exists(p)) {
      const age = Date.now() - fs.statSync(p).mtimeMs;
      if (age < 6 * 3600 * 1000) return JSON.parse(await fsp.readFile(p, 'utf8'));
    }
    const data = await getJson(VERSION_MANIFEST);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    await fsp.writeFile(p, JSON.stringify(data));
    return data;
  }

  async latestRelease() {
    const m = await this.manifest();
    return m.latest.release;
  }

  async versionJson(id) {
    const m = await this.manifest();
    const entry = m.versions.find((v) => v.id === id);
    if (!entry) throw new Error('Unknown version: ' + id);
    const dir = path.join(this.paths.versions, id);
    const file = path.join(dir, id + '.json');
    if (await exists(file)) return JSON.parse(await fsp.readFile(file, 'utf8'));
    const data = await getJson(entry.url);
    fs.mkdirSync(dir, { recursive: true });
    await fsp.writeFile(file, JSON.stringify(data));
    return data;
  }

  // ---------------------------------------------------------------- download
  // The window must never sit on a silent launch: every step announces itself
  // and a watch logs where it stopped if 15 seconds pass without a word.
  step(label, extra) {
    this._step = label;
    this._lastEmit = Date.now();
    this.onProgress(Object.assign({ phase: 'prep', label, step: label, percent: 0 }, extra || {}));
  }

  startStallWatch() {
    this._step = 'starting';
    this._lastEmit = Date.now();
    if (this._stall) clearInterval(this._stall);
    this._stall = setInterval(() => {
      const quiet = Math.round((Date.now() - this._lastEmit) / 1000);
      if (quiet >= 15) {
        this.onLog('still working: ' + quiet + 's with no progress at step "' + this._step + '"');
        this.onProgress({ phase: 'prep', label: 'Still working: ' + this._step + ' (' + quiet + 's)', step: this._step, percent: 0 });
      }
    }, 5000);
    if (this._stall.unref) this._stall.unref();
  }

  stopStallWatch() {
    if (this._stall) clearInterval(this._stall);
    this._stall = null;
  }

  // prepare() arms the stall watch on its first line, and the only
  // stopStallWatch() in this file used to sit inside the launch path's finally.
  // An Install runs prepare() and never launches, so the watch outlived it: 15s
  // later it announced a stall at "downloading done" and the screen stayed on
  // "Downloading files" until the app was restarted. The watch belongs to
  // prepare, so prepare stops it on both paths, success and failure, and
  // _launch re-arms it for the steps that come after.
  async prepare(id, opts = {}) {
    this.startStallWatch();
    try {
      return await this._prepare(id, opts);
    } finally {
      this.stopStallWatch();
    }
  }

  async _prepare(id, opts = {}) {
    this.step('Checking files');
    const v = await this.versionJson(id);
    // the version JSON says exactly which Java it was built for (25 for 26.4.1);
    // guessing "the newest one available" is how a launch dies on the class version
    this.requiredJava = (v.javaVersion && v.javaVersion.majorVersion) || 21;
    this.javaComponent = (v.javaVersion && v.javaVersion.component) || null;
    this.onLog('version ' + id + ' needs Java ' + this.requiredJava + (this.javaComponent ? ' (' + this.javaComponent + ')' : ''));
    const p = this.paths;
    const jobs = [];
    this.step('Checking files');

    // client jar
    if (v.downloads && v.downloads.client) {
      const jar = path.join(p.versions, id, id + '.jar');
      jobs.push({ url: v.downloads.client.url, dest: jar, size: v.downloads.client.size, sha1: v.downloads.client.sha1, label: 'client.jar' });
    }

    // libraries
    const natives = [];
    for (const lib of v.libraries || []) {
      if (!ruleAllows(lib.rules)) continue;
      const art = lib.downloads && lib.downloads.artifact;
      if (art && art.path) {
        jobs.push({ url: art.url, dest: path.join(p.libraries, art.path), size: art.size, sha1: art.sha1, label: path.basename(art.path) });
      }
      const classifiers = (lib.downloads && lib.downloads.classifiers) || {};
      const wanted = lib.natives ? lib.natives[platformName()] : null;
      let key = null;
      if (wanted) {
        const resolved = wanted.replace('${arch}', archName() === 'x64' ? '64' : '32');
        key = Object.keys(classifiers).find((k) => k === resolved) || null;
      }
      if (!key) key = Object.keys(classifiers).find((k) => k.startsWith('natives-' + platformName()));
      if (key && classifiers[key]) {
        const c = classifiers[key];
        const dest = path.join(p.libraries, c.path);
        natives.push({ url: c.url, dest, label: path.basename(c.path) });
        jobs.push({ url: c.url, dest, size: c.size, label: path.basename(c.path) });
      }
    }

    // assets
    const assetIndex = v.assetIndex;
    let assetObjects = [];
    if (assetIndex) {
      const idxFile = path.join(p.indexes, assetIndex.id + '.json');
      if (!(await exists(idxFile))) {
        this.step('Checking assets');
        await download(assetIndex.url, idxFile, () => {});
      }
      const index = JSON.parse(await fsp.readFile(idxFile, 'utf8'));
      // the asset index keys every file by its own sha1, and that key was the one
      // thing not being checked: assets were accepted on a size match alone, so a
      // corrupt sound or texture of exactly the right size went to the game. The
      // hash is already in hand - carry it, and the same check that guards a library
      // guards an asset.
      assetObjects = Object.entries(index.objects || {}).map(([name, o]) => ({
        url: RESOURCES + o.hash.slice(0, 2) + '/' + o.hash,
        dest: path.join(p.objects, o.hash.slice(0, 2), o.hash),
        size: o.size,
        sha1: o.hash,
        label: 'asset ' + (name || o.hash.slice(0, 8))
      }));
    }

    const seen = new Set();
    const all = jobs.concat(assetObjects).filter((j) => {
      if (seen.has(j.dest)) return false;
      seen.add(j.dest);
      return true;
    });
    const total = all.reduce((s, j) => s + (j.size || 0), 0);
    let done = 0;
    let started = Date.now();
    let lastEmit = 0;
    const startedAt = Date.now();

    const emit = (label, force) => {
      this._lastEmit = Date.now();
      this._step = 'downloading ' + (label || 'files');
      const now = Date.now();
      if (!force && now - lastEmit < 250) return;
      lastEmit = now;
      const elapsed = Math.max(1, (now - startedAt) / 1000);
      const speed = done / elapsed;
      const remaining = Math.max(0, total - done);
      this.onProgress({
        phase: 'download',
        label,
        done,
        total,
        percent: total ? Math.min(100, (done / total) * 100) : 0,
        speed,
        eta: speed > 0 ? remaining / speed : 0,
        files: all.length
      });
    };

    this.onProgress({ phase: 'download', label: 'starting', done: 0, total, percent: 0, speed: 0, eta: 0, files: all.length });

    const queue = all.slice();
    const failed = [];
    const worker = async () => {
      while (queue.length) {
        const job = queue.shift();
        let lastErr = null;
        for (let attempt = 0; attempt < 2 && !lastErr; attempt += 1) {
          try {
            if (await exists(job.dest)) {
              const st = fs.statSync(job.dest);
              // a size match is not a check: a corrupt file of exactly the right
              // size used to be accepted here and never hashed
              if (!job.size || st.size === job.size) {
                let good = true;
                if (job.sha1) {
                  const have = await hashFile(job.dest);
                  good = String(have).toLowerCase() === String(job.sha1).toLowerCase();
                  if (!good) { try { fs.rmSync(job.dest, { force: true }); } catch (e3) {} }
                }
                if (good) { done += st.size || job.size || 0; emit(job.label); lastErr = null; break; }
              }
            }
            await download(job.url, job.dest, (n) => { done += n; emit(job.label); });
            if (!job.size) done += 1;
            // Every file in the version JSON carries a sha1 and nothing compared
            // them: a truncated jar or a page of HTML saved as a library was
            // "downloaded" and the game died later inside Java.
            if (job.sha1) {
              const got = await hashFile(job.dest);
              if (String(got).toLowerCase() !== String(job.sha1).toLowerCase()) {
                try { fs.rmSync(job.dest, { force: true }); } catch (e2) {}
                throw new Error('checksum mismatch (' + String(got).slice(0, 8) + ' != ' + String(job.sha1).slice(0, 8) + ')');
              }
            }
            lastErr = null;
          } catch (e) {
            lastErr = e;
            // a cut connection is worth one more try; a 404 is not
            if (/HTTP 4\d\d/.test(e.message || '')) break;
            this.onLog('retrying ' + job.label + ' after: ' + e.message);
          }
        }
        if (lastErr) {
          this.onLog('could not download ' + job.label + ': ' + lastErr.message);
          failed.push({ label: job.label, dest: job.dest, reason: lastErr.message });
        }
        emit(job.label);
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    // A missing library or client jar is a crash inside Java with a message that
    // names nothing useful, so it stops here with the file names. A missing sound
    // or texture only costs a cosmetic, and is logged.
    const fatal = failed.filter((f) => /\.jar$|\.class$/i.test(f.dest || ''));
    if (fatal.length) {
      const names = fatal.slice(0, 4).map((f) => f.label).join(', ');
      throw new Error('Could not download ' + fatal.length + ' required file' + (fatal.length === 1 ? '' : 's') + ': ' + names + (fatal.length > 4 ? ' and ' + (fatal.length - 4) + ' more' : '') + '. Check the connection and try again.');
    }
    emit('done', true);

    // natives extraction
    const nativesDir = path.join(p.natives, id);
    fs.mkdirSync(nativesDir, { recursive: true });
    for (const n of natives) {
      if (!(await exists(n.dest))) continue;
      try { await extract(n.dest, { dir: nativesDir }); } catch (e) { this.onLog('natives ' + n.label + ': ' + e.message); }
    }

    return { version: v, classpath: this.classpath(v), nativesDir, assetIndexId: assetIndex && assetIndex.id };
  }

  classpath(v) {
    const p = this.paths;
    const sep = process.platform === 'win32' ? ';' : ':';
    const parts = [];
    for (const lib of v.libraries || []) {
      if (!ruleAllows(lib.rules)) continue;
      const art = lib.downloads && lib.downloads.artifact;
      if (art && art.path) parts.push(path.join(p.libraries, art.path));
    }
    parts.push(path.join(p.versions, v.id, v.id + '.jar'));
    return parts.join(sep);
  }

  // ------------------------------------------------------------------- java
  // A Java this launcher can actually run the game with. Windows: javaw has no
  // console, so the version check runs java.exe from the same bin folder.
  javaNames() {
    return process.platform === 'win32' ? ['javaw.exe', 'java.exe'] : ['java'];
  }

  async probeJava(dirOrExe, why) {
    let exe = dirOrExe;
    if (!/\.exe$/i.test(exe) && !/\/java$/.test(exe)) exe = path.join(exe, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    else if (process.platform === 'win32' && !/java\.exe$/i.test(exe)) exe = path.join(path.dirname(exe), 'java.exe');
    const info = { path: exe, why: why || '', ok: false, major: null };
    if (!exe || !fs.existsSync(exe)) { info.why = (why || '') + ': not there'; return info; }
    const major = await this.javaMajor(exe);
    info.major = major;
    if (!major) { info.why = (why || '') + ': could not read a version'; return info; }
    if (major < 17) { info.why = (why || '') + ': Java ' + major + ' is too old'; return info; }
    // launch with javaw on Windows so no console window flashes up
    let launchPath = exe;
    if (process.platform === 'win32') {
      const w = path.join(path.dirname(exe), 'javaw.exe');
      if (fs.existsSync(w)) launchPath = w;
    }
    info.ok = true;
    info.path = launchPath;
    info.why = (why || '') + ': Java ' + major;
    return info;
  }

  // Every place a Minecraft player's Java usually hides, before we ever think
  // about downloading one.
  javaSearchRoots() {
    const out = [];
    const env = process.env;
    const add = (p, depth, why) => { if (p && fs.existsSync(p)) out.push({ dir: p, depth: depth || 3, why: why }); };
    if (process.platform === 'win32') {
      for (const root of [env['ProgramFiles'], env['ProgramFiles(x86)'], env['LOCALAPPDATA']].filter(Boolean)) {
        for (const vendor of ['Java', 'Eclipse Adoptium', 'Eclipse Foundation', 'Microsoft', 'Amazon Corretto', 'Zulu', 'BellSoft', 'Semeru', 'JetBrains']) {
          add(path.join(root, vendor), 3, 'vendor folder');
        }
      }
      add(path.join(env['LOCALAPPDATA'] || '', 'Programs', 'Eclipse Adoptium'), 3, 'Adoptium');
      const appData = env['APPDATA'] || '';
      const roaming = env['APPDATA'] || '';
      add(path.join(appData, '.minecraft', 'runtime'), 4, 'Minecraft runtime');
      add(path.join(appData, '.minecraft'), 2, '.minecraft');
      for (const l of ['.tlauncher', 'TLauncher', '.minecraft-launcher', 'PrismLauncher', 'MultiMC', '.technic', 'GDLauncher', 'ATLauncher', 'curseforge']) {
        add(path.join(appData, l), 4, 'launcher folder');
        add(path.join(roaming, l), 4, 'launcher folder');
      }
      add(path.join(env['LOCALAPPDATA'] || '', 'Programs'), 3, 'Programs');
      add(path.join(env['USERPROFILE'] || '', 'scoop', 'apps'), 3, 'scoop');
      add('C:\\Program Files\\Java', 3, 'Java');
    } else {
      for (const p of ['/usr/lib/jvm', '/usr/java', '/opt/java', '/opt', '/usr/local', '/Library/Java/JavaVirtualMachines']) add(p, 3, 'system java');
    }
    return out;
  }

  // find bin/java(.exe) under a root, bounded so a huge folder cannot hang us
  findJavaExes(root, depth) {
    const found = [];
    const walk = (dir, left) => {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isFile()) {
          if (/^java(w)?(\.exe)?$/i.test(e.name) && path.basename(dir).toLowerCase() === 'bin') found.push(full);
        } else if (e.isDirectory() && left > 0) {
          walk(full, left - 1);
        }
      }
    };
    walk(root, depth);
    return found;
  }

  // Fabric is a real loader: it replaces the main class and adds its own
  // libraries. Without this the game runs vanilla and no mod is ever loaded.
  async fabricProfile(mcVersion) {
    const meta = await getJson('https://meta.fabricmc.net/v2/versions/loader/' + encodeURIComponent(mcVersion), 10000);
    if (!Array.isArray(meta) || !meta.length) throw new Error('Fabric has no loader for Minecraft ' + mcVersion);
    const pick = meta.find((m) => m && m.loader && m.loader.stable) || meta[0];
    const lm = pick.launcherMeta || {};
    const libs = [];
    const seen = new Set();
    const push = (name, url) => {
      if (!name || seen.has(name)) return;
      seen.add(name);
      libs.push({ name: name, url: url || 'https://maven.fabricmc.net/' });
    };
    ((lm.libraries && lm.libraries.common) || []).forEach((l) => push(l.name, l.url));
    ((lm.libraries && lm.libraries.client) || []).forEach((l) => push(l.name, l.url));
    push(pick.loader && pick.loader.maven, 'https://maven.fabricmc.net/');
    if (pick.intermediary && pick.intermediary.maven) push(pick.intermediary.maven, 'https://maven.fabricmc.net/');
    const mc = lm.mainClass && (typeof lm.mainClass === 'string' ? lm.mainClass : lm.mainClass.client);
    return {
      loaderVersion: (pick.loader && pick.loader.version) || '?',
      libraries: libs,
      mainClass: mc || 'net.fabricmc.loader.impl.launch.knot.KnotClient'
    };
  }

  // The Fabric jars ship with the app (assets/fabric). When they are there the
  // launch touches the network zero times: meta.fabricmc.net is blocked or slow
  // on plenty of connections, and a launch must not depend on it.
  // electron-builder packs the app into app.asar, and the JVM cannot open a jar
  // inside an archive. assets/fabric and assets/mods ship as extraResources, so
  // the real files sit next to the asar on disk.
  assetsRoot() {
    const packed = process.resourcesPath ? path.join(process.resourcesPath, 'assets') : null;
    const dev = path.join(__dirname, '..', 'assets');
    const ok = (dir) => { try { return !!dir && fs.existsSync(path.join(dir, 'fabric', 'index.json')); } catch (e) { return false; } };
    if (ok(packed)) return packed;
    if (ok(dev)) return dev;
    return packed || dev;
  }

  bundledFabricFile(rel) {
    return path.join(this.assetsRoot(), 'fabric', rel);
  }

  // The last two path segments of a jar are its version folder and its file name, so
  // everything above them is the artifact's identity: ".../org/ow2/asm/asm/9.6/asm-9.6.jar"
  // and ".../org/ow2/asm/asm/9.10.1/asm-9.10.1.jar" are the same artifact, two versions.
  // The bundle lives in a different folder from the downloaded libraries, so only the
  // group segment and the artifact name are compared, never the path above them.
  artifactKey(jarPath) {
    const parts = String(jarPath || '').split(/[\\/]/).filter(Boolean);
    if (parts.length < 3) return '';
    const file = parts[parts.length - 1];
    // a natives jar is a different artifact from the jar it belongs to
    const natives = /-natives-/.test(file) ? '/natives' : '';
    return ((parts[parts.length - 4] || '') + '/' + (parts[parts.length - 3] || '')).toLowerCase() + natives;
  }

  // Two versions of the same jar on one classpath is not a preference, it is a
  // crash: Fabric refuses to start with "duplicate ASM classes found on classpath",
  // which is what a fresh Fabric profile on 1.21.4 did - the vanilla version file
  // asks for asm 9.6 and the loader needs 9.10.1. The loader's version wins, the
  // way every other launcher resolves a loader's libraries.
  mergeLoaderClasspath(baseCp, loaderJars, sep) {
    const jars = (loaderJars || []).filter(Boolean);
    const keys = new Set(jars.map((j) => this.artifactKey(j)).filter(Boolean));
    const dropped = [];
    const kept = String(baseCp || '').split(sep).filter(Boolean).filter((entry) => {
      const key = this.artifactKey(entry);
      if (key && keys.has(key)) { dropped.push(path.basename(entry)); return false; }
      return true;
    });
    if (dropped.length) this.onLog('CLASSPATH loader replaces ' + dropped.length + ' older jar(s): ' + dropped.join(', '));
    return kept.concat(jars).join(sep);
  }

  // Copy the bundled jars into <base>/libs/fabric once and launch from that
  // copy. The install directory can be repaired, moved or reinstalled, and a
  // jar that lives inside app.asar can never be opened by the JVM, so the game
  // gets plain files under the user's own data directory.
  stageFabricLibs(jars) {
    const srcRoot = path.join(this.assetsRoot(), 'fabric');
    const destRoot = path.join(this.paths.base, 'libs', 'fabric');
    const out = [];
    let total = 0;
    for (const src of jars) {
      // Only a jar that came out of the bundle needs staging. Anything else is a
      // plain file the launcher already downloaded into libraries/ (or staged on an
      // earlier launch). Running path.relative() on one of those produced
      // "../../../../home/.../libraries/..." and path.join() welded it onto the data
      // directory, so the classpath carried a doubled "/home/x/.config/home/x/.config"
      // path and the same jar twice.
      const insideBundle = src === srcRoot || src.startsWith(srcRoot + path.sep);
      if (!insideBundle) {
        out.push(src);
        try { total += fs.statSync(src).size; } catch (e) {}
        continue;
      }
      const rel = path.relative(srcRoot, src);
      const dest = path.join(destRoot, rel);
      let size = 0;
      let ok = false;
      try {
        if (!fs.existsSync(dest) || fs.statSync(dest).size <= 100) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, fs.readFileSync(src));
        }
        size = fs.statSync(dest).size;
        ok = size > 100;
      } catch (e) {
        this.onLog('LIBS copy failed rel=' + rel + ' error=' + (e && e.message ? e.message : e));
      }
      const use = ok ? dest : src;
      if (!ok) {
        try { size = fs.existsSync(src) ? fs.statSync(src).size : 0; } catch (e) { size = 0; }
      }
      out.push(use);
      total += size;
      this.onLog('LIBS file rel=' + rel + ' path=' + use + ' exists=' + fs.existsSync(use) + ' size=' + size + (ok ? ' (staged)' : ' (fallback to bundled)'));
    }
    this.onLog('LIBS dir=' + destRoot + ' count=' + out.length + ' totalBytes=' + total);
    return out;
  }

  localFabric(mcVersion) {
    try {
      const index = JSON.parse(fs.readFileSync(path.join(this.assetsRoot(), 'fabric', 'index.json'), 'utf8'));
      const entry = index[mcVersion];
      if (!entry || !Array.isArray(entry.jars) || !entry.jars.length) return null;
      const root = path.join(this.assetsRoot(), 'fabric');
      const jars = entry.jars.map((rel) => path.join(root, rel));
      const missing = jars.filter((p) => !fs.existsSync(p));
      if (missing.length) {
        this.onLog('bundled Fabric incomplete, missing ' + missing.length + ' jar(s)');
        return null;
      }
      return { loaderVersion: entry.loader, libraries: jars, mainClass: entry.mainClass, bundled: true };
    } catch (e) {
      return null;
    }
  }

  // net.fabricmc:fabric-loader:0.20.1 -> net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar
  mavenPath(name) {
    const parts = String(name).split(':');
    const group = parts[0];
    const artifact = parts[1];
    const version = parts[2];
    const classifier = parts[3] ? '-' + parts[3] : '';
    return group.replace(/\./g, '/') + '/' + artifact + '/' + version + '/' + artifact + '-' + version + classifier + '.jar';
  }

  async ensureFabricLibraries(fabric) {
    const p = this.paths;
    const out = [];
    for (const lib of fabric.libraries) {
      const rel = this.mavenPath(lib.name);
      const dest = path.join(p.libraries, rel);
      out.push(dest);
      if (await exists(dest)) continue;
      const base = lib.url && lib.url.trim() ? lib.url.replace(/\/?$/, '/') : 'https://maven.fabricmc.net/';
      try {
        this.step('Downloading Fabric libraries');
        await download(base + rel, dest, () => {});
      } catch (e) {
        this.onLog('fabric library failed: ' + lib.name + ' (' + e.message + ')');
        throw new Error('Could not download Fabric library ' + lib.name + ': ' + e.message);
      }
    }
    return out;
  }

  async findJava(manualPath, announce) {
    // announce it: without a step of its own the window sat on the previous
    // label ("downloading done") for minutes while this walked every JDK on the
    // machine, each probe allowed 8s, and it looked like a frozen download.
    // A background detection must NOT announce: the page reads the last step as
    // the state of the PLAY button, and a detection loop painted "Looking for
    // Java" on a button that nothing was launching.
    if (announce !== false) this.step('Looking for Java');
    const tried = [];
    const good = [];
    const seen = new Set();
    const deadline = Date.now() + 15000;
    const tryOne = async (p, why) => {
      if (Date.now() > deadline) return;
      this.onLog('probing java: ' + p + ' (' + why + ')');
      const info = await this.probeJava(p, why);
      if (seen.has(info.path)) return;
      seen.add(info.path);
      tried.push(info);
      if (info.ok) good.push(info);
    };

    if (manualPath) await tryOne(manualPath, 'chosen in Settings');
    if (process.env.JAVA_HOME) await tryOne(path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'), 'JAVA_HOME');
    for (const dir of String(process.env.PATH || process.env.Path || '').split(path.delimiter)) {
      if (!dir) continue;
      const exe = path.join(dir, process.platform === 'win32' ? 'java.exe' : 'java');
      if (fs.existsSync(exe)) await tryOne(exe, 'PATH');
    }
    for (const root of this.javaSearchRoots()) {
      if (Date.now() > deadline) { this.onLog('java search: deadline reached, not looking further'); break; }
      for (const exe of this.findJavaExes(root.dir, root.depth)) {
        if (Date.now() > deadline) break;
        await tryOne(exe, root.why);
      }
      if (good.length && good.some((g) => g.major >= 21)) break;
    }
    // a JRE this launcher downloaded earlier is still a valid answer, but only
    // after everything the user already had
    for (const name of fs.existsSync(this.paths.java) ? fs.readdirSync(this.paths.java) : []) {
      const exe = path.join(this.paths.java, name, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (fs.existsSync(exe)) await tryOne(exe, 'downloaded by Apex earlier');
    }

    this.onLog('java search: ' + (tried.length ? tried.map((t) => t.path + ' -> ' + t.why).join(' | ') : 'nothing found'));
    const need = this.requiredJava || 21;
    const usable = good.filter((g) => g.major >= need);
    if (!usable.length) {
      this.onLog('no Java ' + need + '+ on this machine (' + good.map((g) => g.major).join(',') + ')');
      return null;
    }
    // exact match first, then the closest thing above it
    usable.sort((a, b) => Math.abs(a.major - need) - Math.abs(b.major - need) || a.major - b.major);
    return { path: usable[0].path, major: usable[0].major, downloaded: false, why: usable[0].why };
  }

  javaMajor(exe) {
    return new Promise((resolve) => {
      execFile(exe, ['-version'], { timeout: 4000 }, (err, stdout, stderr) => {
        const out = String(stderr || '') + String(stdout || '');
        const m = out.match(/version "?(\d+)(?:\.(\d+))?/);
        if (!m) return resolve(null);
        const major = parseInt(m[1], 10) === 1 ? parseInt(m[2] || '0', 10) : parseInt(m[1], 10);
        resolve(major);
      });
    });
  }

  // Adoptium hands back a .zip on Windows and a .tar.gz everywhere else. The
  // old code always called the zip reader, which failed with "end of central
  // directory record signature not found" and read as a random crash.
  async unpackArchive(file, destDir) {
    fs.mkdirSync(destDir, { recursive: true });
    let magic = Buffer.alloc(2);
    try {
      const fd = fs.openSync(file, 'r');
      fs.readSync(fd, magic, 0, 2, 0);
      fs.closeSync(fd);
    } catch (e) { /* unreadable: let the unpacker report it */ }
    const gzip = magic[0] === 0x1f && magic[1] === 0x8b;
    if (gzip) {
      await new Promise((resolve, reject) => {
        execFile('tar', ['-xzf', file, '-C', destDir], { windowsHide: true }, (err) => {
          if (err) reject(new Error('Could not unpack the Java archive: ' + err.message));
          else resolve();
        });
      });
      return;
    }
    try {
      await extract(file, { dir: destDir });
    } catch (e) {
      throw new Error('Could not unpack the Java archive: ' + e.message);
    }
  }

  // The launcher owns its Java. Nothing here depends on what the machine has:
  // the version's own metadata names the runtime it needs, the launcher keeps one
  // per component under its own runtime folder, and if it is not there it is
  // downloaded. A fresh Windows box with no Java installed behaves exactly like
  // this one.
  ownRuntime(component, need) {
    const names = [component, 'jre' + need, 'jdk' + need].filter(Boolean);
    for (const name of names) {
      const exe = path.join(this.paths.java, name, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (!fs.existsSync(exe)) continue;
      const launchPath = process.platform === 'win32'
        ? (fs.existsSync(path.join(this.paths.java, name, 'bin', 'javaw.exe'))
            ? path.join(this.paths.java, name, 'bin', 'javaw.exe') : exe)
        : exe;
      return { path: launchPath, major: need, ok: true, why: 'the launcher\'s own ' + name };
    }
    return null;
  }

  async ensureJava(manualPath) {
    const need = this.requiredJava || 21;
    const component = this.javaComponent || ('java-runtime-' + need);

    // 1. the runtime this launcher owns for this version's component
    const own = this.ownRuntime(component, need);
    if (own) {
      this.onLog('java: using the launcher\'s own ' + component + ' (' + own.path + ')');
      this.lastJavaPath = own.path;
      return own;
    }

    // 2. a Java chosen explicitly in Settings, and only that
    if (manualPath) {
      const picked = await this.probeJava(manualPath, 'chosen in Settings');
      if (picked.ok && picked.major >= need) {
        this.onLog('java: using the Java chosen in Settings: ' + picked.path);
        this.lastJavaPath = picked.path;
        return picked;
      }
      this.onLog('java: the Java chosen in Settings is not usable (' + picked.why + ') - downloading ' + component);
    }

    // 3. download it, once, with a visible number
    this.step('Downloading Java ' + need + ' (' + component + ')');
    this.onProgress({ phase: 'java', label: 'Downloading Java ' + need, percent: 0, required: need });
    let pkg;
    try {
      const data = await getJson(ADOPTIUM(need));
      pkg = data && data[0] && data[0].binary && data[0].binary.package;
    } catch (e) {
      throw new Error('Java ' + need + ' download failed (' + (e && e.message ? e.message : e) + ') - press PLAY to retry');
    }
    if (!pkg || !pkg.link) throw new Error('Java ' + need + ' download failed (no build for this platform) - press PLAY to retry');
    const archive = path.join(this.paths.java, /[.]zip$/i.test(pkg.name || '') ? 'jre' + need + '.zip' : 'jre' + need + '.tar.gz');
    const total = pkg.size || 0;
    let got = 0;
    try {
      await download(pkg.link, archive, (n) => {
        got += n;
        this._step = 'downloading Java ' + need + ' (' + Math.round(got / 1048576) + ' MB)';
        const now = Date.now();
        if (!this._javaEmitAt || now - this._javaEmitAt > 250) {
          this._javaEmitAt = now;
          this.onProgress({ phase: 'java', label: 'Downloading Java ' + need, done: got, total, percent: total ? Math.min(99, Math.round((got / total) * 100)) : 0 });
        }
      });
    } catch (e) {
      throw new Error('Java ' + need + ' download failed (' + (e && e.message ? e.message : e) + ') - press PLAY to retry');
    }

    this.step('Unpacking Java ' + need);
    const staging = path.join(this.paths.java, 'unpack-' + Date.now());
    try {
      fs.mkdirSync(staging, { recursive: true });
      await this.unpackArchive(archive, staging);
    } catch (e) {
      throw new Error('Java ' + need + ' could not be unpacked (' + (e && e.message ? e.message : e) + ') - press PLAY to retry');
    }
    try { fs.rmSync(archive, { force: true }); } catch (e) {}
    const top = fs.readdirSync(staging).filter((n) => fs.existsSync(path.join(staging, n, 'bin')));
    if (!top.length) throw new Error('Java ' + need + ' unpacked but has no bin folder - press PLAY to retry');
    const dest = path.join(this.paths.java, component);
    try {
      fs.rmSync(dest, { recursive: true, force: true });
      fs.renameSync(path.join(staging, top[0]), dest);
      fs.rmSync(staging, { recursive: true, force: true });
    } catch (e) {
      throw new Error('Java ' + need + ' could not be installed (' + e.message + ') - press PLAY to retry');
    }
    const installed = this.ownRuntime(component, need);
    if (!installed) throw new Error('Java ' + need + ' was installed but its java executable is missing - press PLAY to retry');
    this.step('Java ' + need + ' is ready');
    this.onLog('java: downloaded and installed ' + component + ' at ' + installed.path);
    this.lastJavaPath = installed.path;
    return installed;
  }

  // ----------------------------------------------------------------- launch

  /**
   * The mod writes this before it quits when an install needs a restart. It is
   * read once and deleted, so a relaunch happens once and never on a later launch
   * the player started themselves.
   */
  takeRelaunchRequest(gameDir) {
    const file = path.join(gameDir, 'apex-relaunch.json');
    try {
      if (!fs.existsSync(file)) return null;
      const raw = fs.readFileSync(file, 'utf8');
      fs.unlinkSync(file);
      const parsed = JSON.parse(raw);
      const world = parsed && typeof parsed.world === 'string' ? parsed.world.trim() : '';
      // a name that is not a plain folder cannot be honoured, and a relaunch pointed
      // at it would open nothing: refuse it here as well as where it is written
      if (world === '.' || world === '..' || world.indexOf('/') >= 0 || world.indexOf('\\') >= 0) {
        return null;
      }
      // an empty world means "the install finished from the title screen": the game
      // still has to reopen, it just has nowhere to land
      // a request left behind by a crash minutes ago is not this restart
      const at = Number(parsed.at) || 0;
      if (at && Date.now() - at > 120000) return null;
      return { world, at, reason: parsed.reason };
    } catch (e) {
      return null;
    }
  }

  async launch({ versionId, username, memoryMb = 2048, uuid, accessToken = '0', userType = 'legacy', server = null, profile = null, fullscreen = null, allowNoProfile = false, quickPlayWorld = null }) {
    if (this.child) throw new Error('A game is already running');
    const adopted = await this.runningGame();
    if (adopted && adopted.unproven) {
      // the sentence the window shows is chosen by this code and written in the
      // interface language; the pid belongs in the log, not in front of a player
      const e = new Error('A game may still be running (pid ' + adopted.pid + '), and this machine would not say enough about it to be sure: ' + adopted.why);
      e.code = 'game-unproven';
      throw e;
    }
    if (adopted) throw new Error('A game is already running (pid ' + adopted.pid + '). Close it before starting another.');
    // the same launch, kept so the automatic relaunch after an install can repeat
    // it without asking the player anything
    this.lastLaunch = { versionId, username, memoryMb, uuid, accessToken, userType, server, profile, fullscreen, allowNoProfile };
    try {
      return await this._launch({ versionId, username, memoryMb, uuid, accessToken, userType, server, profile, fullscreen, allowNoProfile, quickPlayWorld });
    } finally {
      this.stopStallWatch();
    }
  }

  async _launch({ versionId, username, memoryMb = 2048, uuid, accessToken = '0', userType = 'legacy', server = null, profile = null, fullscreen = null, allowNoProfile = false, quickPlayWorld = null }) {
    this.startStallWatch();
    const id = versionId;
    const prep = await this.prepare(id);
    const v = prep.version;
    const java = await this.ensureJava(this.manualJava);
    // never start with a Java the version cannot run: that is the class-version
    // crash that reads like a random failure
    const needMajor = this.requiredJava || 21;
    if (java.major && java.major < needMajor && process.env.APEX_ALLOW_OLD_JAVA !== '1') {
      throw new Error('Minecraft ' + id + ' needs Java ' + needMajor + ' but the launcher found Java ' + java.major +
        ' at ' + java.path + '. Set a newer Java in Settings > Java path.');
    }
    const p = this.paths;

    // A launch without a profile used to fall back to <base>/game, which is how a
    // second game folder appeared that nothing in the launcher knew about - its
    // own mods, its own options.txt, and no row in the profile list. The only
    // caller that legitimately has no profile is the build's own self-test, and
    // it says so; everyone else is told, in a sentence, what is missing.
    if (!(profile && profile.id) && !allowNoProfile) {
      throw new Error('This launch has no profile, so there is no folder or mod loader to start it in. Pick a profile and press PLAY again.');
    }
    // every profile runs in its own folder: its mods, its config, its saves
    const gameDir = profile && profile.id ? path.join(p.base, 'game', 'profiles', String(profile.id)) : path.join(p.base, 'game');
    try { fs.mkdirSync(gameDir, { recursive: true }); } catch (e) {}
    if (profile && profile.name) this.onLog('profile: ' + profile.name + ' (' + (profile.version || id) + (profile.loader ? ' / ' + profile.loader : '') + ') -> ' + gameDir);
    fs.mkdirSync(gameDir, { recursive: true });
    fs.mkdirSync(p.logs, { recursive: true });
    // "Start fullscreen" was a switch that saved nothing. The game reads this from
    // options.txt, so the launcher writes the line before it starts.
    if (typeof fullscreen === 'boolean') {
      try {
        const of = path.join(gameDir, 'options.txt');
        let txt = '';
        try { txt = fs.readFileSync(of, 'utf8'); } catch (e) {}
        const line = 'fullscreen:' + (fullscreen ? 'true' : 'false');
        txt = /^fullscreen:/m.test(txt) ? txt.replace(/^fullscreen:.*$/m, line) : (txt ? txt.replace(/\n?$/, '\n') : '') + line + '\n';
        fs.writeFileSync(of, txt);
        this.onLog('fullscreen set to ' + fullscreen + ' in options.txt');
      } catch (e) {
        this.onLog('could not set fullscreen: ' + e.message);
      }
    }

    // Fabric: real loader libraries + the loader's main class. Without this the
    // game starts vanilla and no mod (including APEX Menu) is ever loaded.
    let fabric = null;
    const wantsFabric = !!(profile && profile.loader === 'fabric');
    if (wantsFabric) {
      this.step('Setting up Fabric for ' + id);
      try {
        const loaderJar = this.bundledFabricFile('net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar');
        const st = fs.statSync(loaderJar);
        const head = Buffer.alloc(2);
        const fd = fs.openSync(loaderJar, 'r'); fs.readSync(fd, head, 0, 2, 0); fs.closeSync(fd);
        this.onLog('BUNDLED fabric-loader exists=true size=' + st.size + ' readable=true magic=' + head.toString('hex') + ' path=' + loaderJar);
      } catch (e) {
        this.onLog('BUNDLED fabric-loader exists=false error=' + e.message);
      }
    }
    if (wantsFabric) {
      const local = this.localFabric(id);
      if (local) {
        fabric = local;
        this.onLog('LOADER=fabric version=' + local.loaderVersion + ' libs=' + local.libraries.length + ' (bundled, no download)');
      } else {
        this.onLog('bundled Fabric missing for ' + id + ' - asking meta.fabricmc.net');
        try {
          fabric = await this.fabricProfile(id);
          fabric.libraries = await this.ensureFabricLibraries(fabric);
          this.onLog('LOADER=fabric version=' + fabric.loaderVersion + ' libs=' + fabric.libraries.length + ' (downloaded)');
        } catch (e) {
          // an AggregateError is a failed fetch with nothing readable in it; the
          // player needs to know what happened and that PLAY is the retry
          const raw = (e && e.message) ? e.message : String(e);
          const why = (e && e.name === 'AggregateError') || /AggregateError/.test(raw)
            ? 'the download did not answer'
            : raw;
          throw new Error('Fabric could not be downloaded for Minecraft ' + id + ' (' + why + '). Press PLAY to try again.');
        }
      }
      // The classpath separator is ';' on Windows and ':' everywhere else.
      // Joining with ':' on Windows welded every loader jar onto the previous
      // entry, so the JVM never saw fabric-loader and died with
      // "ClassNotFoundException: ...knot.KnotClient".
      const cpSep = process.platform === 'win32' ? ';' : ':';
      fabric.libraries = this.stageFabricLibs(fabric.libraries);
      prep.classpath = this.mergeLoaderClasspath(prep.classpath, fabric.libraries, cpSep);
      const loaderJar = fabric.libraries.find((j) => /fabric-loader/.test(j));
      if (loaderJar) {
        const exists = fs.existsSync(loaderJar);
        let size = 0;
        try { size = exists ? fs.statSync(loaderJar).size : 0; } catch (e) {}
        this.onLog('BUNDLED loader path=' + loaderJar + ' exists=' + exists + ' size=' + size);
      }
      this.onLog('CLASSPATH fabric entries present=' + fabric.libraries.every((j) => prep.classpath.split(cpSep).indexOf(j) !== -1) +
        ' separator="' + cpSep + '" total=' + prep.classpath.split(cpSep).length);
    } else if (profile && profile.loader && profile.loader !== 'vanilla') {
      // Starting vanilla and saying nothing is how a Forge profile "worked" while
      // loading no mods. Only Fabric is wired up in this build.
      throw new Error(profile.loader.charAt(0).toUpperCase() + profile.loader.slice(1) +
        ' is not set up in this build yet, so the game would start without it and none of your mods would load. ' +
        'Pick Fabric or Vanilla for this profile.');
    } else {
      this.onLog('LOADER=vanilla (no mods are loaded)');
    }

    const modsDir = path.join(gameDir, 'mods');
    // A bundled mod belongs in the profile before the game starts, even when the
    // profile was created before the mod shipped. Copy it, then say out loud
    // where it landed and how big it is.
    try {
      const modIndex = JSON.parse(fs.readFileSync(path.join(this.assetsRoot(), 'mods', 'index.json'), 'utf8'));
      // index.json is keyed by the real loader name (fabric, forge, neoforge).
      // 'vanilla' is not a key: asking for it made every Forge/NeoForge/Quilt
      // profile look like "no build for this version", with an empty list of
      // builds that do exist.
      const loaderKey = (profile && profile.loader) ? String(profile.loader) : 'vanilla';
      const entry = (loaderKey !== 'vanilla' && modIndex[id]) ? modIndex[id][loaderKey] : null;
      if (entry && entry.file) {
        const srcMod = path.join(this.assetsRoot(), 'mods', entry.file);
        const dstMod = path.join(modsDir, entry.file);
        fs.mkdirSync(modsDir, { recursive: true });
        // if he installed APEX Menu by hand under another name, ours would be a
        // second copy of the same mod id, and Fabric refuses the pair
        let handInstalled = null;
        try {
          handInstalled = fs.readdirSync(modsDir).find((n) => /^apexmenu.*\.jar$/i.test(n) && n !== entry.file);
        } catch (e) {}
        if (handInstalled) {
          this.onLog('BUNDLED skipped: APEX Menu is already in mods as ' + handInstalled + ' (not adding a second copy)');
        } else if (!fs.existsSync(dstMod) && !fs.existsSync(dstMod + '.disabled')) {
          fs.writeFileSync(dstMod, fs.readFileSync(srcMod));
          this.onLog('COPIED mod to=' + dstMod + ' result=ok size=' + fs.statSync(dstMod).size);
        }
        this.onLog('BUNDLED mod=' + dstMod + ' exists=' + fs.existsSync(dstMod) + ' size=' + (fs.existsSync(dstMod) ? fs.statSync(dstMod).size : 0));
      }
    } catch (e) {
      this.onLog('BUNDLED mod missing: ' + (e && e.message ? e.message : e));
    }
    let modFiles = [];
    try { modFiles = fs.readdirSync(modsDir).filter((n) => /\.jar(\.disabled)?$/i.test(n)); } catch (e) {}
    this.onLog('MODS dir=' + modsDir + ' count=' + modFiles.length + ' files=' + (modFiles.join(', ') || '(none)'));
    modFiles.forEach((f) => {
      try { this.onLog('MODS file ' + f + ' ' + fs.statSync(path.join(modsDir, f)).size + ' bytes'); } catch (e) {}
    });

    const offlineUuid = uuid || crypto.createHash('md5').update('OfflinePlayer:' + username).digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');

    const vars = {
      auth_player_name: username,
      version_name: id,
      game_directory: gameDir,
      assets_root: p.assets,
      assets_index_name: prep.assetIndexId || 'legacy',
      auth_uuid: offlineUuid,
      auth_access_token: accessToken,
      user_type: userType,
      version_type: v.type || 'release',
      user_properties: '{}',
      natives_directory: prep.nativesDir,
      launcher_name: 'ApexClient',
      launcher_version: '1.0.0',
      classpath: prep.classpath,
      classpath_separator: process.platform === 'win32' ? ';' : ':',
      library_directory: p.libraries
    };

    const fill = (s) => s.replace(/\$\{([a-z_]+)\}/g, (_, k) => (k in vars ? vars[k] : ''));

    const args = ['-Xmx' + memoryMb + 'M', '-Xms512M', '-Djava.library.path=' + prep.nativesDir,
      // the in-game hot-load bridge reaches sun.instrument to ask the JVM which
      // classes are loaded, and a module system only opens that package when the
      // launch asks for it. Without this flag every mod that changes game classes
      // has to be reported as needing a restart, which is not what the player asked for.
      '--add-opens=java.base/java.lang.invoke=ALL-UNNAMED',
      // JDK 24 and later refuse to load an agent into a running JVM unless this is
      // asked for, and the bridge's class query needs exactly that. On 21 it is a
      // no-op, so it is safe on every version the launcher supports.
      '-XX:+EnableDynamicAgentLoading',
      // and the attach API refuses to attach a JVM to itself unless it is told that
      // is allowed, which is what the bridge asks it to do
      '-Djdk.attach.allowAttachSelf=true'];

    if (v.logging && v.logging.client && v.logging.client.file) {
      const logFile = path.join(p.assets, 'log_configs', v.logging.client.file.id);
      try {
        if (!(await exists(logFile))) await download(v.logging.client.file.url, logFile, () => {});
        // fill() blanks unknown ${...} placeholders, which used to leave the
        // game with an empty -Dlog4j.configurationFile= on the command line
        let logArg = fill(v.logging.client.argument || '').replace('${path}', logFile);
        if (!/-Dlog4j\.configurationFile=\S/.test(logArg)) logArg = '-Dlog4j.configurationFile=' + logFile;
        args.push(logArg);
      } catch (e) { this.onLog('log config: ' + e.message); }
    }

    if (v.arguments && v.arguments.jvm) {
      for (const a of v.arguments.jvm) {
        if (typeof a === 'string') args.push(fill(a));
        else if (ruleAllows(a.rules)) {
          // a.value is a string in some version files and an array in others:
          // calling .join on the string form killed every launch of a modern
          // version with "a.value.join is not a function".
          if (Array.isArray(a.value)) args.push(...a.value.map(fill));
          else if (typeof a.value === 'string') args.push(fill(a.value));
          else if (a.value != null) args.push(fill(String(a.value)));
        }
      }
      if (!args.some((a) => a.startsWith('-Djava.library.path'))) args.push('-Djava.library.path=' + prep.nativesDir);
      if (!args.some((a) => a === '-cp' || a.startsWith('-cp'))) { args.push('-cp', prep.classpath); }
    } else {
      args.push('-cp', prep.classpath);
    }

    const mainClass = fabric ? fabric.mainClass : (v.mainClass || 'net.minecraft.client.main.Main');
    this.onLog('MAINCLASS=' + mainClass);
    args.push(mainClass);

    if (v.arguments && v.arguments.game) {
      for (const a of v.arguments.game) {
        if (typeof a === 'string') args.push(fill(a));
        else if (ruleAllows(a.rules)) {
          if (Array.isArray(a.value)) args.push(...a.value.map(fill));
          else if (typeof a.value === 'string') args.push(fill(a.value));
          else if (a.value != null) args.push(fill(String(a.value)));
        }
      }
    } else if (v.minecraftArguments) {
      args.push(...v.minecraftArguments.split(' ').map(fill));
    } else {
      args.push('--username', username, '--version', id, '--gameDir', gameDir, '--assetsDir', p.assets,
        '--assetIndex', prep.assetIndexId, '--uuid', offlineUuid, '--accessToken', accessToken, '--userType', userType);
    }

    if (!fs.existsSync(java.path)) {
      throw new Error('Java was not found at ' + java.path + '. Set JAVA_HOME to a Java ' + (this.requiredJava || '') + ' install, or let the launcher download one.');
    }
    this.onLog('java: ' + java.path + (java.downloaded ? ' (downloaded by the launcher)' : ' (found on this machine)'));
    this.onLog('cwd: ' + gameDir);
    this.onLog('CP0=' + String(prep.classpath).split(process.platform === 'win32' ? ';' : ':')[0]);
    this.onLog('classpath: ' + prep.classpath.split(process.platform === 'win32' ? ';' : ':').length +
      ' entries, separator "' + (process.platform === 'win32' ? ';' : ':') + '", ' + prep.classpath.length + ' chars');
    this.onLog('cmd: ' + [java.path].concat(args).map((a) => (/\s/.test(a) ? '"' + a + '"' : a)).join(' '));
    this.onProgress({ phase: 'launching', label: 'Starting Minecraft ' + id, percent: 100 });
    if (server) {
      const [host, port] = String(server).split(':');
      args.push('--server', host, '--port', String(port || 25565));
      this.onLog('joining server: ' + host + ':' + String(port || 25565));
    }
    if (quickPlayWorld) {
      // the game's own entry point for "straight into this world": no title screen,
      // no menu, the world loads as soon as the client is up
      args.push('--quickPlaySingleplayer', String(quickPlayWorld));
      this.onLog('rejoining world: ' + quickPlayWorld);
      this.onProgress({ phase: 'relaunch', step: 'starting', percent: 38 });
    }
    // Fabric writes what it loaded into the game's own log. Copy the lines that
    // matter into launcher.log and tell the window how many mods it saw.
    this.watchGameLog(path.join(gameDir, 'logs', 'latest.log'), modsDir);

    const child = spawn(java.path, args, { cwd: gameDir, windowsHide: true });
    this.child = child;
    // the pid outlives this window. A restart came back showing PLAY over a
    // game that was still running, one click from a second instance, so the
    // fact is written down where the next process can find it.
    this.rememberGame(child.pid, versionId, profile && profile.id ? profile.id : null, gameDir);
    // The game writes its whole stdout into this file, so it has no natural end:
    // one session grew it to hundreds of megabytes on a dev box, on a machine that
    // was already slow, and a log that fills the disk fails the next launch and
    // looks like the game being broken. Past the cap the file rotates once - the
    // previous contents move to .1, which is overwritten rather than accumulated -
    // and writing carries on in a fresh file. The head of a log keeps the launch
    // command and the first errors, and .1 keeps the run up to the cap.
    const gameLogPath = path.join(p.logs, 'game-' + Date.now() + '.log');
    let logStream = fs.createWriteStream(gameLogPath, { flags: 'a' });
    let gameLogBytes = 0;
    const GAME_LOG_CAP = 16 * 1024 * 1024;
    const writeGameLog = (chunk) => {
      gameLogBytes += Buffer.byteLength(chunk);
      if (gameLogBytes > GAME_LOG_CAP) {
        gameLogBytes = 0;
        try { logStream.end(); } catch (e) { /* already closed */ }
        try {
          fs.renameSync(gameLogPath, gameLogPath + '.1');
        } catch (e) {
          // a log the game holds open cannot be renamed; emptying it still keeps
          // the disk safe, and the reason is said out loud rather than swallowed
          try { fs.truncateSync(gameLogPath, 0); } catch (e2) { this.onLog('game log could not be capped: ' + e.message); }
        }
        try { logStream = fs.createWriteStream(gameLogPath, { flags: 'a' }); } catch (e) { /* keep the old stream */ }
      }
      try { logStream.write(chunk); } catch (e) { /* the game keeps running even if its log cannot be written */ }
    };
    const tail = [];
    const pipe = (buf) => {
      const s = buf.toString();
      // the world is the last step and it is the one that cannot be timed from
      // outside: the game itself says when it has joined one
      if (this.relaunchAskedAt && !this.relaunchReady && /Loaded \d+ advancements|Preparing spawn area: 100%/.test(s)) {
        this.relaunchReady = true;
        this.onProgress({ phase: 'relaunch', step: 'ready', percent: 100 });
        this.onLog('RELAUNCH world ready ' + (this.relaunchAskedAt ? Math.round((Date.now() - this.relaunchAskedAt) / 100) / 10 + 's after the request' : ''));
      }
      writeGameLog(s);
      this.onLog(s);
      s.split(/\r?\n/).filter(Boolean).forEach((line) => { tail.push(line.trim()); if (tail.length > 12) tail.shift(); });
    };
    child.stdout.on('data', pipe);
    child.stderr.on('data', pipe);
    // "we sent the command" is not "the game is up". The launcher says GAME
    // RUNNING only when the game's own window exists: a process that survives a
    // few seconds can still be a game that dies before it ever draws, and that
    // false claim is what the player sees as a flash of green followed by
    // nothing. One watcher process polls the window handle and exits on its own.
    const startedAt = Date.now();
    let announced = false;
    const announceRunning = (why) => {
      // this.child is nulled when the started process exits, and the recovery for
      // exactly that case announces from here: a null child means "no newer launch
      // took over", not "this one is stale".
      if (announced) return;
      if (this.child !== child && this.child !== null) return;
      announced = true;
      this.onLog('game is up (' + why + '): pid=' + child.pid + ' after ' + Math.round((Date.now() - startedAt) / 1000) + 's');
      this.onProgress({ phase: 'relaunch', step: this.relaunchWorld ? 'loading' : 'ready', percent: 74 });
      if (this.relaunchAskedAt) {
        // the number that decides whether this feels like nothing happened: from the
        // player pressing the button to the game window being up again
        this.onLog('RELAUNCH window up ' + Math.round((Date.now() - this.relaunchAskedAt) / 100) / 10 + 's after the request, world=' + this.relaunchWorld);
        this.relaunchAskedAt = null;
      }
      this.onProgress({ phase: 'running', label: 'Minecraft is running', pid: child.pid, percent: 100 });
    };
    let aliveCheck = null;
    let watcher = null;
    if (process.platform === 'win32') {
      const watchScript = [
        "$ErrorActionPreference='SilentlyContinue';",
        "$p=Get-Process -Id " + child.pid + ";",
        "$deadline=(Get-Date).AddSeconds(180);",
        "while($p -and -not $p.HasExited -and $p.MainWindowHandle -eq 0 -and (Get-Date) -lt $deadline){",
        "  Start-Sleep -Milliseconds 600; $p.Refresh() }",
        "if($p -and -not $p.HasExited -and $p.MainWindowHandle -ne 0){ 'WINDOW' }",
        "elseif($p -and -not $p.HasExited){ 'ALIVE' } else { 'GONE' }"
      ].join(' ');
      watcher = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', watchScript],
        { windowsHide: true, timeout: 200000 },
        (err, stdout) => {
          const out = String(stdout || '').trim();
          if (out === 'WINDOW') { announceRunning('window is open'); return; }
          if (out === 'ALIVE') { announceRunning('process alive for 3 minutes, no window handle'); return; }
          this.onLog('window watcher: the game process ended before any window appeared');
        });
      if (watcher && watcher.unref) watcher.unref();
    } else {
      // other platforms: no window handle to ask for, so keep the old process check
      aliveCheck = setTimeout(() => { announceRunning('process alive after 4s'); }, 4000);
      if (aliveCheck.unref) aliveCheck.unref();
    }
    // A process that exits is not a launch that failed: on Windows the process
    // the launcher starts can hand the game off and die while the game itself
    // keeps running and opens its window a moment later. So a non-zero exit is
    // only the beginning of the question - a window is the answer.
    const windowExists = (cb) => {
      if (process.platform !== 'win32') return cb(false);
      const probe = [
        "$ErrorActionPreference='SilentlyContinue';",
        "$w=Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and ($_.ProcessName -match 'java|minecraft') };",
        "if($w){ 'WINDOW' } else { 'NONE' }"
      ].join(' ');
      // A cold powershell on an older Windows box with antivirus watching it can
      // take longer than 15 seconds. The old 15s timeout then answered "no window"
      // for a launch that was fine, and the launcher called a healthy game a
      // failure. Ask again before believing a timeout.
      const ask = (attempt) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', probe],
        { windowsHide: true, timeout: 45000 }, (err, stdout) => {
          const out = String(stdout || '').trim();
          if (out === 'WINDOW' || out === 'NONE') { cb(out === 'WINDOW'); return; }
          if (attempt < 2) { setTimeout(() => ask(attempt + 1), 3000); return; }
          cb(false);
        });
      ask(1);
    };
    // after a failure has been shown, keep looking for the window for a minute:
    // a message the game itself contradicts is worse than no message
    const recoverIfWindowAppears = () => {
      if (process.platform !== 'win32') return;
      let tries = 0;
      const t = setInterval(() => {
        tries += 1;
        if (tries > 20) { clearInterval(t); return; }
        windowExists((found) => {
          if (!found) return;
          clearInterval(t);
          this.onLog('a game window appeared after the failure was shown - clearing it');
          this.onProgress({ phase: 'running', label: 'Minecraft is running', percent: 100, recovered: true });
        });
      }, 3000);
      if (t.unref) t.unref();
    };
    child.on('exit', (code) => {
      this.forgetGame();
      if (aliveCheck) clearTimeout(aliveCheck);
      if (watcher) { try { watcher.kill(); } catch (e) {} }
      this.child = null;
      logStream.end();
      const lived = Date.now() - startedAt;
      // The install asked for a restart: the mod wrote down which world it was in
      // before it quit, and this is where the launcher picks that up and puts the
      // player back without a single press in between.
      const relaunch = this.takeRelaunchRequest(gameDir);
      if (relaunch && !this._stopped) {
        if (!this.lastLaunch) {
          this.onLog('RELAUNCH asked for world ' + relaunch.world + ' but this window has no record of the launch to repeat');
          this.onProgress({ phase: 'exited', label: 'Minecraft closed', code, percent: 100 });
          return;
        }
        const askedAt = Number(relaunch.at) || Date.now();
        this.onLog('RELAUNCH asked by the game: world=' + relaunch.world + ', reason=' + (relaunch.reason || 'restart to load a mod'));
        // the player sees one screen: the mod being prepared. Nothing on it says
        // restart, because from their side nothing is restarting - it is still
        // the same install, and the game coming back is part of it.
        this.onProgress({ phase: 'relaunch', step: 'preparing', percent: 6 });
        setTimeout(() => {
          this._launch(Object.assign({}, this.lastLaunch, { quickPlayWorld: relaunch.world }))
            .then(() => this.onLog('RELAUNCH spawned ' + (Date.now() - askedAt) + 'ms after the request'))
            .catch((e) => {
              // the one case the player has to be told about: the game did not come
              // back, and pretending otherwise would leave them waiting on nothing
              this.onLog('RELAUNCH failed: ' + (e && e.message));
              this.onProgress({ phase: 'relaunch', step: 'failed', why: (e && e.message) || 'the game did not start' });
              this.onProgress({ phase: 'exited', label: 'Minecraft closed', code, percent: 100 });
            });
        }, 300);
        this.relaunchAskedAt = askedAt;
        this.relaunchWorld = relaunch.world;
        this.relaunchReady = false;
        return;
      }
      if (this._stopped) {
        this._stopped = false;
        this.onProgress({ phase: 'exited', label: 'Minecraft closed', code, percent: 100, stopped: true });
        return;
      }
      // A process that exits in seconds did not play the game, whatever its exit
      // code says. This used to ask only when the code was non-zero, so a game
      // that died in two seconds with code 0 fell through to "Ready to play".
      if (lived < 30000) {
        // the process is gone, but the game may have been handed off
        windowExists((found) => {
          if (found) { announceRunning('window is open although the started process exited'); return; }
          this.reportLaunchFailure({ code, lived, tail, logStream, gameDir, p });
          recoverIfWindowAppears();
        });
        return;
      }
      this.onProgress({ phase: 'exited', label: 'Minecraft closed', code, percent: 100 });
    });
    child.on('error', (e) => {
      this.forgetGame();
      this.child = null;
      const msg = e.code === 'ENOENT'
        ? 'java.exe was not found at ' + java.path
        : (e.code === 'EACCES' ? 'Windows refused to run ' + java.path + ' (permission denied)' : e.message);
      this.onLog('spawn error: ' + (e.code || '') + ' ' + e.message);
      this.onProgress({ phase: 'error', label: msg });
    });
    return { pid: child.pid, java: java.path, javaDownloaded: java.downloaded, args: args.length };
  }

  // The one place a launch is called failed. It runs only after the window
  // question has been asked and answered, and it names the file the reason is in.
  reportLaunchFailure({ code, lived, tail, logStream, gameDir, p }) {
    this.onLog('game exited early: code=' + code + ' after ' + Math.round(lived / 1000) + 's and no game window');
    const why = tail.filter((l) => /error|exception|denied|not found/i.test(l)).slice(-2).join(' / ') || tail.slice(-2).join(' / ');
    const gameLog = path.join(p.logs, path.basename(logStream.path || 'game.log'));
    const latest = path.join(gameDir, 'logs', 'latest.log');
    const crashDir = path.join(gameDir, 'crash-reports');
    let crashFile = '';
    try {
      const f = fs.readdirSync(crashDir).filter((n) => /crash-.*\.txt$/.test(n)).sort().pop();
      if (f) crashFile = path.join(crashDir, f);
    } catch (e) { crashFile = ''; }
    const where = ' - log: ' + gameLog + (crashFile ? ' | crash report: ' + crashFile : ' | game log: ' + latest);
    this.onLog('game log file: ' + gameLog + (crashFile ? ' crash report: ' + crashFile : ''));
    this.onProgress({
      phase: 'error',
      // the window writes the sentence in the player's language; this side sends
      // the facts. The label stays for launcher.log, which is read by us.
      reason: 'closed-early',
      exitCode: code === null || code === undefined ? null : code,
      why: why ? String(why).slice(0, 160) : '',
      label: 'Minecraft closed right after starting (code ' + code + ')' + (why ? ': ' + why.slice(0, 160) : '') + where,
      logFile: gameLog,
      crashFile: crashFile || null
    });
  }

  watchGameLog(logFile, modsDir) {
    let seen = 0;
    let reported = false;
    let ticks = 0;
    const wanted = /Loading \d+ mods|apexmenu|Incompatible mods|Failed to load|Could not load|Mixin apply failed|UnsupportedClassVersionError/i;
    const timer = setInterval(() => {
      ticks += 1;
      if (ticks > 40) { clearInterval(timer); return; }
      let text = '';
      try { text = fs.readFileSync(logFile, 'utf8'); } catch (e) { return; }
      const lines = text.split(/\r?\n/);
      if (lines.length > seen) {
        const fresh = lines.slice(seen);
        seen = lines.length;
        fresh.filter((l) => wanted.test(l)).forEach((l) => this.onLog('GAMELOG ' + l.trim().slice(0, 300)));
        const m = text.match(/Loading (\d+) mods/);
        if (m && !reported) {
          reported = true;
          const count = parseInt(m[1], 10);
          let onDisk = 0;
          try { onDisk = fs.readdirSync(modsDir).filter((n) => /\.jar$/i.test(n)).length; } catch (e) {}
          this.onLog('GAMELOG fabric loaded ' + count + ' mod(s), ' + onDisk + ' jar(s) in the mods folder');
          this.onProgress({ phase: 'mods', label: 'Fabric loaded ' + count + ' mods', count: count, onDisk: onDisk, percent: 100 });
        }
      }
      if (reported && seen > 40) clearInterval(timer);
    }, 1500);
    if (timer.unref) timer.unref();
  }

  /* ---------------------------------------------------- the game that outlives us
     One file, one pid, deleted when the process ends. It is not a lock: it is
     the answer to "is a game running" for a launcher that did not start it.

     A recorded pid is only believed when the OS agrees about who holds it: the
     process exists, its start time is the moment we spawned it, and its command
     line names the folder we launched into. "It is java" is not enough - a
     Gradle daemon, an IDE, a server or another launcher's game all pass that -
     and after a reboot a recycled pid would be adopted and STOP would signal
     something that is not our game. Nothing here sends a signal to a pid that
     has not passed every check. */
  gameStatePath() { return path.join(this.baseDir, 'game-running.json'); }

  rememberGame(pid, versionId, profileId, gameDir) {
    try {
      // written whole and then renamed: a reader must never see half a record,
      // because half a record is a stale record and stale means "delete it"
      const tmp = this.gameStatePath() + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({
        pid: pid,
        versionId: versionId || null,
        profileId: profileId || null,
        gameDir: gameDir || null,
        startedAt: Date.now()
      }));
      fs.renameSync(tmp, this.gameStatePath());
    } catch (e) {
      // a record that cannot be written is the bug this was written for: the next
      // window would show PLAY over a running game. Say it, do not fail quietly.
      const why = e && e.message ? e.message : String(e);
      this.onLog('ERROR could not record the running game: ' + why);
      this.onNotice({ kind: 'game-unrecorded', why: why });
    }
  }

  forgetGame() {
    try { fs.rmSync(this.gameStatePath(), { force: true }); } catch (e) {}
  }

  // When the OS says the process started, in epoch ms, or null when it will not say.
  processStartMs(pid) {
    if (process.platform === 'linux') {
      try {
        const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
        // the command name can hold spaces and brackets: split after the last ')'
        const rest = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
        const startTicks = Number(rest[19]);                  // field 22 of /proc/<pid>/stat
        const boot = Number((fs.readFileSync('/proc/stat', 'utf8').match(/^btime (\d+)$/m) || [])[1]);
        if (!isFinite(startTicks) || !isFinite(boot)) return Promise.resolve(null);
        return Promise.resolve(boot * 1000 + (startTicks / 100) * 1000);   // USER_HZ is 100
      } catch (e) { return Promise.resolve(null); }
    }
    if (process.platform === 'win32') {
      const js = "try { [int64]((Get-Process -Id " + Number(pid) + ").StartTime.ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds } catch { '' }";
      return ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', js]).then((out) => {
        const n = Number(String(out).trim());
        return isFinite(n) && n > 0 ? n : null;
      });
    }
    return ask('ps', ['-o', 'lstart=', '-p', String(pid)]).then((out) => {
      const t = Date.parse(String(out).trim());
      return isFinite(t) ? t : null;
    });
  }

  processCmdline(pid) {
    if (process.platform === 'linux') {
      try { return Promise.resolve(fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').replace(/\0/g, ' ').trim()); }
      catch (e) { return Promise.resolve(null); }
    }
    if (process.platform === 'win32') {
      const js = "try { (Get-CimInstance Win32_Process -Filter \"ProcessId = " + Number(pid) + "\").CommandLine } catch { '' }";
      return ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', js]).then((out) => String(out || '').trim() || null);
    }
    return ask('ps', ['-o', 'command=', '-p', String(pid)]).then((out) => String(out || '').trim() || null);
  }

  async runningGame() {
    let rec = null;
    let raw = null;
    try { raw = fs.readFileSync(this.gameStatePath(), 'utf8'); } catch (e) { return null; }
    try { rec = JSON.parse(raw); } catch (e) {
      // a record that will not parse cannot be corroborated either: it goes
      this.onLog('ignoring the recorded game: the file is not readable as JSON');
      this.forgetGame();
      return null;
    }
    const pid = rec && rec.pid;
    // a negative pid is a process group: signal 0 would probe every member
    if (!Number.isInteger(pid) || pid <= 0) { this.forgetGame(); return null; }
    // "proved not ours" and "could not prove anything" are two different answers
    // and must not share a code path. A record we cannot check is kept: deleting
    // it would let PLAY start a second game over a live one, which is the bug the
    // whole file exists to prevent. A record we can prove is not ours is deleted.
    const drop = (why) => {
      this.onLog('ignoring the recorded game pid ' + pid + ': ' + why);
      this.forgetGame();
      return null;
    };
    const recAt = Number(rec.startedAt);
    const unproven = (why) => {
      // The age rule belongs here and only here. It used to sit in front of every
      // check, so a real game left running overnight was dropped before anything
      // looked at it: PLAY showed, STOP signalled nothing, and PLAY started a
      // second JVM in the same profile folder with the same session.lock. Every
      // other rule fails closed; this one now only ever acts as an escape from a
      // record that cannot be checked at all.
      if (isFinite(recAt) && recAt > 0 && Date.now() - recAt > 12 * 60 * 60 * 1000) {
        return drop('the record is more than 12 hours old and could not be checked');
      }
      this.onLog('keeping the recorded game pid ' + pid + ' but not acting on it: ' + why);
      return { pid: pid, unproven: true, why: why };
    };
    // the process itself is the one thing we can always ask. Gone is gone - a
    // definite answer, so the record goes with it. Anything other than ESRCH
    // (EPERM included) means we do not know, and "do not know" is not "gone".
    try { process.kill(pid, 0); } catch (e) {
      const code = e && e.code;
      if (code === 'ESRCH') return drop('no such process');
      if (code !== 'EPERM') return unproven('the OS would not say whether it exists (' + (code || 'no errno') + ')');
    }
    // The command line is readable on every platform, and it answers the question
    // that matters: is the process holding this pid a game at all? A pid the OS
    // handed out again belongs to something else entirely, and that is provable
    // here - so the record goes and PLAY starts, instead of sending the player to
    // a Settings button to make his own launcher work.
    const earlyCmd = await this.processCmdline(pid);
    // an empty command line is a real answer, not a missing one: a process that has
    // exited but not been reaped still answers signal 0 and has nothing in
    // /proc/<pid>/cmdline. That is a dead game, and the record goes with it.
    if (earlyCmd !== null && earlyCmd !== undefined) {
      if (!earlyCmd.trim()) {
        return drop('the process has no command line, so it has already exited');
      }
      // A command line that does not look like a game is NOT proof on its own: the
      // OS reuses pids, but the launcher also cannot be sure what an older record
      // was written by. So this stays an unproven record, which fails closed and
      // keeps the player from starting a second game over a live one.
    }
    const started = await this.processStartMs(pid);
    if (!started) return unproven('the OS would not say when it started');
    // a record with no start time is indeterminate, not "not ours": 1.7.9 wrote
    // no gameDir and older builds may have written nothing at all
    if (!isFinite(recAt) || recAt <= 0) return unproven('the record has no start time');
    // the record is written within a second of the spawn, so 15s covers a slow
    // first write and the OS's clock granularity. A pid the OS handed out that
    // close to our own spawn cannot be a process that has been up for hours.
    if (Math.abs(started - recAt) > 15000) {
      return drop('it started at ' + new Date(started).toISOString() + ', the record says ' + new Date(recAt).toISOString());
    }
    const cmd = await this.processCmdline(pid);
    if (!cmd) return unproven('its command line could not be read');
    const dir = rec.gameDir ? String(rec.gameDir) : '';
    // the 1.7.9 record has no gameDir, so an upgraded machine would otherwise
    // have its record deleted at first boot and PLAY would start a second game
    if (!dir) return unproven('the record has no game folder (written by an older launcher)');
    // Deliberate: this is a plain substring test against the gameDir string we
    // passed to spawn, not a comparison of two resolved paths. The launcher hands
    // the child "--gameDir <dir>" itself, so the same bytes come back in the
    // command line; normalising one side (realpath, case folding, separator
    // rewriting) would only create a way for the two to disagree. If they ever
    // do disagree the answer is "not ours", which is the safe direction: nothing
    // is signalled and the record is deleted.
    if (cmd.indexOf(dir) === -1) return drop('it is not running in ' + dir);
    this.onLog('adopted the game from an earlier launcher (pid ' + pid + ', up ' +
      Math.round((Date.now() - started) / 60000) + ' min, ' + dir + ')');
    return { pid: pid, versionId: rec.versionId || null, profileId: rec.profileId || null, gameDir: dir, startedAt: recAt };
  }

  async stop() {
    // A launch he ended is not a crash. Without this flag the exit handler ran
    // the window check, found no window, and told him the game had failed right
    // after starting - every time he pressed STOP on a slow launch.
    this._stopped = true;
    if (this.child) { this.child.kill(); this.child = null; return true; }
    const adopted = await this.runningGame();
    if (!adopted || adopted.unproven) {
      // fail closed: a pid that did not pass the checks never gets a signal, and
      // the log says so rather than stopping something that is not our game
      this.onLog('STOP: no game could be corroborated, so nothing was signalled');
      return false;
    }
    try { process.kill(adopted.pid); } catch (e) {
      this.onLog('could not stop pid ' + adopted.pid + ': ' + (e && e.message ? e.message : e));
      return false;
    }
    // The record is NOT deleted here. The JVM saves and exits over several
    // seconds, and deleting now would show PLAY while Minecraft is still shutting
    // down - a click in that window starts a second JVM in the same profile
    // folder. The next runningGame() finds no such process and clears the record
    // itself, which is how the child branch already behaves.
    this.onProgress({ phase: 'exited', label: 'Minecraft closed', stopped: true, percent: 100 });
    return true;
  }
}

module.exports = { Launcher };
