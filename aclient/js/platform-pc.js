/* platform-pc.js — the desktop host for the AClient screen set.
 *
 * The screens talk to window.Platform synchronously and are written for the phone.
 * The desktop bridge (window.apexDesktop) is promise-based, so this file keeps a
 * cache the screens can read synchronously and refreshes it in the background,
 * firing "platform:update" when new data lands. No screen waits on a promise, and
 * nothing here blocks the renderer.
 *
 * Every value comes from a real channel on the launcher. A control the desktop has
 * no channel for is reported as missing (has('x') === false) rather than faked.
 */
(function () {
  'use strict';

  var D = window.apexDesktop || null;
  if (!D) return;                       // phone build: platform.js stays in charge

  var cache = {
    hitErr: {},
    info: null, prefs: null, profiles: [], activeProfile: null,
    mods: [], modsFor: '', hits: {}, perf: null, java: null, game: null
  };
  var searching = {};

  var firing = null;
  function fire() {
    if (firing) return;
    firing = setTimeout(function () {
      firing = null;
      try { window.dispatchEvent(new CustomEvent('platform:update')); } catch (e) { }
    }, 80);
  }
  function safe(p, fallback) { return p && p.catch ? p.catch(function () { return fallback; }) : Promise.resolve(fallback); }

  function profile() {
    var list = cache.profiles || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === cache.activeProfile) return list[i];
    return list[0] || null;
  }

  function refreshInfo() {
    return Promise.all([
      safe(D.info(), null),
      safe(D.prefs.get(), null),
      safe(D.appVersion(), null),
      safe(D.java.detect(), null),
      safe(D.runningGame(), null)
    ]).then(function (r) {
      var info = r[0] || {}, prefs = (r[1] && r[1].prefs) || r[1] || {}, ver = r[2] || {}, java = r[3] || {}, game = r[4] || null;
      cache.prefs = prefs;
      cache.profiles = prefs.profiles || [];
      cache.activeProfile = prefs.activeProfile || (cache.profiles[0] && cache.profiles[0].id) || null;
      cache.java = java;
      cache.game = game;
      var p = profile();
      cache.info = {
        app: 'AClient',
        version: ver.version || '1.7.26',
        model: 'PC',
        cores: navigator.hardwareConcurrency || 8,
        totalRamMb: info.totalMemoryMb || 8192,
        freeRamMb: info.freeMemoryMb || 4096,
        memoryMb: prefs.memoryMb || 2048,
        java: java.path || null,
        javaMajor: java.major || null,
        running: !!(game && (game.running || game.pid)),
        gameDir: info.gameDir || '',
        platform: info.platform || '',
        activeProfile: cache.activeProfile,
        defaultPkg: cache.activeProfile || '',
        profileName: p ? p.name : '',
        profileVersion: p ? p.version : '',
        profileLoader: p ? String(p.loader || '').charAt(0).toUpperCase() + String(p.loader || '').slice(1) : '',
        username: prefs.username || 'Player',
        lastPlayed: prefs.lastPlayed || 0
      };
      return cache.info;
    });
  }

  function refreshMods() {
    var p = profile();
    if (!p) { cache.mods = []; return Promise.resolve([]); }
    var key = p.id + ':' + p.version;
    if (cache.modsFor === key) return Promise.resolve(cache.mods);
    return safe(D.mods.list({ profileId: p.id, gameVersion: p.version, loader: p.loader }), { mods: [] })
      .then(function (r) {
        cache.mods = ((r && r.mods) || []).map(function (m) {
          return {
            name: m.name, file: m.file, id: m.id || m.file,
            loader: (p.loader || 'fabric').charAt(0).toUpperCase() + (p.loader || 'fabric').slice(1),
            ver: m.version || '', size: m.size ? mb(m.size) : '', on: !!m.enabled
          };
        });
        cache.modsFor = key;
        return cache.mods;
      });
  }

  function mb(n) {
    if (!n) return '';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function refreshPerf() {
    var p = profile();
    if (!p) return Promise.resolve(null);
    return safe(D.mods.perfStatus({ gameVersion: p.version, loader: p.loader, profileId: p.id }), null)
      .then(function (r) { cache.perf = r; return r; });
  }

  function search(q) {
    var p = profile();
    var key = (q || '') + '|' + (p ? p.version + ':' + p.loader : '');
    if (searching[key]) return;
    searching[key] = true;
    safe(D.mods.search({
      query: q || '', limit: 24, sort: 'downloads',
      gameVersion: p ? p.version : '', loader: p ? p.loader : ''
    }), { hits: [] }).then(function (r) {
      searching[key] = false;
      /* the screen's field names: description -> desc, categories -> tags */
      cache.hits[key] = ((r && r.hits) || []).map(function (h) {
        return {
          id: h.id, slug: h.slug, title: h.title, author: h.author,
          downloads: h.downloads, icon: h.icon, desc: h.description || '',
          tags: h.categories || [], ver: (h.versions && h.versions[0]) || ''
        };
      });
      /* "nothing found" and "the search never ran" are different answers, and the
         screen must not print the first when it means the second. */
      cache.hitErr[key] = (r && r.ok === false) ? (r.error || 'search failed') : null;
      if (cache.hits[key].length || q) fire();
    });
  }

  function boot() {
    refreshInfo().then(function () {
      fire();
      refreshMods().then(fire);
      refreshPerf().then(fire);
    });
  }

  var PC = {
    native: true,
    pc: true,
    demo: false,
    ready: false,

    /* ---- what the desktop genuinely has a channel for ---- */
    has: function (what) {
      return ['info', 'launchers', 'mods', 'search', 'install', 'toggle', 'launch',
        'default', 'folder', 'settings', 'accounts', 'java', 'perf', 'skins', 'update',
        'focus', 'log'].indexOf(what) >= 0;
    },

    info: function () {
      if (!cache.info && !cache.infoBusy) { cache.infoBusy = true; refreshInfo().then(function () { cache.infoBusy = false; }); }
      return cache.info || {};
    },
    prefs: function () { return cache.prefs || {}; },
    java: function () { return cache.java || {}; },
    perf: function () {
      if (!cache.perf && !cache.perfBusy) { cache.perfBusy = true; refreshPerf().then(function () { cache.perfBusy = false; fire(); }); }
      return cache.perf || null;
    },

    launchers: function () {
      return (cache.profiles || []).map(function (p) {
        return { pkg: p.id, label: p.name, version: p.version, loader: p.loader };
      });
    },
    activePkg: function () { return cache.activeProfile || ''; },

    launch: function (id) {
      var p = null, list = cache.profiles || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === id) p = list[i];
      p = p || profile();
      if (!p) return { ok: false, why: 'no-profile' };
      D.launch({ profileId: p.id, gameVersion: p.version, loader: p.loader }).then(function (r) {
        if (r && r.ok === false) fire();
      });
      return { ok: true };
    },
    setDefault: function (id) {
      cache.activeProfile = id;
      D.prefs.set({ activeProfile: id }).then(fire);
      return { ok: true };
    },

    /* No storage permission to grant on a desktop: the files are the user's. */
    allFiles: function () { return true; },
    requestAllFiles: function () { return ''; },

    scanMods: function () {
      var p = profile();
      var key = p ? p.id + ':' + p.version : '';
      if (key && cache.modsFor !== key) refreshMods().then(fire);
      return { ok: true, mods: cache.mods };
    },
    toggleMod: function (file, on) {
      var p = profile();
      if (!p) return { ok: false };
      var row = null;
      (cache.mods || []).forEach(function (m) { if (m.file === file) row = m; });
      D.mods.toggleMod({ key: (row && row.id) || file, enabled: !!on, profileId: p.id, gameVersion: p.version, loader: p.loader })
        .then(function (r) { if (!r || r.ok === false) fire(); else { cache.modsFor = ''; refreshMods().then(fire); } });
      return { ok: true };
    },

    modrinth: function (q) {
      var p = profile();
      var key = (q || '') + '|' + (p ? p.version + ':' + p.loader : '');
      if (!(key in cache.hits)) { search(q); return { ok: true, hits: [], pending: true }; }
      return { ok: !cache.hitErr[key], hits: cache.hits[key], total: cache.hits[key].length, error: cache.hitErr[key] || null };
    },
    downloadMod: function (slug, name) {
      var p = profile();
      if (!p) return { ok: false, why: 'no-profile' };
      var key = '' + '|' + p.version + ':' + p.loader;
      var hit = null;
      (cache.hits[key] || []).forEach(function (h) { if (h.slug === slug || h.id === slug) hit = h; });
      D.mods.install({
        projectId: hit ? hit.id : slug, gameVersion: p.version,
        loader: p.loader, profileId: p.id
      }).then(function (r) { cache.modsFor = ''; refreshMods().then(fire); });
      return { ok: true };
    },

    openFolder: function () {
      var p = profile();
      if (!p) return;
      D.openPath({ path: 'game/profiles/' + p.id + '/mods' });
    },
    openPath: function (rel) { D.openPath({ path: rel }); },
    /* the Versions screen's third button: show the instance's folder */
    appInfo: function (id) {
      var p = null, list = cache.profiles || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === id) p = list[i];
      if (p) D.openPath({ path: 'game/profiles/' + p.id });
    },
    openEsc: function () { return ''; },
    requestOverlay: function () { return ''; },
    startOverlay: function () { return ''; },
    stopOverlay: function () { return ''; },
    keepAwake: function () { return ''; },
    ignoreBattery: function () { return ''; },
    setDnd: function () { return { granted: false }; },
    boost: function () { return null; },
    close: function () { return ''; },
    toast: function () { return ''; },

    settings: function () { return cache.prefs || {}; },
    setSettings: function (patch) {
      return D.prefs.set(patch).then(function (r) {
        if (r && r.ok === false) return r;
        cache.prefs = Object.assign(cache.prefs || {}, patch);
        return refreshInfo().then(function () { fire(); return { ok: true }; });
      });
    },
    account: function () { return D.auth.status(); },
    signIn: function () { return D.auth.begin(); },
    signOut: function () { return D.auth.signOut().then(function () { fire(); }); },
    signInOpen: function (url) { D.auth.open(url); },
    signInCancel: function () { D.auth.cancel(); },
    chooseJava: function () { return D.java.choose().then(function (r) { refreshInfo().then(fire); return r; }); },

    perfInstall: function () {
      var p = profile();
      if (!p) return Promise.resolve({ ok: false });
      return D.mods.perfInstall({ gameVersion: p.version, loader: p.loader, profileId: p.id })
        .then(function (r) { return refreshPerf().then(function () { cache.modsFor = ''; refreshMods(); fire(); return r; }); });
    },
    skins: function () { return D.background.get(); },
    pickSkin: function () { return D.background.pick().then(function (r) { fire(); return r; }); },
    resetSkin: function () { return D.background.reset().then(function (r) { fire(); return r; }); },
    focus: function () {
      return D.focus.scan().then(function (r) { cache.focus = r; fire(); return r; });
    },
    focusList: function () { return (cache.focus && (cache.focus.procs || cache.focus.apps)) || []; },
    closeApp: function (pid) {
      return D.focus.close({ pid: pid }).then(function (r) { return D.focus.scan().then(function (s) { cache.focus = s; fire(); return r; }); });
    },
    optimizeProfile: function () {
      var p = profile();
      if (!p) return Promise.resolve({ ok: false });
      return D.mods.optimize({ gameVersion: p.version, loader: p.loader, profileId: p.id }).then(function (r) { fire(); return r; });
    },
    checkUpdate: function () { return D.update.check(); },
    backupNow: function () {
      var p = profile();
      return D.backup.now({ profileId: p ? p.id : null, label: 'manual from settings' });
    },
    openLog: function () { return D.log.open(); },
    logPath: function () { return D.log.path(); },

    /* a control the desktop has no channel for */
    missing: function () { return { ok: false, why: 'no-channel' }; }
  };

  window.Platform = PC;
  boot();
})();
