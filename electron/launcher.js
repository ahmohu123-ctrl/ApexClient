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

const VERSION_MANIFEST = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';
const RESOURCES = 'https://resources.download.minecraft.net/';
const ADOPTIUM = () => 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jre&os=' + (process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux') + '&vendor=eclipse';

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

function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'ApexClient/1.0' } }, (res) => {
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
    }).on('error', reject);
  });
}

function download(url, dest, onBytes) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + '.part';
    const file = fs.createWriteStream(tmp);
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
        res.on('data', (chunk) => onBytes && onBytes(chunk.length));
        res.pipe(file);
        file.on('finish', () => file.close(() => { fs.renameSync(tmp, dest); resolve(dest); }));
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
  async prepare(id, opts = {}) {
    const v = await this.versionJson(id);
    const p = this.paths;
    const jobs = [];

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
        await download(assetIndex.url, idxFile, () => {});
      }
      const index = JSON.parse(await fsp.readFile(idxFile, 'utf8'));
      assetObjects = Object.values(index.objects || {}).map((o) => ({
        url: RESOURCES + o.hash.slice(0, 2) + '/' + o.hash,
        dest: path.join(p.objects, o.hash.slice(0, 2), o.hash),
        size: o.size,
        label: 'asset ' + o.hash.slice(0, 8)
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
    const worker = async () => {
      while (queue.length) {
        const job = queue.shift();
        try {
          if (await exists(job.dest)) {
            const st = fs.statSync(job.dest);
            if (!job.size || st.size === job.size) { done += st.size || job.size || 0; emit(job.label); continue; }
          }
          await download(job.url, job.dest, (n) => { done += n; emit(job.label); });
          if (!job.size) done += 1;
        } catch (e) {
          this.onLog('skip ' + job.label + ': ' + e.message);
        }
        emit(job.label);
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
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
  async findJava() {
    const candidates = [];
    if (process.env.JAVA_HOME) candidates.push(path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));
    const own = path.join(this.paths.java, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    candidates.push(own);
    if (process.platform === 'win32') {
      const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env['LOCALAPPDATA']].filter(Boolean);
      for (const root of roots) {
        for (const vendor of ['Eclipse Adoptium', 'Java', 'Microsoft', 'Amazon Corretto', 'Zulu', 'BellSoft']) {
          const dir = path.join(root, vendor);
          if (!fs.existsSync(dir)) continue;
          for (const sub of fs.readdirSync(dir)) {
            const exe = path.join(dir, sub, 'bin', 'java.exe');
            if (fs.existsSync(exe)) candidates.push(exe);
          }
        }
      }
    } else {
      for (const c of ['/usr/bin/java', '/usr/local/bin/java']) if (fs.existsSync(c)) candidates.push(c);
    }
    for (const c of candidates) {
      const major = await this.javaMajor(c);
      if (major && major >= 21) return { path: c, major, downloaded: false };
    }
    return null;
  }

  javaMajor(exe) {
    return new Promise((resolve) => {
      execFile(exe, ['-version'], { timeout: 8000 }, (err, stdout, stderr) => {
        const out = String(stderr || '') + String(stdout || '');
        const m = out.match(/version "(\d+)(?:\.(\d+))?/);
        if (!m) return resolve(null);
        const major = parseInt(m[1], 10) === 1 ? parseInt(m[2] || '0', 10) : parseInt(m[1], 10);
        resolve(major);
      });
    });
  }

  async ensureJava() {
    const found = await this.findJava();
    if (found) return found;
    this.onProgress({ phase: 'java', label: 'Downloading Java 21', percent: 0 });
    const data = await getJson(ADOPTIUM());
    const pkg = data && data[0] && data[0].binary && data[0].binary.package;
    if (!pkg || !pkg.link) throw new Error('No Java 21 build available for this platform');
    const zip = path.join(this.paths.java, 'jre21.zip');
    await download(pkg.link, zip, () => {});
    fs.mkdirSync(this.paths.java, { recursive: true });
    await extract(zip, { dir: this.paths.java });
    const entries = fs.readdirSync(this.paths.java).filter((n) => n.startsWith('jdk') || n.startsWith('jre'));
    for (const e of entries) {
      const exe = path.join(this.paths.java, e, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (fs.existsSync(exe)) return { path: exe, major: 21, downloaded: true };
    }
    throw new Error('Java extracted but no java executable found');
  }

  // ----------------------------------------------------------------- launch
  async launch({ versionId, username, memoryMb = 2048, uuid, accessToken = '0', userType = 'legacy' }) {
    if (this.child) throw new Error('A game is already running');
    const id = versionId;
    const prep = await this.prepare(id);
    const v = prep.version;
    const java = await this.ensureJava();
    const p = this.paths;

    const gameDir = path.join(p.base, 'game');
    fs.mkdirSync(gameDir, { recursive: true });
    fs.mkdirSync(p.logs, { recursive: true });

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

    const args = ['-Xmx' + memoryMb + 'M', '-Xms512M', '-Djava.library.path=' + prep.nativesDir];

    if (v.logging && v.logging.client && v.logging.client.file) {
      const logFile = path.join(p.assets, 'log_configs', v.logging.client.file.id);
      try {
        if (!(await exists(logFile))) await download(v.logging.client.file.url, logFile, () => {});
        args.push(fill(v.logging.client.argument).replace('${path}', logFile));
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

    const mainClass = v.mainClass || 'net.minecraft.client.main.Main';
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
      throw new Error('Java was not found at ' + java.path + '. Set JAVA_HOME to a Java 21 install, or let the launcher download one.');
    }
    this.onLog('java: ' + java.path + (java.downloaded ? ' (downloaded by the launcher)' : ' (found on this machine)'));
    this.onLog('cwd: ' + gameDir);
    this.onLog('classpath: ' + prep.classpath.split(process.platform === 'win32' ? ';' : ':').length +
      ' entries, separator "' + (process.platform === 'win32' ? ';' : ':') + '", ' + prep.classpath.length + ' chars');
    this.onLog('cmd: ' + [java.path].concat(args).map((a) => (/\s/.test(a) ? '"' + a + '"' : a)).join(' '));
    this.onProgress({ phase: 'launching', label: 'Starting Minecraft ' + id, percent: 100 });
    const child = spawn(java.path, args, { cwd: gameDir, windowsHide: true });
    this.child = child;
    const logStream = fs.createWriteStream(path.join(p.logs, 'game-' + Date.now() + '.log'), { flags: 'a' });
    const pipe = (buf) => { const s = buf.toString(); logStream.write(s); this.onLog(s); };
    child.stdout.on('data', pipe);
    child.stderr.on('data', pipe);
    child.on('exit', (code) => {
      this.child = null;
      logStream.end();
      this.onProgress({ phase: 'exited', label: 'Minecraft closed', code, percent: 100 });
    });
    child.on('error', (e) => {
      this.child = null;
      const msg = e.code === 'ENOENT'
        ? 'java.exe was not found at ' + java.path
        : (e.code === 'EACCES' ? 'Windows refused to run ' + java.path + ' (permission denied)' : e.message);
      this.onLog('spawn error: ' + (e.code || '') + ' ' + e.message);
      this.onProgress({ phase: 'error', label: msg });
    });
    return { pid: child.pid, java: java.path, javaDownloaded: java.downloaded, args: args.length };
  }

  stop() {
    if (this.child) { this.child.kill(); this.child = null; return true; }
    return false;
  }
}

module.exports = { Launcher };
