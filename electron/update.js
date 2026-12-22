'use strict';
// Launcher self-update.
//
// Reads our own latest release from the GitHub API, compares it with the running
// version, and hands the setup asset to the window. Every failure path is silent:
// a launcher that cannot reach GitHub must start exactly as it would have.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn } = require('child_process');

// The installers live in ApexLauncher (v2.2.1-v2.2.3), and its own release link has
// always been ApexLauncher/releases/latest. Pointing the check at ApexClient, which
// has no releases, made self-update find nothing at all.
const REPO = 'ahmohu123-ctrl/ApexLauncher';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;

function numeric(version) {
  return String(version || '').replace(/^v/i, '').split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
}

// true when candidate is newer than current, comparing component by component
function isNewer(candidate, current) {
  const a = numeric(candidate);
  const b = numeric(current);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

function getJson(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      timeout: timeoutMs || 6000,
      headers: { 'user-agent': 'ApexClient', accept: 'application/vnd.github+json' },
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('HTTP ' + res.statusCode));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function download(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { headers: { 'user-agent': 'ApexClient' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlink(dest, () => {});
        download(res.headers.location, dest, onProgress).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        file.close();
        reject(new Error('HTTP ' + res.statusCode));
        return;
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let done = 0;
      res.on('data', (chunk) => {
        done += chunk.length;
        if (onProgress) onProgress(total ? done / total : 0, done, total);
      });
      res.pipe(file);
      file.on('finish', () => file.close(() => {
      // a truncated download was counted as a finished update: the installer then
      // refused to run, or worse, ran half a file
      if (total > 0 && done !== total) { reject(new Error('The update download stopped early (' + done + ' of ' + total + ' bytes). Try again.')); return; }
      resolve({ bytes: done, total });
    }));
      file.on('error', reject);
    }).on('error', (err) => { file.close(); reject(err); });
  });
}

class Updater {
  constructor(currentVersion) {
    this.currentVersion = currentVersion;
    this.release = null;
    this.downloadedPath = null;
  }

  // Never throws. A null answer means "nothing to say", which is what a missing
  // network, a rate limit or a malformed release all look like to the window.
  async check() {
    try {
      const release = await getJson(API);
      const tag = release.tag_name || release.name || '';
      if (!isNewer(tag, this.currentVersion)) {
        return null;
      }
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const setup = assets.find((a) => /setup.*\.exe$/i.test(a.name))
        || assets.find((a) => /\.exe$/i.test(a.name));
      if (!setup) {
        return null;
      }
      this.release = {
        version: String(tag).replace(/^v/i, ''),
        tag,
        url: setup.browser_download_url,
        name: setup.name,
        size: setup.size,
        notes: release.body || '',
        page: release.html_url,
      };
      return this.release;
    } catch (e) {
      return null;
    }
  }

  async download(onProgress) {
    if (!this.release) {
      return { ok: false, error: 'no update to download' };
    }
    const dir = path.join(os.tmpdir(), 'apex-update');
    await fsp.mkdir(dir, { recursive: true });
    const dest = path.join(dir, this.release.name);
    const out = await download(this.release.url, dest, onProgress);
    this.downloadedPath = dest;
    return { ok: true, path: dest, bytes: out.bytes };
  }

  // Starts the installer and returns immediately; the caller quits the app.
  run() {
    if (!this.downloadedPath || !fs.existsSync(this.downloadedPath)) {
      return { ok: false, error: 'nothing downloaded' };
    }
    if (process.platform !== 'win32') {
      return { ok: false, error: 'the setup runs on Windows only', path: this.downloadedPath };
    }
    const child = spawn(this.downloadedPath, [], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true, started: true };
  }
}

module.exports = { Updater, isNewer };
