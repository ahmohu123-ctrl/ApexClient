'use strict';
// Reads a crash the way a person would: from the game's own words.
//
// The rules are deliberately narrow. A cause is only named when the text says it
// plainly, and every answer carries the lines it came from so the screen can show
// them rather than ask for trust. When the text does not say, the answer is
// "not certain" and no fix is offered - a wrong fix is worse than no fix.

const MAX_EVIDENCE = 4;

function lines(text) {
  return String(text || '').split(/\r?\n/);
}

function pick(list, re, limit) {
  const out = [];
  for (const line of list) {
    if (re.test(line)) out.push(line.trim());
    if (out.length >= (limit || MAX_EVIDENCE)) break;
  }
  return out;
}

// "Mod file /path/mods/foo.jar failed to load" and friends
function namedMod(list) {
  // a jar is a better answer than the config inside it: the jar is what the button
  // can actually move
  const jarPatterns = [
    /Mod file .*?([\w.\-]+\.jar).*?failed to load/i,
    /Failed to load mod ([\w.\-]+)/i
  ];
  for (const line of list) {
    for (const re of jarPatterns) {
      const m = line.match(re);
      if (m && m[1]) return { name: m[1], line: line.trim() };
    }
  }
  const patterns = [
    /Mod file .*?([\w.\-]+\.jar).*?failed to load/i,
    /Failed to load mod ([\w.\-]+)/i,
    /Mixin apply failed.*?([\w.\-]+\.mixins\.json)/i,
    /Error initialising mixin config ([\w.\-]+\.json)/i,
    /Mixin config ([\w.\-]+\.json) failed/i,
    /(?:Missing or unsupported mandatory dependencies|Incompatible mods found).*?([\w.\-]+)/i,
    /(?:Caused by: ).*?(?:from mod|mod )\s*'?([\w.\-]+)'?/i
  ];
  for (const line of list) {
    for (const re of patterns) {
      const m = line.match(re);
      if (m && m[1]) return { name: m[1], line: line.trim() };
    }
  }
  return null;
}

// the class that appears most in the "at ..." frames of the Caused by section
function dominantFrame(list) {
  const counts = new Map();
  let inCause = false;
  for (const line of list) {
    if (/^Caused by:/.test(line)) inCause = true;
    if (!inCause) continue;
    const m = line.match(/^\s+at ([\w.$]+)\./);
    if (!m) continue;
    const cls = m[1];
    if (/^(java|javax|jdk|sun|net\.minecraft|com\.mojang|net\.fabricmc|org\.spongepowered)\./.test(cls)) continue;
    counts.set(cls, (counts.get(cls) || 0) + 1);
  }
  let best = null;
  for (const [cls, n] of counts) if (!best || n > best.n) best = { cls, n };
  return best && best.n >= 3 ? best : null;
}

function analyze(input) {
  const crashText = input && input.crashText ? String(input.crashText) : '';
  const logText = input && input.logText ? String(input.logText) : '';
  const all = lines(crashText).concat(lines(logText));
  const report = lines(crashText);

  const description = (report.find((l) => /^Description:/.test(l)) || '').replace(/^Description:\s*/, '').trim();

  // 1. the loader refused a jar: the log says which one and why
  const mod = namedMod(all);
  if (mod) {
    return {
      certain: true,
      kind: 'mod-refused',
      title: 'A mod could not be loaded',
      titleKey: 'k.crash_k_mod',
      detail: mod.name,
      evidence: [mod.line].concat(pick(all, /Mixin apply failed|Incompatible mods|Missing or unsupported|failed to load/i, 2)),
      action: {
        id: 'disable-mod',
        labelKey: 'k.crash_fix_disable',
        labelVars: { mod: mod.name },
        label: 'Disable ' + mod.name,
        // the button says exactly what it will do, and it can be undone
        does: 'Moves it out of this profile into a disabled folder. You can put it back with the same button.'
      }
    };
  }

  // 2. the JVM ran out of memory
  if (/OutOfMemoryError/i.test(all.join('\n'))) {
    return {
      certain: true,
      kind: 'memory',
      title: 'The game ran out of memory',
      titleKey: 'k.crash_k_memory',
      detail: '',
      evidence: pick(all, /OutOfMemoryError/i, 2),
      action: {
        id: 'raise-memory',
        labelKey: 'k.crash_fix_memory',
        label: 'Give the game more memory',
        does: 'Raises this profile\'s memory by 2 GB. The old value is kept so it can be put back.'
      }
    };
  }

  // 3. the Java the game was started with cannot run this version
  if (/UnsupportedClassVersionError|class file version/i.test(all.join('\n'))) {
    return {
      certain: true,
      kind: 'java-version',
      title: 'This Java is too old for this Minecraft',
      titleKey: 'k.crash_k_java',
      detail: '',
      evidence: pick(all, /UnsupportedClassVersionError|class file version/i, 2),
      action: {
        id: 'pick-java',
        labelKey: 'k.crash_fix_java',
        label: 'Use the newer Java found on this machine',
        does: 'Points the launcher at the newer Java it already found. The old path is kept.'
      }
    };
  }

  // 4. a class from one mod keeps appearing where it broke
  const frame = dominantFrame(report);
  if (frame) {
    return {
      certain: true,
      kind: 'mod-throw',
      title: 'A mod threw where the game broke',
      titleKey: 'k.crash_k_mod_throw',
      detail: frame.cls,
      evidence: pick(report, new RegExp('^Caused by:|^\\s+at .*' + frame.cls.replace(/\./g, '\\.')), 3),
      action: {
        id: 'disable-class',
        labelKey: 'k.crash_fix_disable',
        labelVars: { mod: frame.cls.split('.').slice(0, 3).join('.') },
        label: 'Disable the mod that owns ' + frame.cls.split('.').slice(0, 3).join('.'),
        does: 'Moves that mod out of this profile into a disabled folder, and says which jar it was.'
      }
    };
  }

  // 5. nothing above matched: say so and offer nothing
  return {
    certain: false,
    kind: 'unknown',
    title: 'The reason is not certain from this report',
    titleKey: 'k.crash_k_unknown',
    detail: description,
    evidence: report.filter((l) => /^(Description:|java\.|Caused by:)/.test(l)).slice(0, 3),
    action: null
  };
}

module.exports = { analyze };
