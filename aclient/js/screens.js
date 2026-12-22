/* screens.js — pure web UI. No Android calls here; everything goes through window.Platform. */
(function () {
  'use strict';
  var P = window.Platform;
  var PC = !!(P && P.pc);   /* the desktop host: no phone battery, DND or overlay */
  function T(k) { return window.I18N.t(k); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function tag(txt, cls) { return '<span class="tag ' + (cls || '') + '">' + esc(txt) + '</span>'; }
  function gb(mb) { return (mb / 1024).toFixed(1) + ' GB'; }
  function num(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + 'K';
    return String(n || 0);
  }
  function ago(ms) {
    if (!ms) return T('neverPlayed');
    var d = Date.now() - ms;
    if (d < 60000) return T('justNow');
    if (d < 3600000) return Math.round(d / 60000) + ' ' + T('minAgo');
    if (d < 86400000) return Math.round(d / 3600000) + ' ' + T('hAgo');
    return Math.round(d / 86400000) + ' ' + T('dAgo');
  }
  function thermalText(v) {
    if (v == null || v < 0) return '—';
    return ['OK', 'Light', 'Moderate', 'Severe', 'Critical', 'Emergency', 'Shutdown'][v] || String(v);
  }
  function statCards(info) {
    /* On a PC the honest four are cores, RAM in use, Java and the instance's
       loader/version. Battery, temperature and thermal state belong to the phone. */
    var s = PC ? [
      [T('cores'), info.cores || '—'],
      [T('ramUsed'), gb((info.totalRamMb || 0) - (info.freeRamMb || 0))],
      ['Java', info.javaMajor ? String(info.javaMajor) : '—'],
      [(info.profileLoader || 'Loader'), info.profileVersion || '—']
    ] : [
      [T('cores'), info.cores || '—'],
      [T('battery'), info.battery >= 0 ? info.battery + '%' : '—'],
      [T('temp'), info.batteryTempC ? info.batteryTempC.toFixed(0) + '°' : '—'],
      [T('thermal'), thermalText(info.thermal)]
    ];
    return s.map(function (x) { return '<div class="stat"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('');
  }
  function memPct(info) {
    var t = info.totalRamMb || 0, f = info.freeRamMb || 0;
    return t ? Math.min(100, Math.round((t - f) / t * 100)) : 0;
  }
  var state = null;
  function searchBox(kind, ph) {
    return '<div class="search"><svg><use href="#i-search" xlink:href="#i-search"/></svg>' +
      '<input id="q-' + kind + '" data-in="' + kind + '" type="search" placeholder="' + esc(ph) + '" value="' + esc(state.q[kind] || '') + '"></div>';
  }

  var S = {};

  S.home = function (st) {
    state = st;
    var info = st.info || {};
    var launcher = st.launchers.filter(function (l) { return l.pkg === st.defaultPkg; })[0] || st.launchers[0];
    var name = launcher ? launcher.label : T('noLauncher');
    return {
      crumbs: [T('home')],
      bar: null,
      html:
        '<section class="welcome card">' +
        '<h1>' + esc(T('welcome')) + '\u060c <bdi>' + esc(st.name) + '</bdi>!</h1>' +
        '<p class="muted">' + esc(T('lastPlayed')) + ': <b>' + esc(ago(info.lastPlayed)) + '</b></p>' +
        '<p class="muted">' + esc(T('currentInstance')) + ': <b>' + esc(name) + '</b></p>' +
        '</section>' +
        '<div class="tiles">' +
        '<button class="tile t-news" data-a="tile" data-v="news"><span class="tile-art" style="background-image:url(img/tile-news.jpg)"></span><span class="tile-label">' + esc(T('news')) + '</span></button>' +
        '<button class="tile t-mods" data-a="tile" data-v="mods"><span class="tile-art" style="background-image:url(img/tile-mods.jpg)"></span><span class="tile-label">' + esc(T('modpacks')) + '</span></button>' +
        '<button class="tile t-packs" data-a="tile" data-v="packs"><span class="tile-art" style="background-image:url(img/tile-packs.jpg)"></span><span class="tile-label">' + esc(T('packs')) + '</span></button>' +
        '</div>' +
        '<div class="membar card" data-a="go" data-v="optimizer">' +
        '<svg class="mb-ic"><use href="#i-chip" xlink:href="#i-chip"/></svg>' +
        '<div class="mb-body"><div class="mb-text">' + esc(T('memory')) + ': <b>' + gb((info.totalRamMb || 0) - (info.freeRamMb || 0)) + ' / ' + gb(info.totalRamMb || 0) + '</b></div>' +
        '<div class="mb-track"><div class="mb-fill" style="width:' + memPct(info) + '%"></div></div></div>' +
        '<span class="boost">' + esc(T('boost')) + '</span></div>' +
        '<div class="stats row4">' + statCards(info) + '</div>' +
        '<div class="quick">' +
        '<button class="qa" data-a="go" data-v="versions"><svg><use href="#i-versions" xlink:href="#i-versions"/></svg><span>' + esc(T('versions')) + '</span></button>' +
        '<button class="qa" data-a="go" data-v="optimizer"><svg><use href="#i-bolt" xlink:href="#i-bolt"/></svg><span>' + esc(T('qaOpt')) + '</span></button>' +
        (PC ? '' : '<button class="qa" data-a="overlay"><svg><use href="#i-gamepad" xlink:href="#i-gamepad"/></svg><span>' + esc(T('qaFloat')) + '</span></button>') +
        (PC ? '<button class="qa" data-a="skins"><svg><use href="#i-pencil" xlink:href="#i-pencil"/></svg><span>' + esc(T('skins')) + '</span></button>' : '') +
        '<button class="qa" data-a="play"><svg><use href="#i-cube" xlink:href="#i-cube"/></svg><span>' + esc(T('qaPlay')) + '</span></button>' +
        '</div>'
    };
  };

  S.versions = function (st) {
    state = st;
    var q = (st.q.v || '').toLowerCase();
    var list = st.launchers.filter(function (l) { return !q || (l.label + ' ' + l.pkg).toLowerCase().indexOf(q) >= 0; });
    var sel = st.sel.v || (list[0] && list[0].pkg) || '';
    var cards = list.map(function (l) {
      return '<div class="mcard' + (l.pkg === sel ? ' sel' : '') + '">' +
        '<div class="mc-ic"><svg><use href="#i-cube" xlink:href="#i-cube"/></svg></div>' +
        '<div class="mc-main">' +
        '<div class="mc-top"><b>' + esc(l.label) + '</b></div>' +
        '<div class="tags">' + tag(T('fInstalled'), 'green') + (l.loader ? tag(l.loader, 'purple') : '') + (l.version ? tag(l.version) : '') + '</div>' +
        '<div class="mc-meta">' + esc(PC ? (l.pkg + ' \u00b7 ' + (st.info.gameDir || '')) : l.pkg) + '</div>' +
        '<div class="mc-actions">' +
        '<button class="btn-play" data-a="play" data-v="' + esc(l.pkg) + '">' + esc(T('play')) + '</button>' +
        '<button class="btn-ghost" data-a="setDefault" data-v="' + esc(l.pkg) + '">' + esc(st.defaultPkg === l.pkg ? T('isDefault') : T('setDefault')) + '</button>' +
        '<button class="btn-danger" data-a="appInfo" data-v="' + esc(l.pkg) + '">' + esc(T('remove')) + '</button>' +
        '</div></div></div>';
    }).join('');
    var empty = '<div class="empty"><svg class="empty-ic"><use href="#i-cube" xlink:href="#i-cube"/></svg><b>' + esc(PC ? T('noInstance') : T('noLauncher')) + '</b>' +
      '<span class="muted small">' + esc(PC ? T('noInstanceNote') : T('noLauncherNote')) + '</span></div>';
    var selLauncher = list.filter(function (l) { return l.pkg === sel; })[0];
    return {
      crumbs: [T('home'), T('versions')],
      html:
        '<div class="phead"><div><h1>' + esc(T('vTitle')) + '</h1><p class="sub">' + esc(T('vSub')) + '</p></div>' +
        '<button class="primary-sm" data-a="installVersion">+ ' + esc(T('installNew')) + '</button></div>' +
        searchBox('v', T('searchV')) +
        '<div class="fchips">' + ['fAll', 'fReleases', 'fSnapshots', 'fModded', 'fInstalled'].map(function (k, i) {
          return '<button class="fchip' + (i === 0 ? ' on' : '') + '">' + esc(T(k)) + '</button>';
        }).join('') + '</div>' +
        '<div class="sechead"><b>' + esc(T('installedV')) + ' (' + list.length + ')</b>' +
        '<span class="tag">' + esc((st.info && st.info.cores ? st.info.cores : '8') + ' cores · Java 17') + '</span></div>' +
        (list.length ? cards : empty),
      bar: '<div class="bar-left"><svg><use href="#i-folder" xlink:href="#i-folder"/></svg><span>' +
        esc(selLauncher ? selLauncher.pkg : T('localFolder')) + '</span></div>' +
        '<button class="btn-primary" data-a="play" data-v="' + esc(sel) + '">' + esc(T('playSelected')) + '</button>'
    };
  };

  S.mods = function (st) {
    state = st;
    var q = (st.q.m || '').toLowerCase();
    var mods = (st.mods || []).filter(function (m) { return !q || (m.name + ' ' + m.file).toLowerCase().indexOf(q) >= 0; });
    var info = st.info || {};
    var cards = mods.map(function (m) {
      return '<div class="mcard">' +
        '<div class="mc-ic mod-ic">' + esc((m.name || '?').charAt(0)) + '</div>' +
        '<div class="mc-main">' +
        '<div class="mc-top"><b>' + esc(m.name) + '</b>' + tag(m.loader || 'Fabric', 'purple') + (m.cat ? tag(m.cat) : '') + '</div>' +
        '<div class="mc-meta">' + esc(m.ver ? 'v' + m.ver + ' · ' : '') + esc(m.size || '') + '</div>' +
        '</div>' +
        '<button class="switch' + (m.on ? ' on' : '') + '" data-a="toggleMod" data-v="' + esc(m.file) + '" data-on="' + (m.on ? '1' : '0') + '"><i></i></button>' +
        '</div>';
    }).join('');
    var body;
    if (!st.allFiles) {
      body = '<div class="empty"><svg class="empty-ic"><use href="#i-folder" xlink:href="#i-folder"/></svg>' +
        '<b>' + esc(T('noMods')) + '</b><span class="muted small">' + esc(T('noModsNote')) + '</span>' +
        '<button class="btn-ghost wide" data-a="grantFiles">' + esc(T('grantFiles')) + '</button></div>';
    } else if (!mods.length) {
      body = '<div class="empty"><svg class="empty-ic"><use href="#i-folder" xlink:href="#i-folder"/></svg><b>' + esc(T('noMods')) + '</b></div>';
    } else { body = cards; }
    return {
      crumbs: [T('home'), T('mods')],
      html:
        '<div class="phead"><div><h1>' + esc(T('mTitle')) + '</h1><p class="sub">' + esc(T('mSub')) + '</p></div>' +
        '<button class="primary-sm" data-a="addMod">+ ' + esc(T('addMod')) + '</button></div>' +
        searchBox('m', T('searchM')) +
        '<div class="sechead"><b>' + esc(T('installedM')) + ' (' + mods.length + ')</b>' +
        '<span class="tag">' + esc('Fabric 1.21.1 · ' + gb(info.totalRamMb || 0)) + '</span></div>' +
        body,
      bar: '<button class="bar-left" data-a="openFolder"><svg><use href="#i-folder" xlink:href="#i-folder"/></svg><span>' + esc(T('openFolder')) + '</span></button>' +
        '<button class="btn-primary" data-a="playWithMods">' + esc(T('playWithMods')) + '</button>'
    };
  };

  S.downloads = function (st) {
    state = st;
    var hits = (st.hits || []);
    var cards = hits.map(function (h) {
      return '<div class="mcard dl">' +
        '<div class="mc-ic mod-ic">' + (h.icon ? '<img src="' + esc(h.icon) + '" alt="">' : esc((h.title || '?').charAt(0))) + '</div>' +
        '<div class="mc-main">' +
        '<div class="mc-top"><b>' + esc(h.title) + '</b></div>' +
        '<div class="mc-meta">' + esc(T('by')) + ' ' + esc(h.author || '—') + ' · ' + num(h.downloads) + ' ' + esc(T('downloaded')) + '</div>' +
        '<div class="mc-desc">' + esc(h.desc || '') + '</div>' +
        '<div class="tags">' + (h.tags || []).map(function (t) { var l = String(t).toLowerCase(); var cap = l.charAt(0).toUpperCase() + l.slice(1); return tag(cap, (l === 'fabric' || l === 'forge' || l === 'neoforge' || l === 'quilt') ? 'purple' : ''); }).join('') +
        (h.ver ? tag(h.ver) : '') + (h.size ? tag(h.size) : '') + '</div>' +
        '</div>' +
        '<button class="btn-install" data-a="downloadMod" data-v="' + esc(h.slug || '') + '">' + esc(T('install')) + '</button>' +
        '</div>';
    }).join('');
    var body = hits.length ? cards :
      '<div class="empty"><svg class="empty-ic"><use href="#i-downloads" xlink:href="#i-downloads"/></svg><b>' +
      esc(st.dlLoading ? T('loading') : (st.dlErr ? T('searchFailed') : T('noResults'))) + '</b>' +
      (st.dlErr ? '<span class="muted small">' + esc(st.dlErr) + '</span>' : '') + '</div>';
    return {
      crumbs: [T('home'), T('downloads'), T('dTitle')],
      html:
        '<div class="phead"><div><h1>' + esc(T('dTitle')) + '</h1><p class="sub">' + esc(T('dSub')) + '</p></div></div>' +
        searchBox('d', T('searchD')) +
        '<div class="fchips">' + ['fAll', 'Optimization', 'Shaders', 'UI/HUD', 'Quality of Life', 'World Gen'].map(function (k, i) {
          return '<button class="fchip' + (i === 0 ? ' on' : '') + '">' + esc(k === 'fAll' ? T('fAll') : k) + '</button>';
        }).join('') + '</div>' +
        '<div class="sechead"><b>' + esc(T('explore')) + '</b><span class="tag">Modrinth</span></div>' +
        body,
      bar: null
    };
  };

  S.controls = function (st) {
    state = st;
    var info = st.info || {};
    function row(title, sub, on, act) {
      return '<div class="row-card"><div><b>' + esc(title) + '</b><span class="muted small">' + esc(sub) + '</span></div>' +
        '<button class="switch' + (on ? ' on' : '') + '" data-a="' + act + '"><i></i></button></div>';
    }
    if (PC) {
      /* The desktop has no floating button, no Do Not Disturb and no battery gate.
         What it does have is these keys, so that is what this screen lists. */
      var keys = [['ESC', T('keyEsc')], ['F5', T('keyF5')], ['Enter', T('keyEnter')]];
      return {
        crumbs: [T('home'), T('controls')],
        html:
          '<div class="phead"><div><h1>' + esc(T('cTitle')) + '</h1><p class="sub">' + esc(T('keys')) + '</p></div></div>' +
          keys.map(function (k) {
            return '<div class="row-card"><div><b class="keycap">' + esc(k[0]) + '</b><span class="muted small">' + esc(k[1]) + '</span></div></div>';
          }).join('') +
          '<div class="note">' + esc(T('inGameNote')) + '</div>',
        bar: null
      };
    }
    return {
      crumbs: [T('home'), T('controls')],
      html:
        '<div class="phead"><div><h1>' + esc(T('cTitle')) + '</h1><p class="sub">' + esc(T('cSub')) + '</p></div></div>' +
        '<button class="wide-btn" data-a="openEsc">' + esc(T('qaEsc')) + '</button>' +
        row(T('overlayTitle'), info.overlay ? T('on') : T('off'), info.overlay && info.overlayRunning, 'overlay') +
        row(T('dndTitle'), info.dnd ? T('on') : T('off'), info.dnd, 'dnd') +
        row(T('keepAwake'), T('keepAwakeSub'), st.awake, 'awake') +
        row(T('batteryTitle'), info.batteryOpt ? T('on') : T('off'), info.batteryOpt, 'battery') +
        '<div class="note">' + esc(T('needOverlay')) + '</div>',
      bar: null
    };
  };

  S.optimizer = function (st) {
    state = st;
    var info = st.info || {};
    var t = info.totalRamMb || 0, f = info.freeRamMb || 0;
    if (PC) {
      var perf = P.perf ? P.perf() : null;
      var perfOn = !!(perf && (perf.installed || (perf.mods && perf.mods.length)));
      var procs = (P.focusList ? P.focusList() : []) || [];
      var rows = procs.slice(0, 6).map(function (pr) {
        var name = pr.name || pr.app || pr.pid;
        return '<div class="row-card"><div><b>' + esc(name) + '</b><span class="muted small">' +
          esc((pr.cpu != null ? pr.cpu + '% CPU' : '') + (pr.memMb ? ' \u00b7 ' + Math.round(pr.memMb) + ' MB' : '')) +
          '</span></div><button class="btn-ghost" data-a="closeApp" data-v="' + esc(String(pr.pid || name)) + '">' +
          esc(T('close')) + '</button></div>';
      }).join('');
      return {
        crumbs: [T('home'), 'Apex Optimizer'],
        html:
          '<div class="phead"><div><h1>Apex Optimizer</h1><p class="sub">' + esc(T('optSub')) + '</p></div></div>' +
          '<div class="gauge card"><div class="gauge-top"><span class="muted">' + esc(T('freeRam')) + '</span><b>' + gb(f) + '</b></div>' +
          '<div class="mb-track big"><div class="mb-fill" style="width:' + memPct(info) + '%"></div></div>' +
          '<div class="gauge-foot"><span class="muted small"><bdi>' + esc(gb(t)) + '</bdi> ' + esc(T('total')) + '</span>' +
          '<span class="delta"><span class="muted">' + esc(T('allocate')) + ':</span> <bdi>' + esc(gb(info.memoryMb || 0)) + '</bdi></span></div></div>' +
          '<div class="stats">' + statCards(info) + '</div>' +
          '<div class="sechead"><b>' + esc(T('bgApps')) + '</b><button class="btn-ghost" data-a="scanApps">' + esc(T('scan')) + '</button></div>' +
          (rows || '<div class="note">' + esc(T('scanFirst')) + '</div>') +
          '<div class="row-card"><div><b>' + esc(T('perfMods')) + '</b><span class="muted small">Sodium \u00b7 Iris \u00b7 Lithium</span></div>' +
          '<button class="btn-ghost" data-a="perfInstall">' + esc(perfOn ? T('perfInstalled') : T('installPerf')) + '</button></div>' +
          '<div class="row-card"><div><b>' + esc(T('tuneInstance')) + '</b><span class="muted small">' + esc(T('tuneSub')) + '</span></div>' +
          '<button class="btn-ghost" data-a="optimizeProfile">' + esc(T('tune')) + '</button></div>' +
          '<div class="row-card"><div><b>' + esc(T('allocate')) + '</b><span class="muted small">' + (info.memoryMb || 0) + ' MB</span></div>' +
          '<button class="btn-ghost" data-a="mem">' + esc(T('edit')) + '</button></div>' +
          '<div class="row-card"><div><b>Java</b><span class="muted small">' + esc(info.java || T('automatic')) + '</span></div>' +
          '<button class="btn-ghost" data-a="java">' + esc(T('change')) + '</button></div>',
        bar: null
      };
    }
    return {
      crumbs: [T('home'), T('qaOpt')],
      html:
        '<div class="phead"><div><h1>' + esc(T('qaOpt')) + '</h1><p class="sub">Real numbers from this phone. No root needed.</p></div></div>' +
        '<div class="gauge card"><div class="gauge-top"><span class="muted">' + esc(T('freeRam')) + '</span><b>' + gb(f) + '</b></div>' +
        '<div class="mb-track big"><div class="mb-fill" style="width:' + memPct(info) + '%"></div></div>' +
        '<div class="gauge-foot"><span class="muted small">' + gb(t) + ' ' + esc(T('total')) + '</span><span class="delta" id="delta">' + (st.delta || '') + '</span></div></div>' +
        '<button class="boost-btn" data-a="boost"><svg><use href="#i-bolt" xlink:href="#i-bolt"/></svg><span>' + esc(T('boostNow')) + '</span></button>' +
        '<div class="stats">' + statCards(info) + '</div>' +
        '<div class="row-card"><div><b>' + esc(T('dndTitle')) + '</b><span class="muted small">' + esc(info.dnd ? T('on') : T('off')) + '</span></div>' +
        '<button class="switch' + (info.dnd ? ' on' : '') + '" data-a="dnd"><i></i></button></div>' +
        '<div class="row-card"><div><b>' + esc(T('keepAwake')) + '</b><span class="muted small">' + esc(T('keepAwakeSub')) + '</span></div>' +
        '<button class="switch' + (st.awake ? ' on' : '') + '" data-a="awake"><i></i></button></div>' +
        '<div class="note">A phone app without root cannot change the CPU governor or raise FPS. What it can do: close background apps, free RAM, cut notifications and stop the screen sleeping.</div>',
      bar: null
    };
  };

  window.Screens = S;
})();
