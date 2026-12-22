(function () {
  'use strict';
  var A = window.Android || null;
  var LS = window.localStorage;
  var lang = (LS && LS.getItem('apex.lang')) || 'en';

  var S = {
    en: { title: 'PAUSED', resume: 'Resume', opt: 'Optimizer', lang: 'Language', home: 'Back to AClient',
      free: 'Free RAM', boost: 'Free memory now', dnd: 'Do Not Disturb', back: 'Back', total: 'total',
      on: 'On', off: 'Off', freed: 'Freed' },
    ar: { title: 'متوقف', resume: 'كمّل اللعب', opt: 'المحسّن', lang: 'اللغة', home: 'رجوع لـ AClient',
      free: 'الرام الفاضية', boost: 'فضّي الرام دلوقتي', dnd: 'عدم الإزعاج', back: 'رجوع', total: 'الإجمالي',
      on: 'شغال', off: 'مقفول', freed: 'اتفضّى' }
  };
  function t(k) { return (S[lang] && S[lang][k]) || S.en[k] || k; }
  function $(id) { return document.getElementById(id); }

  function call(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (!A || typeof A[fn] !== 'function') return null;
    try { var r = A[fn].apply(A, args); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }
  function callStr(fn) {
    if (!A || typeof A[fn] !== 'function') return '';
    try { return String(A[fn]()); } catch (e) { return ''; }
  }
  function gb(mb) { return (mb / 1024).toFixed(1) + ' GB'; }

  var info = null;

  function paint() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('title').textContent = t('title');
    $('bResume').textContent = t('resume');
    $('bOpt').textContent = t('opt');
    $('bLang').textContent = t('lang');
    $('bHome').textContent = t('home');
    $('lFree').textContent = t('free');
    $('bBoost').textContent = t('boost');
    $('bDnd').textContent = t('dnd');
    $('bBack').textContent = t('back');
  }

  function render() {
    info = call('info') || info || { totalRamMb: 8000, freeRamMb: 3200, battery: 78, batteryTempC: 34.5, cores: 8, thermal: 0, dnd: false };
    var total = info.totalRamMb || 0, free = info.freeRamMb || 0;
    var used = Math.max(0, total - free);
    $('free').textContent = gb(free);
    $('fill').style.width = total ? Math.round(used / total * 100) + '%' : '0%';
    $('total').textContent = gb(total) + ' ' + t('total');
    $('dndState').textContent = info.dnd ? t('on') : t('off');

    var chips = [];
    if (info.battery >= 0) chips.push(info.battery + '%');
    if (info.batteryTempC) chips.push(info.batteryTempC.toFixed(1) + '°C');
    if (info.cores) chips.push(info.cores + ' cores');
    $('chips').innerHTML = chips.map(function (c) { return '<span class="chip">' + c + '</span>'; }).join('');
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'resume') { if (A) callStr('close'); else history.back(); }
    else if (act === 'opt') { $('menu').hidden = true; $('optPanel').hidden = false; render(); }
    else if (act === 'back') { $('optPanel').hidden = true; $('menu').hidden = false; }
    else if (act === 'boost') {
      var r = call('boost');
      if (r) {
        var d = (r.afterMb || 0) - (r.beforeMb || 0);
        $('delta').textContent = (d >= 0 ? '+' : '') + d + ' MB · ' + (r.targets || 0);
        setTimeout(render, 1600);
      }
    }
    else if (act === 'dnd') { var rr = call('setDnd', !(info && info.dnd)); setTimeout(render, 800); }
    else if (act === 'lang') { lang = lang === 'en' ? 'ar' : 'en'; if (LS) LS.setItem('apex.lang', lang); paint(); render(); }
    else if (act === 'home') { if (A) callStr('openApp'); }
  });

  paint();
  render();
  setInterval(render, 5000);
})();
