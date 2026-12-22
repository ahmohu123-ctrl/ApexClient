/* app.js — router + state + events. Platform access only through window.Platform. */
(function () {
  'use strict';
  var P = window.Platform, I = window.I18N, S = window.Screens;

  var state = {
    page: 'home', name: '',
    info: {}, launchers: [], mods: [], hits: [],
    allFiles: false, dlLoading: false, dlErr: null,
    q: { v: '', m: '', d: '' }, sel: { v: '' },
    awake: false, delta: '', defaultPkg: ''
  };

  function $(id) { return document.getElementById(id); }

  /* Two short sounds, generated into audio/ at build time - nothing sourced.
     They play on the controls themselves, never on the window, and the switch
     in Settings turns both off. */
  var SFX = { on: true, hover: null, click: null, last: 0 };
  function loadSfx() {
    try {
      SFX.hover = new Audio('audio/hover.wav');
      SFX.click = new Audio('audio/click.wav');
      SFX.hover.volume = 0.35; SFX.click.volume = 0.5;
    } catch (e) { }
  }
  function playSfx(kind) {
    if (!SFX.on) return;
    var a = SFX[kind];
    if (!a) return;
    if (kind === 'hover') { var now = Date.now(); if (now - SFX.last < 60) return; SFX.last = now; }
    try { a.currentTime = 0; a.play().catch(function () { }); } catch (e) { }
  }
  var SFX_SEL = 'button, .tab, .tile, .mcard, .account, .instance, .ic';
  document.addEventListener('pointerover', function (e) {
    if (e.target.closest && e.target.closest(SFX_SEL)) playSfx('hover');
  }, true);
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest(SFX_SEL)) playSfx('click');
  }, true);


  function load() {
    var i = P.info();
    if (i) state.info = i;
    state.launchers = P.launchers() || [];
    state.allFiles = P.allFiles();
    state.defaultPkg = (state.info && state.info.defaultPkg) || state.defaultPkg || (state.launchers[0] && state.launchers[0].pkg) || '';
    if (!state.sel.v) state.sel.v = state.defaultPkg;
    if (state.allFiles) { var m = P.scanMods(); state.mods = (m && m.mods) || []; }
    /* The search box is the only screen whose data arrives after the click, so its
       hits have to be re-read on every load - otherwise the results landed in the
       host's cache and the screen kept the empty list it rendered first. */
    if (state.page === 'downloads') {
      var r = P.modrinth(state.q.d || '', 0);
      if (r && r.hits) { state.hits = r.hits; state.dlErr = r.ok === false ? (r.error || null) : null; }
    }
    if (i && i.username) state.name = i.username;
    if (!state.name) state.name = (P.prefs && P.prefs().username) || 'Player';
  }

  function crumbs(list) {
    return '<div class="crumbs">' + (list || []).map(function (c, i, a) {
      return '<span' + (i === a.length - 1 ? ' class="cur"' : '') + '>' + c + '</span>';
    }).join('<i>\u203a</i>') + '</div>';
  }

  function render() {
    var sc = S[state.page](state);
    $('view').innerHTML = (sc.crumbs && sc.crumbs.length > 1 ? crumbs(sc.crumbs) : '') + sc.html;
    syncChrome();
    var bar = $('pagebar');
    if (sc.bar) { bar.innerHTML = sc.bar; bar.hidden = false; } else { bar.innerHTML = ''; bar.hidden = true; }
    $('dock').hidden = state.page !== 'home';
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-page') === state.page);
  }

  function syncChrome() {
    var l = state.launchers.filter(function (x) { return x.pkg === state.defaultPkg; })[0] || state.launchers[0];
    var name = l ? l.label : I.t('noLauncher');
    if ($('instName')) $('instName').textContent = name;
    if ($('loaderChip')) $('loaderChip').textContent = (state.info.model || '') + (state.info.cores ? ' \u00b7 ' + state.info.cores + ' ' + I.t('cores') : '');
    if ($('playSub')) $('playSub').textContent = I.t('launch');
    var nav = { navHome: 'home', navVersions: 'versions', navMods: 'mods', navControls: 'controls', navDownloads: 'downloads' };
    Object.keys(nav).forEach(function (id) { var e = $(id); if (e) e.textContent = I.t(nav[id]); });
  }

  function go(page) { state.page = page; render(); $('view').scrollTop = 0; }

  function sheet(title, html) {
    $('sheetTitle').textContent = title;
    $('sheetBody').innerHTML = html;
    $('sheetWrap').hidden = false;
  }
  function closeSheet() { $('sheetWrap').hidden = true; }
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.hidden = true; }, 2200);
  }

  function play(pkg) {
    var p = pkg || state.defaultPkg || (state.launchers[0] && state.launchers[0].pkg);
    if (!p) { sheet(I.t('noLauncher'), '<div class="opt-row"><div><span>' + I.t('noLauncherNote') + '</span></div></div>'); return; }
    var r = P.launch(p);
    if (r && r.ok) { toast(I.t('launch')); setTimeout(load, 900); }
    else toast(I.t('noLauncher'));
  }

  function boost() {
    var r = P.boost();
    if (!r) { toast(I.t('previewOnly')); return; }
    var d = (r.afterMb || 0) - (r.beforeMb || 0);
    state.delta = (d >= 0 ? '+' : '') + d + ' MB \u00b7 ' + (r.targets || 0) + ' ' + I.t('apps');
    toast(I.t('boostDone') + ' ' + (r.targets || 0) + ' ' + I.t('apps'));
    setTimeout(function () { load(); if (state.page === 'optimizer') render(); }, 1600);
  }

  function toggleOverlay() {
    var info = state.info || {};
    if (!info.overlay) { P.requestOverlay(); toast(I.t('needOverlay')); return; }
    if (info.overlayRunning) { P.stopOverlay(); toast(I.t('off')); }
    else {
      var r = P.startOverlay();
      if (r === 'needpermission') { P.requestOverlay(); toast(I.t('needOverlay')); }
      else toast(I.t('on'));
    }
    setTimeout(function () { load(); render(); }, 700);
  }

  function toggleDnd() {
    var r = P.setDnd(!(state.info && state.info.dnd));
    if (r && r.granted === false) toast(I.t('needOverlay'));
    setTimeout(function () { load(); render(); }, 800);
  }

  function searchMods(q) {
    state.dlLoading = true; render();
    var r = P.modrinth(q, 0);
    state.dlLoading = false;
    state.hits = (r && r.hits) || [];
    state.dlErr = (r && r.ok === false) ? (r.error || 'search failed') : null;
    render();
  }

  function settingsSheet() {
    var p = P.prefs ? P.prefs() : {};
    var jv = (P.java && P.java()) || {};
    var mem = p.memoryMb || 2048;
    var total = (state.info && state.info.totalRamMb) || 8192;
    sheet(I.t('settings'),
      '<div class="opt-row"><div><b>' + I.t('language') + '</b></div>' +
      '<button class="btn-ghost" data-a="lang">' + (I.get() === 'en' ? '\u0627\u0644\u0639\u0631\u0628\u064a\u0629' : 'English') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('sounds') + '</b><span>' + I.t('soundsSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="sound">' + (SFX.on ? I.t('on') : I.t('off')) + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('memory') + '</b><span>' + I.t('memGame') + ' ' + mem + ' MB \u00b7 ' + I.t('memPc') + ' ' + total + ' MB</span></div>' +
      '<button class="btn-ghost" data-a="mem">' + I.t('edit') + '</button></div>' +
      '<div class="opt-row"><div><b>Java</b><span>' + (jv.path || I.t('automatic')) + '</span></div>' +
      '<button class="btn-ghost" data-a="java">' + I.t('change') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('skins') + '</b><span>' + I.t('skinsSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="skins">' + I.t('open') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('qaOpt') + '</b></div><button class="btn-ghost" data-a="go" data-v="optimizer">' + I.t('open') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('backups') + '</b><span>' + I.t('backupsSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="backupNow">' + I.t('backupNow') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('focus') + '</b><span>' + I.t('focusSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="focus">' + I.t('scan') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('logs') + '</b><span>' + I.t('logsSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="logs">' + I.t('open') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('updateCheck') + '</b></div>' +
      '<button class="btn-ghost" data-a="updateCheck">' + I.t('check') + '</button></div>' +
      '<div class="opt-row"><div><b>' + I.t('about') + '</b><span>AClient v' + ((state.info && state.info.version) || '') + ' \u00b7 Electron</span></div></div>');
  }

  function accountsSheet() {
    var name = (P.prefs && P.prefs().username) || state.name || 'Player';
    sheet(I.t('accounts'),
      '<div class="opt-row"><div><b>' + I.t('offlineName') + '</b><span>' + I.t('offlineSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="offlineName">' + esc(name) + '</button></div>' +
      '<div class="opt-row"><div><b>Microsoft</b><span>' + I.t('msSub') + '</span></div>' +
      '<button class="btn-ghost" data-a="ms">' + I.t('signIn') + '</button></div>');
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  var searchTimer = null;

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute || !el.getAttribute('data-in')) return;
    var kind = el.getAttribute('data-in');
    state.q[kind] = el.value;
    clearTimeout(searchTimer);
    if (kind === 'd') { searchTimer = setTimeout(function () { searchMods(state.q.d); }, 450); return; }
    var v = el.value;
    searchTimer = setTimeout(function () {
      render();
      var again = document.getElementById('q-' + kind);
      if (again) { again.focus(); again.value = v; }
    }, 180);
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-a],[data-page]') : null;
    if (!el) return;
    var pg = el.getAttribute('data-page');
    if (pg) { go(pg); return; }
    var a = el.getAttribute('data-a'), v = el.getAttribute('data-v');
    switch (a) {
      case 'play': play(v); break;
      case 'playWithMods': play(); break;
      case 'setDefault': state.defaultPkg = v; P.setDefault(v); render(); break;
      case 'appInfo': P.appInfo(v); break;
      case 'go': go(v); break;
      case 'openEsc': P.openEsc(); break;
      case 'overlay': toggleOverlay(); break;
      case 'dnd': toggleDnd(); break;
      case 'awake': state.awake = !state.awake; P.keepAwake(state.awake); render(); break;
      case 'battery': P.ignoreBattery(); break;
      case 'boost': boost(); break;
      case 'grantFiles': P.requestAllFiles(); toast(I.t('grantFiles')); break;
      case 'lang':
        I.set(I.get() === 'en' ? 'ar' : 'en');
        if (P.setSettings) P.setSettings({ language: I.get() });
        document.documentElement.lang = I.get();
        document.documentElement.dir = I.get() === 'ar' ? 'rtl' : 'ltr';
        closeSheet(); load(); render();
        break;
      case 'toggleMod':
        var on = el.getAttribute('data-on') === '1';
        P.toggleMod(v, !on);
        el.classList.toggle('on', !on);
        el.setAttribute('data-on', on ? '0' : '1');
        break;
      case 'downloadMod':
        var hit = (state.hits || []).filter(function (h) { return h.slug === v; })[0];
        var res = P.downloadMod(v, hit ? hit.title : v);
        toast(res && res.ok ? I.t('downloading') : I.t('previewOnly'));
        break;
      case 'installVersion':
        sheet(I.t('installNew'), '<div class="opt-row"><div><span>' + I.t('vSub') + '</span></div></div>' +
          '<div class="opt-row"><button class="btn-ghost wide" data-a="play">' + I.t('open') + '</button></div>');
        break;
      case 'addMod':
        sheet(I.t('addMod'), '<div class="opt-row"><div><span>' + I.t('noModsNote') + '</span></div></div>' +
          '<div class="opt-row"><button class="btn-ghost wide" data-a="grantFiles">' + I.t('grantFiles') + '</button></div>');
        break;
      case 'tile':
        sheet(I.t(v === 'news' ? 'news' : v === 'mods' ? 'modpacks' : 'packs'), '<div class="opt-row"><div><span>' + I.t('previewOnly') + '</span></div></div>');
        break;
      case 'closeSheet': closeSheet(); break;
      case 'account': accountsSheet(); break;
      case 'settings': settingsSheet(); break;
      case 'openFolder': P.openFolder(); break;
      case 'backupNow':
        toast(I.t('loading'));
        P.backupNow().then(function (r) { toast(r && r.ok === false ? I.t('previewOnly') : I.t('backupDone')); });
        break;
      case 'focus':
        P.focus().then(function (r) {
          var n = (r && (r.count || (r.procs && r.procs.length))) || 0;
          toast(I.t('focusFound') + ' ' + n);
        });
        break;
      case 'logs': P.openLog(); break;
      case 'scanApps':
        toast(I.t('loading'));
        P.focus().then(function () { render(); toast(I.t('scan')); });
        break;
      case 'closeApp':
        P.closeApp(v).then(function () { render(); });
        break;
      case 'optimizeProfile':
        toast(I.t('loading'));
        P.optimizeProfile().then(function (r) { toast(r && r.ok === false ? I.t('previewOnly') : I.t('tuneDone')); });
        break;
      case 'updateCheck':
        P.checkUpdate().then(function (r) { toast(r && r.available ? I.t('updateReady') : I.t('updateNone')); });
        break;
      case 'sound':
        SFX.on = !SFX.on;
        P.setSettings({ sound: SFX.on });
        if (SFX.on) playSfx('click');
        settingsSheet();
        break;
      case 'java': P.chooseJava(); break;
      case 'perfInstall':
        toast(I.t('loading'));
        P.perfInstall().then(function (r) {
          toast(r && r.ok === false ? I.t('previewOnly') : I.t('perfInstalled'));
        });
        break;
      case 'skins':
        P.pickSkin().then(function () { closeSheet(); });
        break;
      case 'offlineName': {
        var n = window.prompt(I.t('offlineName'), (P.prefs && P.prefs().username) || state.name);
        if (n) P.setSettings({ username: n }).then(function () { closeSheet(); });
        break;
      }
      case 'ms':
        P.signIn().then(function (r) {
          if (r && r.ok === false) { toast(I.t('signInFailed')); return; }
          if (r && r.verificationUri) {
            P.signInOpen(r.verificationUri);
            sheet(I.t('signIn'), '<div class="opt-row"><div><b>' + esc(r.userCode || '') + '</b><span>' + esc(r.verificationUri) + '</span></div></div>' +
              '<div class="opt-row"><button class="btn-ghost wide" data-a="closeSheet">' + I.t('close') + '</button></div>');
          }
        });
        break;
      case 'mem': {
        var v = window.prompt(I.t('memory') + ' (MB)', String((P.prefs && P.prefs().memoryMb) || 2048));
        if (v) P.setSettings({ memoryMb: Number(v) || 2048 }).then(function () { closeSheet(); });
        break;
      }
    }
  });

  window.addEventListener('platform:update', function () {
    /* Repaint even while a search box has focus: refusing to render there meant a
       search that had come back never showed its results - the box stayed empty
       with the hits sitting in the cache. The caret is put back afterwards. */
    var ae = document.activeElement;
    var field = ae && ae.tagName === 'INPUT' ? ae.getAttribute('data-in') : null;
    var caret = field ? ae.selectionStart : 0;
    load();
    render();
    if (field) {
      var again = document.getElementById('q-' + field);
      if (again) { again.focus(); try { again.setSelectionRange(caret, caret); } catch (e) { } }
    }
  });

  window.apexBack = function () {
    if (!$('sheetWrap').hidden) { closeSheet(); return true; }
    if (state.page !== 'home') { go('home'); return true; }
    return false;
  };

  document.documentElement.lang = I.get();
  document.documentElement.dir = I.get() === 'ar' ? 'rtl' : 'ltr';
  var bw = document.getElementById('brandWord');
  if (bw) bw.textContent = window.BRAND || 'AClient';
  document.title = window.BRAND || 'AClient';

  loadSfx();
  if (P.prefs && P.prefs().sound === false) SFX.on = false;
  load();
  if (P.demo) state.hits = (P.modrinth('', 0) || {}).hits || [];
  render();

  if (location.hash) { var h = location.hash.replace('#', ''); if (S[h]) go(h); }

  setInterval(function () {
    var ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
    if (state.page === 'downloads') return;
    load(); render();
  }, 8000);
})();
