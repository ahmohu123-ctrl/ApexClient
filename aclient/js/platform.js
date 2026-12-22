/* platform.js — the ONLY Android-aware file.
   Everything else (screens.js, app.js, i18n.js, css/) is plain web code.
   A host without Android (the PC launcher, a browser) implements the same
   object and the screens work unchanged. */
(function () {
  'use strict';

  var A = window.Android || null;
  var DEMO = /(\?|&)demo=1/.test(location.search);

  function j(fn, args) {
    if (!A || typeof A[fn] !== 'function') return null;
    try { var r = A[fn].apply(A, args || []); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }
  function s(fn, args) {
    if (!A || typeof A[fn] !== 'function') return '';
    try { return String(A[fn].apply(A, args || [])); } catch (e) { return ''; }
  }

  /* sample data, used only with ?demo=1 in a browser (never on the phone) */
  var now = Date.now();
  var DEMO_INFO = {
    app: 'AClient', version: '1.0.0', model: 'Samsung SM-A245F', android: '14', sdk: 34, cores: 8,
    totalRamMb: 8000, freeRamMb: 3250, thermal: 0, battery: 78, batteryTempC: 34.5,
    dnd: false, dndGranted: true, overlay: true, overlayRunning: false, batteryOpt: false,
    lastPlayed: now - 7200000, lastPkg: 'net.kdt.pojavlaunch', defaultPkg: 'net.kdt.pojavlaunch', allFiles: true
  };
  var DEMO_LAUNCHERS = [{ pkg: 'net.kdt.pojavlaunch', label: 'PojavLauncher', version: '3.6.0' }];
  var DEMO_MODS = [
    { name: 'Sodium', file: 'sodium-0.5.11.jar', loader: 'Fabric', cat: 'Optimization', ver: '0.5.11', size: '2.4 MB', on: true, icon: 'drop' },
    { name: 'Iris Shaders', file: 'iris-1.7.3.jar', loader: 'Fabric', cat: 'Optimization', ver: '1.7.3', size: '10.8 MB', on: true, icon: 'iris' },
    { name: 'Just Enough Items', file: 'jei-15.3.0.jar', loader: 'Fabric', cat: 'Utility', ver: '15.3.0', size: '1.4 MB', on: true, icon: 'jei' },
    { name: 'Xaero\u2019s Minimap', file: 'xaeros_minimap.jar', loader: 'Fabric', cat: 'Utility', ver: '24.2.0', size: '3.3 MB', on: true, icon: 'map' },
    { name: 'Lithium', file: 'lithium-0.12.1.jar', loader: 'Fabric', cat: 'Optimization', ver: '0.12.1', size: '2.6 MB', on: true, icon: 'leaf' },
    { name: 'AppleSkin', file: 'appleskin-2.5.1.jar', loader: 'Fabric', cat: 'Utility', ver: '2.5.1', size: '2.8 MB', on: false, icon: 'apple' }
  ];
  var DEMO_MR = [
    { title: 'Sodium', author: 'CaffeineMC', downloads: 35000000, desc: 'Performance optimization, increases FPS', tags: ['Fabric', 'Optimization'], ver: '1.21.1', size: '2.4 MB', icon: 'https://cdn.modrinth.com/data/AANobbMI/295862f4724dc3f78df3447ad6072b2dcd0958a0_96.webp', slug: 'sodium' },
    { title: 'Iris Shaders', author: 'IrisTeam', downloads: 22000000, desc: 'Modern shader pack support', tags: ['Fabric', 'Shaders'], ver: '1.21.1', size: '10.8 MB', icon: '', slug: 'iris' },
    { title: 'Just Enough Items', author: 'mezz', downloads: 118000000, desc: 'Item and recipe viewing utility', tags: ['Fabric', 'Forge', 'Utility'], ver: '1.21.1', size: '1.4 MB', icon: '', slug: 'jei' },
    { title: 'Replay Mod', author: 'CrushedPixel', downloads: 8000000, desc: 'Record and edit Minecraft gameplay', tags: ['Fabric', 'Utility'], ver: '1.21.1', size: '2.4 MB', icon: '', slug: 'replaymod' }
  ];

  window.Platform = {
    native: !!A,
    demo: DEMO,

    info: function () { return j('info') || (DEMO ? DEMO_INFO : null); },
    scan: function () { return j('scan') || (DEMO ? DEMO_INFO : null); },
    boost: function () { return j('boost') || (DEMO ? { targets: 23, beforeMb: 3250, afterMb: 3890 } : null); },
    setDnd: function (on) { return j('setDnd', [on]) || (DEMO ? { granted: true, on: on } : null); },
    launchers: function () { return j('launchers') || (DEMO ? DEMO_LAUNCHERS : []); },
    launch: function (pkg) { return j('launch', [pkg]) || (DEMO ? { ok: true } : null); },
    setDefault: function (pkg) { s('setDefault', [pkg]); return true; },
    appInfo: function (pkg) { s('openAppInfo', [pkg]); },
    requestOverlay: function () { return s('requestOverlay'); },
    startOverlay: function () { return s('startOverlay'); },
    stopOverlay: function () { return s('stopOverlay'); },
    keepAwake: function (on) { return s('keepAwake', [on]); },
    ignoreBattery: function () { return s('requestIgnoreBattery'); },
    openEsc: function () { return s('openEsc'); },
    openApp: function () { return s('openApp'); },
    close: function () { return s('close'); },
    toast: function (m) { if (A && A.toast) { try { A.toast(m); return; } catch (e) { } } },

    allFiles: function () { var i = this.info(); return !!(i && i.allFiles); },
    requestAllFiles: function () { return s('requestAllFiles'); },
    scanMods: function () { return j('scanMods') || (DEMO ? { ok: true, mods: DEMO_MODS } : { ok: false, mods: [] }); },
    toggleMod: function (file, on) { return j('toggleMod', [file, on]) || (DEMO ? { ok: true } : null); },
    modrinth: function (q, offset) { return j('modrinthSearch', [q || '', offset || 0]) || (DEMO ? { ok: true, hits: DEMO_MR, total: 5000 } : { ok: false, hits: [] }); },
    downloadMod: function (url, name) { return j('downloadMod', [url, name]) || (DEMO ? { ok: true } : null); }
  };
})();
