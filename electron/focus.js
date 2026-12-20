'use strict';
/* APEX FOCUS - the pre-launch screen that hands the machine to the game.
 *
 * It answers one question the player can act on: which programs are holding
 * RAM right now, how much of it the game can get back, and which of them the
 * player wants closed before PLAY. Everything here is measured on the machine
 * it runs on - no estimates, no made-up numbers.
 *
 * Windows is the only target. On anything else scan() says so instead of
 * pretending, and the launcher falls back to a plain PLAY.
 */

const { execFile } = require('child_process');

// Never offered, never closed. The shell, the security stack and this launcher
// itself. Closing any of these breaks Windows or the launcher mid-launch.
const NEVER_CLOSE = new Set([
  'system', 'registry', 'memcompression', 'secure system', 'idle',
  'smss.exe', 'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe', 'lsass.exe',
  'svchost.exe', 'dwm.exe', 'explorer.exe', 'sihost.exe', 'taskhostw.exe', 'ctfmon.exe',
  'fontdrvhost.exe', 'spoolsv.exe', 'audiodg.exe', 'conhost.exe', 'dllhost.exe',
  'wmiprvse.exe', 'runtimebroker.exe', 'searchapp.exe', 'searchhost.exe', 'searchindexer.exe',
  'startmenuexperiencehost.exe', 'shellexperiencehost.exe', 'textinputhost.exe',
  'applicationframehost.exe', 'lockapp.exe', 'useroobebroker.exe', 'securityhealthservice.exe',
  'securityhealthsystray.exe', 'msmpeng.exe', 'nissrv.exe', 'mpdefendercoreservice.exe',
  'widgets.exe', 'widgetservice.exe', 'phoneexperiencehost.exe', 'yourphone.exe',
  'node.exe', 'electron.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'conhost.exe',
  'tasklist.exe', 'taskkill.exe', 'wscript.exe', 'cscript.exe', 'msiexec.exe',
  'apex client.exe', 'apexclient.exe', 'apex launcher.exe', 'java.exe', 'javaw.exe'
]);

// Names worth spelling the way the player knows them.
const FRIENDLY = {
  chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', opera: 'Opera',
  brave: 'Brave', vivaldi: 'Vivaldi', discord: 'Discord', spotify: 'Spotify', steam: 'Steam',
  'steamwebhelper': 'Steam', code: 'Visual Studio Code', 'code - insiders': 'VS Code Insiders',
  obs64: 'OBS Studio', obs32: 'OBS Studio', 'robloxstudiobeta': 'Roblox Studio',
  robloxplayerbeta: 'Roblox', whatsapp: 'WhatsApp', telegram: 'Telegram', slack: 'Slack',
  teams: 'Microsoft Teams', 'ms-teams': 'Microsoft Teams', zoom: 'Zoom', skype: 'Skype',
  epicgameslauncher: 'Epic Games Launcher', 'battle.net': 'Battle.net', riotclientservices: 'Riot Client',
  'riot client': 'Riot Client', leagueclient: 'League of Legends', valorant: 'VALORANT',
  eaapp: 'EA App', origin: 'Origin', goggalaxy: 'GOG Galaxy', minecraftlauncher: 'Minecraft Launcher',
  tlauncher: 'TLauncher', javaw: 'Java', photoshop: 'Photoshop', illustrator: 'Illustrator',
  figma: 'Figma', notion: 'Notion', word: 'Microsoft Word', excel: 'Microsoft Excel',
  powerpnt: 'PowerPoint', outlook: 'Outlook', onenote: 'OneNote', 'acrobat': 'Acrobat',
  thunderbird: 'Thunderbird', 'vlc': 'VLC', 'potplayermini64': 'PotPlayer', 'mpc-hc64': 'MPC-HC',
  'audacity': 'Audacity', 'obs': 'OBS Studio', 'blender': 'Blender', 'unity': 'Unity',
  'unrealengine': 'Unreal Engine', 'epicgameslauncherhelper': 'Epic Games',
  'battle.net helper': 'Battle.net', 'curseforge': 'CurseForge', 'modrinth app': 'Modrinth App',
  'prismlauncher': 'Prism Launcher', 'lunarclient': 'Lunar Client', 'badlion': 'Badlion Client',
  'trafficmonitor': 'TrafficMonitor', 'everything': 'Everything', '7zfm': '7-Zip',
  'winrar': 'WinRAR', 'notepad': 'Notepad', 'notepad++': 'Notepad++', 'sublime_text': 'Sublime Text',
  'postman': 'Postman', 'docker desktop': 'Docker Desktop', 'wslservice': 'WSL'
};

function prettyName(processName, exePath) {
  const raw = String(processName || '').trim();
  const key = raw.toLowerCase();
  if (FRIENDLY[key]) return FRIENDLY[key];
  const base = String(exePath || '').split(/[\\/]/).pop().replace(/\.exe$/i, '');
  if (base && FRIENDLY[base.toLowerCase()]) return FRIENDLY[base.toLowerCase()];
  if (!raw) return 'Unknown app';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function exeName(app) {
  const fromPath = String(app.exe || '').split(/[\\/]/).pop();
  if (fromPath) return fromPath.toLowerCase();
  return (String(app.name || '') + '.exe').toLowerCase();
}

// One PowerShell pass: every process that owns a visible window, with its real
// working set. A process without a window is a service or a helper and is not
// something a player should be asked to close.
const SCAN_PS = [
  "$ProgressPreference='SilentlyContinue';",
  "$me=$PID;$list=@();",
  "Get-Process | Where-Object { $_.Id -ne $me -and $_.MainWindowHandle -ne 0 } | ForEach-Object {",
  "  $p=$_; $path=''; try { $path=[string]$p.Path } catch { $path='' };",
  "  $list += [pscustomobject]@{ pid=$p.Id; name=$p.ProcessName; exe=$path;",
  "    title=([string]$p.MainWindowTitle); ramMb=[int][math]::Round($p.WorkingSet64/1MB) } };",
  "ConvertTo-Json -InputObject @($list) -Compress -Depth 4"
].join(' ');

function run(file, args, timeout) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: timeout || 20000, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => resolve({ err, stdout: String(stdout || '') }));
  });
}

async function scan() {
  if (process.platform !== 'win32') {
    return { ok: false, unsupported: true, apps: [], totalMb: 0, reason: 'process list needs Windows' };
  }
  const ps = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCAN_PS]);
  let raw = [];
  const text = ps.stdout.trim();
  if (text) {
    try {
      const parsed = JSON.parse(text);
      raw = Array.isArray(parsed) ? parsed : [parsed];
    } catch (e) {
      raw = [];
    }
  }
  if (!raw.length) {
    // PowerShell blocked or slow: tasklist is still a true reading, just with
    // less detail (no window title, memory in KB).
    const tl = await run('tasklist.exe', ['/fo', 'csv', '/nh']);
    raw = tl.stdout.split(/\r?\n/).map((line) => {
      const cells = line.match(/"([^"]*)"/g);
      if (!cells || cells.length < 5) return null;
      const name = cells[0].replace(/"/g, '');
      const pid = Number(cells[1].replace(/"/g, ''));
      const kb = Number(cells[4].replace(/[^0-9]/g, ''));
      if (!pid || !kb) return null;
      return { pid, name: name.replace(/\.exe$/i, ''), exe: name, title: '', ramMb: Math.round(kb / 1024) };
    }).filter(Boolean);
  }

  const selfNames = new Set(['apex client.exe', 'apexclient.exe', 'electron.exe']);
  const apps = [];
  for (const item of raw) {
    const name = String(item.name || '').trim();
    if (!name) continue;
    const exe = exeName(item);
    if (NEVER_CLOSE.has(exe) || NEVER_CLOSE.has(name.toLowerCase()) || selfNames.has(exe)) continue;
    const ramMb = Math.max(0, Number(item.ramMb) || 0);
    if (ramMb < 24) continue; // a window that holds 12 MB is not worth a decision
    apps.push({
      pid: Number(item.pid) || 0,
      key: exe,
      name: prettyName(name, item.exe),
      exe,
      title: String(item.title || ''),
      ramMb
    });
  }
  apps.sort((a, b) => b.ramMb - a.ramMb);
  const totalMb = apps.reduce((sum, a) => sum + a.ramMb, 0);
  return { ok: true, apps, totalMb, platform: process.platform, scannedAt: Date.now() };
}

async function closePid(pid) {
  if (process.platform !== 'win32' || !pid) return { pid, ok: false, reason: 'not windows' };
  // Ask the app to close first, the way clicking its X would: it saves its
  // state and exits on its own terms. Force only what refuses.
  await run('taskkill.exe', ['/PID', String(pid)], 8000);
  await new Promise((r) => setTimeout(r, 1200));
  const alive = await run('tasklist.exe', ['/FI', 'PID eq ' + pid, '/NH'], 8000);
  const stillThere = /\d/.test(alive.stdout) && !/no tasks/i.test(alive.stdout);
  if (!stillThere) return { pid, ok: true, forced: false };
  const forced = await run('taskkill.exe', ['/PID', String(pid), '/F'], 8000);
  return { pid, ok: !forced.err, forced: true };
}

module.exports = { scan, closePid, NEVER_CLOSE, prettyName };
