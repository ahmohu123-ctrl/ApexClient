'use strict';
// Two mods that cannot live together, or a mod built for another Minecraft version,
// are the two ways a profile "just stops working" with nothing in the log that a
// player can read. This reads what every jar in a profile says about itself and
// reports the clashes in words that name the files.
const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');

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
        } else zip.readEntry();
      });
      zip.on('end', () => finish(null));
      zip.on('error', () => finish(null));
      zip.readEntry();
    });
  });
}

function tomlSection(text, header) {
  // the [dependencies.<modid>] blocks Forge and NeoForge use
  const out = [];
  const lines = text.split(/\r?\n/);
  let inBlock = false;
  let cur = null;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('[')) {
      inBlock = t === header;
      if (inBlock) { cur = {}; out.push(cur); }
      continue;
    }
    if (!inBlock || !t || t.startsWith('#')) continue;
    const m = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(t);
    if (m && cur) cur[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function tomlTop(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('[')) continue;
    const m = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(t);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function splitVersion(v) {
  return String(v || '')
    .replace(/[^0-9.].*$/, '')
    .split('.')
    .map((n) => parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));
}

function cmp(a, b) {
  const A = splitVersion(a);
  const B = splitVersion(b);
  for (let i = 0; i < Math.max(A.length, B.length); i += 1) {
    const x = A[i] || 0;
    const y = B[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Does a Minecraft version satisfy what the mod declares? Handles the shapes that
 * actually appear in jars: "*", "1.21.11", "1.21.x", "1.21.*", ">=1.21 <1.22",
 * ">=1.21.1", "~1.21", "^1.21" and Forge's "[1.21.1,1.22)".
 */
function mcMatches(version, range) {
  const r = String(range || '').trim();
  if (!r || r === '*') return true;
  if (r.startsWith('[') || r.startsWith('(')) {
    const inner = r.replace(/^[[(]/, '').replace(/[)\]]$/, '');
    const [lo, hi] = inner.split(',').map((s) => s.trim());
    if (lo && cmp(version, lo) < 0) return false;
    if (hi && cmp(version, hi) >= 0) return false;
    return true;
  }
  const parts = r.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return parts.every((p) => mcMatches(version, p));
  const m = /^(>=|<=|>|<|=|~|\^)?\s*(.+)$/.exec(r);
  if (!m) return true;
  const op = m[1] || '';
  let target = m[2].trim();
  const wildcard = /[xX*]/.test(target);
  const base = target.replace(/[xX*]/g, '0');
  if (wildcard) {
    // "1.21.x" means the 1.21 line: same major.minor, any patch
    const a = splitVersion(version);
    const b = splitVersion(base);
    for (let i = 0; i < b.length - 1; i += 1) if ((a[i] || 0) !== b[i]) return false;
    return true;
  }
  const c = cmp(version, target);
  switch (op) {
    case '>=': return c >= 0;
    case '<=': return c <= 0;
    case '>': return c > 0;
    case '<': return c < 0;
    case '~': return c >= 0 && cmp(version, target.split('.').slice(0, 2).join('.') + '.999') <= 0;
    case '^': return c >= 0 && cmp(version, String(splitVersion(target)[0]) + '.999.999') <= 0;
    default: return c === 0 || cmp(version, base) === 0;
  }
}

async function readMod(jarPath) {
  const entry = await readEntry(jarPath, ['fabric.mod.json', 'META-INF/mods.toml', 'META-INF/neoforge.mods.toml', 'quilt.mod.json']);
  const file = path.basename(jarPath);
  if (!entry) return { file, id: null, name: null, version: null, minecraft: null, depends: {}, breaks: {}, loader: null, unreadable: true };
  try {
    if (entry.name === 'fabric.mod.json' || entry.name === 'quilt.mod.json') {
      const j = JSON.parse(entry.text);
      const meta = entry.name === 'quilt.mod.json' ? ((j.quilt_loader && j.quilt_loader.metadata) || {}) : j;
      const deps = j.depends || {};
      const breaks = j.breaks || {};
      const mc = typeof deps.minecraft === 'string' ? deps.minecraft : (Array.isArray(deps.minecraft) ? deps.minecraft.join(' ') : null);
      return {
        file,
        id: meta.id || null,
        name: meta.name || meta.id || file,
        version: meta.version || null,
        minecraft: mc,
        depends: deps,
        breaks,
        loader: entry.name === 'quilt.mod.json' ? 'quilt' : 'fabric'
      };
    }
    const top = tomlTop(entry.text);
    const depsBlocks = tomlSection(entry.text, '[dependencies.apexmenu]');
    // Forge puts every mod's dependencies in blocks named after the mod id; the one
    // we care about is the mod's own, and modId in the top section names it
    const deps = {};
    const breaks = {};
    for (const block of tomlSectionAll(entry.text)) {
      if (block.modId) deps[block.modId] = block.versionRange || '*';
      if (block.type === 'incompatible' && block.modId) breaks[block.modId] = block.versionRange || '*';
    }
    const mc = deps.minecraft || null;
    return {
      file,
      id: top.modId || null,
      name: top.displayName || top.modId || file,
      version: top.version || null,
      minecraft: mc,
      depends: deps,
      breaks,
      loader: entry.name === 'META-INF/neoforge.mods.toml' ? 'neoforge' : 'forge'
    };
  } catch (e) {
    return { file, id: null, name: file, version: null, minecraft: null, depends: {}, breaks: {}, loader: null, unreadable: true };
  }
}

function tomlSectionAll(text) {
  const out = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('[')) { cur = {}; out.push(cur); continue; }
    if (!cur || !t || t.startsWith('#')) continue;
    const m = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(t);
    if (m) cur[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

/**
 * Reads every jar in a profile and reports what cannot work together. Every finding
 * names the files and the version, so the screen can say it without guessing.
 */
async function analyze(profileDir, { mcVersion, loader } = {}) {
  const modsDir = path.join(profileDir, 'mods');
  let names = [];
  try { names = fs.readdirSync(modsDir); } catch (e) { return { mods: [], findings: [] }; }
  const jars = names.filter((n) => /\.jar$/i.test(n)).map((n) => path.join(modsDir, n));
  const mods = [];
  for (const jar of jars) mods.push(await readMod(jar));

  const findings = [];
  const byId = new Map();
  for (const m of mods) {
    if (!m.id) continue;
    if (!byId.has(m.id)) byId.set(m.id, []);
    byId.get(m.id).push(m);
  }

  // 1. the same mod twice
  for (const [id, list] of byId) {
    if (list.length > 1) {
      findings.push({ code: 'duplicate', level: 'error', id, files: list.map((m) => m.file), versions: list.map((m) => m.version) });
    }
  }

  // 2. a jar built for a different Minecraft version
  if (mcVersion) {
    for (const m of mods) {
      if (!m.minecraft) continue;
      if (!mcMatches(mcVersion, m.minecraft)) {
        findings.push({ code: 'wrong_minecraft', level: 'error', id: m.id, file: m.file, name: m.name, wants: m.minecraft, minecraft: mcVersion });
      }
    }
  }

  // 3. a required dependency no jar provides.
  // Fabric API ships as one jar that provides dozens of fabric-* modules, so a
  // dependency on fabric-screen-api-v1 is not a missing mod - it is Fabric API. Those
  // are collected per mod and reported once as "needs Fabric API" when it is absent,
  // which is the thing the player can act on.
  const builtin = new Set(['minecraft', 'java', 'fabricloader', 'fabric-loader', 'forge', 'neoforge', 'quilt_loader', 'apexmenu']);
  const hasFabricApi = byId.has('fabric-api') || byId.has('fabric_api');
  const needsFabricApi = [];
  for (const m of mods) {
    for (const [dep, range] of Object.entries(m.depends || {})) {
      if (builtin.has(dep)) continue;
      if (/^fabric-/.test(dep)) {
        if (!hasFabricApi) needsFabricApi.push({ mod: m, dep });
        continue;
      }
      const have = byId.get(dep);
      if (!have) {
        findings.push({ code: 'missing_dependency', level: 'error', id: m.id, file: m.file, name: m.name, needs: dep, wants: typeof range === 'string' ? range : '*' });
      } else if (typeof range === 'string' && have[0].version && !mcMatches(have[0].version, range)) {
        findings.push({ code: 'dependency_version', level: 'warn', id: m.id, file: m.file, name: m.name, needs: dep, wants: range, has: have[0].version });
      }
    }
  }

  if (needsFabricApi.length) {
    const files = Array.from(new Set(needsFabricApi.map((x) => x.mod.file)));
    findings.push({
      code: 'needs_fabric_api',
      level: 'error',
      files,
      mods: Array.from(new Set(needsFabricApi.map((x) => x.mod.name || x.mod.id))),
      needs: 'fabric-api'
    });
  }

  // 4. two jars that both say they break the same mod, or a declared break that is present
  for (const m of mods) {
    for (const [other, range] of Object.entries(m.breaks || {})) {
      const have = byId.get(other);
      if (have && have.length && (typeof range !== 'string' || mcMatches(have[0].version, range))) {
        findings.push({ code: 'declared_conflict', level: 'error', id: m.id, file: m.file, name: m.name, other, otherFile: have[0].file });
      }
    }
  }

  return { mods, findings };
}

module.exports = { analyze, mcMatches, readMod };
