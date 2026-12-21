'use strict';
/* APEX FOCUS - the pre-launch screen that hands the machine to the game.
 *
 * It answers one question the player can act on: which programs are holding
 * RAM right now, how much of it the game can get back, and which of them the
 * player wants closed before PLAY. Everything here is measured on the machine
 * it runs on - no estimates, no made-up numbers.
 *
 * The list is built per PROGRAM, not per window: an app that is minimised to the
 * tray still holds its memory, and asking for a window handle is what made the
 * first version come back empty on a real PC. Chrome with twelve processes is
 * one row with twelve processes, not twelve rows.
 *
 * Windows is the only target. On anything else scan() says so instead of
 * pretending, and the launcher falls back to a plain PLAY.
 */

const { execFile } = require('child_process');

// Never offered, never closed. The shell, the security stack and this launcher
// itself. Closing any of these breaks Windows or the launcher mid-launch.
const NEVER_CLOSE = new Set([
  'system', 'registry', 'memcompression', 'secure system', 'idle', 'system idle process',
  'smss.exe', 'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe', 'lsass.exe',
  'svchost.exe', 'dwm.exe', 'explorer.exe', 'sihost.exe', 'taskhostw.exe', 'ctfmon.exe',
  'fontdrvhost.exe', 'spoolsv.exe', 'audiodg.exe', 'conhost.exe', 'dllhost.exe',
  'wmiprvse.exe', 'runtimebroker.exe', 'searchapp.exe', 'searchhost.exe', 'searchindexer.exe',
  'searchui.exe', 'startmenuexperiencehost.exe', 'shellexperiencehost.exe', 'textinputhost.exe',
  'applicationframehost.exe', 'lockapp.exe', 'useroobebroker.exe', 'securityhealthservice.exe',
  'securityhealthsystray.exe', 'msmpeng.exe', 'nissrv.exe', 'mpdefendercoreservice.exe',
  'widgets.exe', 'widgetservice.exe', 'phoneexperiencehost.exe', 'yourphone.exe',
  'backgroundtaskhost.exe', 'smartscreen.exe', 'taskmgr.exe', 'registry.exe',
  'node.exe', 'electron.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'wscript.exe',
  'cscript.exe', 'msiexec.exe', 'tasklist.exe', 'taskkill.exe', 'werfault.exe',
  'apex client.exe', 'apexclient.exe', 'apex launcher.exe', 'java.exe', 'javaw.exe',
  'javaws.exe', 'minecraft.exe', 'minecraftlauncher.exe'
]);

// Names worth spelling the way the player knows them.
const FRIENDLY = {
  chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', opera: 'Opera',
  brave: 'Brave', vivaldi: 'Vivaldi', discord: 'Discord', spotify: 'Spotify', steam: 'Steam',
  steamwebhelper: 'Steam', code: 'Visual Studio Code', 'code - insiders': 'VS Code Insiders',
  obs64: 'OBS Studio', obs32: 'OBS Studio', robloxstudiobeta: 'Roblox Studio',
  robloxplayerbeta: 'Roblox', whatsapp: 'WhatsApp', telegram: 'Telegram', slack: 'Slack',
  teams: 'Microsoft Teams', 'ms-teams': 'Microsoft Teams', zoom: 'Zoom', skype: 'Skype',
  epicgameslauncher: 'Epic Games Launcher', 'battle.net': 'Battle.net', riotclientservices: 'Riot Client',
  'riot client': 'Riot Client', leagueclient: 'League of Legends', valorant: 'VALORANT',
  eaapp: 'EA App', origin: 'Origin', goggalaxy: 'GOG Galaxy', minecraftlauncher: 'Minecraft Launcher',
  tlauncher: 'TLauncher', photoshop: 'Photoshop', illustrator: 'Illustrator',
  figma: 'Figma', notion: 'Notion', word: 'Microsoft Word', excel: 'Microsoft Excel',
  powerpnt: 'PowerPoint', outlook: 'Outlook', onenote: 'OneNote', acrobat: 'Acrobat',
  thunderbird: 'Thunderbird', vlc: 'VLC', potplayermini64: 'PotPlayer', 'mpc-hc64': 'MPC-HC',
  audacity: 'Audacity', obs: 'OBS Studio', blender: 'Blender', unity: 'Unity',
  unrealengine: 'Unreal Engine', epicgameslauncherhelper: 'Epic Games',
  'battle.net helper': 'Battle.net', curseforge: 'CurseForge', 'modrinth app': 'Modrinth App',
  prismlauncher: 'Prism Launcher', lunarclient: 'Lunar Client', badlion: 'Badlion Client',
  trafficmonitor: 'TrafficMonitor', everything: 'Everything', '7zfm': '7-Zip',
  winrar: 'WinRAR', notepad: 'Notepad', 'notepad++': 'Notepad++', sublime_text: 'Sublime Text',
  postman: 'Postman', 'docker desktop': 'Docker Desktop', wslservice: 'WSL'
};

function prettyName(processName) {
  const raw = String(processName || '').trim();
  if (!raw) return 'Unknown app';
  const key = raw.toLowerCase();
  if (FRIENDLY[key]) return FRIENDLY[key];
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function exeKey(processName) {
  const base = String(processName || '').trim().toLowerCase();
  if (!base) return '';
  return /\.exe$/.test(base) ? base : base + '.exe';
}

function run(file, args, timeout) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: timeout || 25000, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => resolve({
        err,
        code: err && typeof err.code !== 'undefined' ? err.code : 0,
        message: err ? String(err.message || err) : '',
        stdout: String(stdout || ''),
        stderr: String(stderr || '')
      }));
  });
}

// Every process, with its real working set. No window filter: an app minimised
// to the tray still holds RAM, and that is exactly what this screen is about.
const SCAN_PS = [
  "$ErrorActionPreference='SilentlyContinue';",
  "$me=$PID;",
  "Get-Process | Where-Object { $_.Id -ne $me } | ForEach-Object {",
  "  [pscustomobject]@{ pid=$_.Id; name=$_.ProcessName; ram=[int64]$_.WorkingSet64;",
  "    title=[string]$_.MainWindowTitle } } |",
  "ConvertTo-Json -Compress -Depth 3"
].join(' ');

const SCAN_CIM = [
  "$ErrorActionPreference='SilentlyContinue';",
  "Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID } |",
  "Select-Object ProcessId,Name,WorkingSetSize | ConvertTo-Json -Compress -Depth 3"
].join(' ');

function parsePowerShell(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { rows: [], why: 'powershell printed nothing' };
  // PowerShell can print a warning line before the JSON; take the last JSON line
  const start = trimmed.search(/[[{]/);
  if (start < 0) return { rows: [], why: 'powershell printed no json' };
  try {
    const parsed = JSON.parse(trimmed.slice(start));
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return { rows, why: '' };
  } catch (e) {
    return { rows: [], why: 'json parse failed: ' + e.message };
  }
}

function parseTasklist(text) {
  const rows = [];
  String(text || '').split(/\r?\n/).forEach((line) => {
    const cells = line.match(/"([^"]*)"/g);
    if (!cells || cells.length < 5) return;
    const image = cells[0].replace(/"/g, '').trim();
    const pid = Number(cells[1].replace(/"/g, ''));
    const kb = Number(cells[4].replace(/[^0-9]/g, ''));
    if (!image || !pid || !kb) return;
    rows.push({ pid, name: image.replace(/\.exe$/i, ''), ram: kb * 1024, title: '' });
  });
  return rows;
}

/* Turn raw process rows into the list the screen shows: one row per program,
   memory summed across its processes, biggest first. */
function buildApps(rows) {
  const byProgram = new Map();
  let counted = 0;
  for (const item of rows) {
    const name = String(item.name || '').trim();
    if (!name) continue;
    const key = exeKey(name);
    if (!key) continue;
    if (NEVER_CLOSE.has(key) || NEVER_CLOSE.has(name.toLowerCase())) continue;
    const ramMb = Math.round((Number(item.ram) || 0) / (1024 * 1024));
    if (!ramMb) continue;
    counted += 1;
    const prev = byProgram.get(key);
    if (prev) {
      prev.ramMb += ramMb;
      prev.processes += 1;
      if (!prev.title && item.title) prev.title = String(item.title);
      if (item.pid) prev.pids.push(Number(item.pid));
    } else {
      byProgram.set(key, {
        key,
        name: prettyName(name),
        exe: key,
        ramMb,
        processes: 1,
        title: String(item.title || ''),
        pids: item.pid ? [Number(item.pid)] : []
      });
    }
  }
  const apps = Array.from(byProgram.values())
    .filter((a) => a.ramMb >= 120)   // below this it is noise, not a decision
    .sort((a, b) => b.ramMb - a.ramMb)
    .slice(0, 16);
  return { apps, counted };
}

async function scan() {
  if (process.platform !== 'win32') {
    return { ok: false, unsupported: true, apps: [], totalMb: 0, reason: 'process list needs Windows' };
  }

  const notes = [];
  const ps = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCAN_PS]);
  if (ps.err) notes.push('powershell failed: ' + (ps.message || 'exit ' + ps.code));
  if (ps.stderr.trim()) notes.push('powershell stderr: ' + ps.stderr.trim().split(/\r?\n/)[0].slice(0, 200));
  const psParsed = parsePowerShell(ps.stdout);
  if (psParsed.why) notes.push(psParsed.why);

  let rows = psParsed.rows;
  let method = 'powershell';

  if (!rows.length) {
    // A second way to ask the same question: some locked-down machines block
    // Get-Process but answer CIM.
    const cim = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCAN_CIM]);
    if (cim.err) notes.push('cim failed: ' + (cim.message || 'exit ' + cim.code));
    const cimParsed = parsePowerShell(cim.stdout);
    if (cimParsed.why) notes.push('cim: ' + cimParsed.why);
    rows = cimParsed.rows.map((r) => ({
      pid: r.ProcessId, name: r.Name, ram: r.WorkingSetSize, title: ''
    }));
    if (rows.length) method = 'cim';
  }

  if (!rows.length) {
    // PowerShell blocked, slow or unusable: tasklist is still a true reading,
    // just without window titles.
    const tl = await run('tasklist.exe', ['/fo', 'csv', '/nh']);
    if (tl.err) notes.push('tasklist failed: ' + (tl.message || 'exit ' + tl.code));
    rows = parseTasklist(tl.stdout);
    method = 'tasklist';
    if (!rows.length) notes.push('tasklist returned no parsable rows (' + tl.stdout.trim().split(/\r?\n/).length + ' lines)');
  }

  const { apps, counted } = buildApps(rows);
  const totalMb = apps.reduce((sum, a) => sum + a.ramMb, 0);
  const result = {
    ok: true,
    apps,
    totalMb,
    method,
    processRows: rows.length,
    countedProcesses: counted,
    scannedAt: Date.now(),
    note: notes.join(' | ')
  };
  if (!apps.length) {
    result.reason = rows.length
      ? 'read ' + rows.length + ' processes, none of them a program worth closing'
      : 'could not read the process list';
  }
  return result;
}

async function closePid(pid) {
  if (process.platform !== 'win32') return { pid, ok: false, reason: 'closing apps needs Windows' };
  if (!Number.isInteger(pid) || pid <= 0) return { pid, ok: false, reason: 'this app has no process id from the scan' };

  // true = still running, false = gone, null = Windows would not tell us.
  // "cannot tell" must never be reported as "closed": that is what made the
  // button look like it worked while the app stayed open.
  const check = async () => {
    const r = await run('tasklist.exe', ['/FI', 'PID eq ' + pid, '/NH'], 8000);
    if (r.err) return null;
    const out = r.stdout.trim();
    if (!out || /no tasks/i.test(out)) return false;
    return new RegExp('\\b' + pid + '\\b').test(out);
  };

  // 1. ask the app to close, the way clicking its X would
  await run('taskkill.exe', ['/PID', String(pid)], 8000);
  await new Promise((r) => setTimeout(r, 1000));
  const afterAsk = await check();
  if (afterAsk === false) return { pid, ok: true, forced: false };

  // 2. force it and its whole tree: a program whose window belongs to a child
  //    process keeps running (or respawns) when only the one pid is killed
  const forced = await run('taskkill.exe', ['/PID', String(pid), '/T', '/F'], 10000);
  const said = String((forced.stderr || '') + ' ' + (forced.stdout || '')).trim();
  const denied = /access is denied|access denied/i.test(said);

  // 3. and look again, instead of trusting the exit code
  await new Promise((r) => setTimeout(r, 700));
  const afterForce = await check();
  if (afterForce === false) return { pid, ok: true, forced: true };
  if (afterForce === null) {
    return { pid, ok: false, forced: true, reason: 'Windows would not say whether it closed, so it counts as still open' };
  }
  return {
    pid,
    ok: false,
    forced: true,
    reason: denied
      ? 'Windows refused: this app belongs to another user or needs administrator rights'
      : (said.split(/\r?\n/).filter(Boolean).pop() || 'it is still running').slice(0, 160)
  };
}

module.exports = { scan, closePid, buildApps, parseTasklist, parsePowerShell, NEVER_CLOSE, prettyName };
