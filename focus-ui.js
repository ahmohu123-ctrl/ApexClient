/* APEX FOCUS - the screen between PLAY and the game.
 *
 * Press PLAY and, before Minecraft starts, the launcher shows what is holding
 * RAM on this PC, how much of it the game can take back, and lets the player
 * choose app by app what closes. The choice for every app is remembered, so
 * the second time it is one click.
 *
 * Real numbers only: the list comes from the desktop bridge (electron/focus.js,
 * which reads the live process table). In a plain browser there is no process
 * table, so the screen stays out of the way unless it is opened as a preview
 * with ?focus=demo, which is how the screenshots are taken. */

(function () {
  "use strict";

  var EN = {
    "focus.kicker": "APEX FOCUS",
    "focus.title": "Close what the game doesn't need",
    "focus.sub": "Measured on this PC right now, not guessed.",
    "focus.gain": "RAM back for the game",
    "focus.before": "Game memory",
    "focus.apps": "Running in the background",
    "focus.appsCount": "{n} apps",
    "focus.appsCountOne": "1 app",
    "focus.empty": "There is nothing here I can close.",
    "focus.emptyWhy": "Could not read the apps on this PC: {why}. You can still play.",
    "focus.procs": "{n} processes",
    "focus.procsOne": "1 process",
    "focus.remember": "Remember my choice for each app",
    "focus.skip": "Play without closing",
    "focus.launch": "Close and play",
    "focus.launchN": "Close {n} and play",
    "focus.close": "CLOSE",
    "focus.keep": "KEEP",
    "focus.scanning": "Reading what is running…",
    "focus.closing": "Closing {n}…",
    "focus.failed": "could not be closed",
    "focus.playAnyway": "Play anyway",
    "focus.outcomeFailed": "Nothing will be freed: {n} refused to close.",
    "focus.outcomePartial": "{n} could not be closed.",
    "focus.closed": "CLOSED",
    "focus.onlyUs": "Only Apex Client does this before PLAY.",
    "focus.legendGame": "Game now", "focus.labelGame": "اللعبة", "focus.labelFree": "هيتفرغ",
    "focus.legendFree": "Freed for it",
    "focus.howCloseTitle": "CLOSE",
    "focus.howClose": "quits the app, the same as its X button.",
    "focus.howKeepTitle": "KEEP",
    "focus.howKeep": "leaves it running and the game shares the RAM.",
    "focus.stat": "{n} apps are holding {size} right now.",
    "focus.cancel": "Back",
    "focus.toPlay": "for Minecraft",
    "focus.titleAttr": "APEX FOCUS - what closes before the game starts"
  };

  var AR = {
    "focus.kicker": "وضع التركيز",
    "focus.title": "اقفل اللي اللعبة مش محتاجاه",
    "focus.sub": "مقيس على الجهاز ده دلوقتي، مش تخمين.",
    "focus.gain": "رام راجع للعبة",
    "focus.before": "ذاكرة اللعبة",
    "focus.apps": "شغال في الخلفية",
    "focus.appsCount": "{n} برامج",
    "focus.appsCountOne": "برنامج واحد",
    "focus.empty": "مفيش برامج أقدر أقفلها.",
    "focus.emptyWhy": "مقدرتش أقرأ البرامج اللي على الجهاز: {why}. تقدر تلعب عادي.",
    "focus.procs": "{n} عمليات",
    "focus.procsOne": "عملية واحدة",
    "focus.remember": "افتكر اختياري لكل برنامج",
    "focus.skip": "العب من غير ما تقفل",
    "focus.launch": "اقفل والعب",
    "focus.launchN": "اقفل {n} والعب",
    "focus.close": "اقفلها",
    "focus.keep": "سيبها",
    "focus.scanning": "بقرأ اللي شغال دلوقتي…",
    "focus.closing": "بيقفل {n}…",
    "focus.failed": "مقدرتش أقفله",
    "focus.playAnyway": "العب كده",
    "focus.outcomeFailed": "مفيش رام هيتحرر: {n} رفضوا يقفلوا.",
    "focus.outcomePartial": "{n} مقدرش يتقفل.",
    "focus.closed": "مقفول",
    "focus.onlyUs": "دي حاجة أبيكس بس قبل ما تلعب.",
    "focus.legendGame": "اللعبة دلوقتي",
    "focus.legendFree": "اللي هيرجع لها",
    "focus.howCloseTitle": "اقفل",
    "focus.howClose": "بيقفل البرنامج، زي ما تدوس على X بالظبط.",
    "focus.howKeepTitle": "سيب",
    "focus.howKeep": "بيسيبه شغال واللعبة تتقاسم الرام معاه.",
    "focus.stat": "{n} برامج ماسكة {size} دلوقتي.",
    "focus.cancel": "رجوع",
    "focus.toPlay": "لماينكرافت",
    "focus.titleAttr": "وضع التركيز - اللي بيتقفل قبل ما اللعبة تبدأ"
  };

  // One string table for the whole app: app.js's translator reads these, so the
  // focus screen follows the language toggle like every other screen.
  window.STRINGS = window.STRINGS || { en: {}, ar: {} };
  Object.keys(EN).forEach(function (k) { window.STRINGS.en[k] = EN[k]; });
  Object.keys(AR).forEach(function (k) { window.STRINGS.ar[k] = AR[k]; });

  function t(key, vars) {
    var lang = document.documentElement.lang === "ar" ? "ar" : "en";
    var table = (window.STRINGS && window.STRINGS[lang]) || EN;
    var text = table[key] || EN[key] || key;
    if (vars) Object.keys(vars).forEach(function (v) { text = text.replace("{" + v + "}", vars[v]); });
    return text;
  }

  var PREF_KEY = "apex.focus.v1";
  var state = {
    open: false,
    busy: false,
    demo: false,
    apps: [],
    pick: {},          // app key -> true when it closes
    remember: true,
    bypass: false,     // set while we replay the PLAY click
    scanNote: "",      // why the list is empty, when it is
    scanMethod: "",
    forcePlay: false,  // set after a failed close: the next press just plays
    failures: {},      // app key -> why Windows would not close it
    closed: {},        // app key -> it is closed right now, not a promise
    gameMb: 4096
  };

  function $(id) { return document.getElementById(id); }
  function bridge() {
    return window.apexDesktop && window.apexDesktop.focus ? window.apexDesktop.focus : null;
  }

  function fmtMb(mb) {
    if (mb >= 1024) return (Math.round(mb / 102.4) / 10).toFixed(1) + " GB";
    return Math.round(mb) + " MB";
  }

  // ------------------------------------------------------------ saved choices
  function readPrefs() {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writePrefs(patch) {
    var next = Object.assign(readPrefs(), patch || {});
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch (e) {}
    // the real file survives a reinstall; localStorage is only the fallback
    var b = window.apexDesktop;
    if (b && b.prefs && b.prefs.set) {
      b.prefs.set({ focusChoices: next.choices || {}, focusRemember: next.remember !== false }).catch(function () {});
    }
  }
  function gameMemoryMb() {
    try {
      var raw = localStorage.getItem("apex.launcher.v1");
      var st = raw ? JSON.parse(raw) : null;
      var mem = st && st.settings && st.settings.memory;
      if (mem) {
        var m = String(mem).match(/([0-9.]+)\s*(GB|MB)/i);
        if (m) return Math.round(parseFloat(m[1]) * (/gb/i.test(m[2]) ? 1024 : 1));
      }
    } catch (e) {}
    var mb = parseInt(localStorage.getItem("apex.memoryMb") || "0", 10);
    return mb || 4096;
  }

  // ------------------------------------------------------------- sample data
  // Preview only (?focus=demo). Never used when the desktop bridge is present.
  function demoApps() {
    return [
      { pid: 7180, pids: [7180, 7192, 7204, 7216, 7230, 7244, 7258, 7266, 7280, 7294, 7308, 7320], processes: 12, key: "chrome.exe", name: "Google Chrome", exe: "chrome.exe", ramMb: 1846, title: "YouTube - Google Chrome" },
      { pid: 9024, pids: [9024], processes: 1, key: "robloxstudiobeta.exe", name: "Roblox Studio", exe: "RobloxStudioBeta.exe", ramMb: 1182, title: "Baseplate - Roblox Studio" },
      { pid: 4412, pids: [4412, 4430, 4451, 4466, 4480, 4492], processes: 6, key: "discord.exe", name: "Discord", exe: "Discord.exe", ramMb: 764, title: "Discord" },
      { pid: 3390, pids: [3390, 3402, 3418, 3430], processes: 4, key: "code.exe", name: "Visual Studio Code", exe: "Code.exe", ramMb: 612, title: "app.js - ApexClient - Visual Studio Code" },
      { pid: 5561, pids: [5561, 5575, 5589], processes: 3, key: "spotify.exe", name: "Spotify", exe: "Spotify.exe", ramMb: 428, title: "Spotify Premium" },
      { pid: 8820, pids: [8820, 8834, 8850], processes: 3, key: "msedge.exe", name: "Microsoft Edge", exe: "msedge.exe", ramMb: 391, title: "Modrinth - Microsoft Edge" },
      { pid: 2104, pids: [2104, 2118], processes: 2, key: "steam.exe", name: "Steam", exe: "steam.exe", ramMb: 306, title: "Steam" },
      { pid: 6633, pids: [6633], processes: 1, key: "whatsapp.exe", name: "WhatsApp", exe: "WhatsApp.exe", ramMb: 244, title: "WhatsApp" },
      { pid: 1177, pids: [1177], processes: 1, key: "obs64.exe", name: "OBS Studio", exe: "obs64.exe", ramMb: 198, title: "OBS 31.0.0" }
    ];
  }

  // ------------------------------------------------------------------ render
  function renderRows() {
    var list = $("focus-list");
    if (!list) return;
    list.innerHTML = state.apps.map(function (app) {
      var on = !!state.pick[app.key];
      var why = state.failures[app.key];
      var done = !!state.closed[app.key];
      // the label is the state, always: CLOSE means a press closes it now, KEEP
      // means a press selects it, CLOSED means it is gone and the press does nothing
      return '<li class="focus-row' + (why ? " is-failed" : "") + (done ? " is-closed" : "") + '" data-key="' + app.key + '">' +
        '<span class="focus-icon" aria-hidden="true">' + app.name.charAt(0).toUpperCase() + '</span>' +
        '<span class="focus-copy"><span class="focus-name">' + esc(app.name) + '</span>' +
        '<span class="focus-sub">' + (why ? esc(why) : esc(app.exe) + subFor(app)) + '</span></span>' +
        '<span class="focus-ram" dir="ltr">' + fmtMb(app.ramMb) + '</span>' +
        '<button class="focus-switch' + (done ? " is-done" : (on ? " is-close" : "")) + '" type="button" data-focus-toggle="' + app.key + '"' +
        (done ? ' disabled' : '') + ' aria-pressed="' + (on ? "true" : "false") + '">' +
        '<span class="focus-switch-dot"></span><span class="focus-switch-label">' +
        (done ? t("focus.closed") : (on ? t("focus.close") : t("focus.keep"))) + '</span></button>' +
        '</li>';
    }).join("");
    var wrap = document.querySelector(".focus-list-wrap");
    if (wrap) wrap.classList.toggle("is-empty", !state.apps.length);
    var empty = $("focus-empty");
    if (empty) {
      empty.hidden = state.apps.length > 0;
      if (!state.apps.length) {
        empty.textContent = state.scanNote
          ? t("focus.emptyWhy", { why: scanReasonAr(state.scanNote) })
          : t("focus.empty");
      }
    }
    var stat = $("focus-stat");
    if (stat) {
      // only what is still running: a closed app is not holding anything, and
      // this line must not read like a promise it has already kept
      var live = state.apps.filter(function (app) { return !state.closed[app.key]; });
      var used = live.reduce(function (sum, app) { return sum + app.ramMb; }, 0);
      stat.innerHTML = live.length
        ? esc(t("focus.stat", { n: live.length, size: "\u0001" })).replace("\u0001", "<bdi dir=\"ltr\">" + esc(fmtMb(used)) + "</bdi>")
        : "";
      stat.hidden = !live.length;
    }
    var count = $("focus-count");
    if (count) {
      count.textContent = state.apps.length === 1
        ? t("focus.appsCountOne")
        : t("focus.appsCount", { n: state.apps.length });
    }
    paintGain();
  }

  function subFor(app) {
    var procs = Number(app.processes) || 1;
    var tail = procs > 1 ? (procs === 1 ? t("focus.procsOne") : t("focus.procs", { n: procs })) : (app.title || "");
    return tail ? " · " + esc(tail) : "";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  // what the panel promises must be what will actually happen: an app that
  // refused to close frees nothing, so it is not counted
  // the panel promises only what will actually happen: an app that refused is
  // not counted, an app that is already closed is
  function counts(app) {
    if (state.failures[app.key]) return false;
    return !!(state.closed[app.key] || state.pick[app.key]);
  }
  function freedMb() {
    return state.apps.reduce(function (sum, app) { return sum + (counts(app) ? app.ramMb : 0); }, 0);
  }
  function pickedCount() {
    return state.apps.filter(function (app) { return counts(app) && !state.closed[app.key]; }).length;
  }
  function refusedCount() {
    return state.apps.filter(function (app) { return !!state.failures[app.key]; }).length;
  }

  // The launcher reports why it could not read the process list in English. That
  // sentence lands in the middle of an Arabic screen, so the known reasons are
  // translated here and anything unknown is left as it came rather than guessed.
  var SCAN_REASONS = {
    "process list needs Windows": "قائمة البرامج متاحة على ويندوز بس",
    "no answer from the launcher": "اللانشر ما ردّش",
    "scan failed": "القراءة فشلت"
  };
  function scanReasonAr(why) {
    var raw = String(why || "").trim();
    return SCAN_REASONS[raw] || raw;
  }

  function paintGain() {
    var freed = freedMb();
    var game = state.gameMb;
    var gain = $("focus-gain");
    if (gain) gain.textContent = (freed ? "+" : "") + fmtMb(freed);
    // the amounts, not a colour key: a number survives a cheap screen and a player
    // who cannot tell the two greens apart
    var labelGame = $("focus-label-game");
    if (labelGame) labelGame.textContent = t("focus.labelGame") + " " + fmtMb(game);
    var labelFree = $("focus-label-free");
    if (labelFree) labelFree.textContent = t("focus.labelFree") + " " + fmtMb(freed);
    var before = $("focus-before");
    if (before) before.textContent = fmtMb(game) + " \u2192 " + fmtMb(game + freed);
    var gameBar = $("focus-bar-game");
    var freeBar = $("focus-bar-free");
    // A bar at zero cannot be full. With nothing freed the game's share is the whole
    // bar and the free segment is empty - it used to divide by a forced minimum and
    // draw the empty segment across the entire width.
    var total = game + freed;
    if (gameBar) gameBar.style.width = total > 0 ? Math.round((game / total) * 1000) / 10 + "%" : "0%";
    if (freeBar) freeBar.style.width = total > 0 && freed > 0 ? Math.round((freed / total) * 1000) / 10 + "%" : "0%";
    var outcome = $("focus-outcome");
    if (outcome) {
      var refused = refusedCount();
      outcome.hidden = !refused;
      if (refused) {
        // only say "nothing will be freed" when that is true
        outcome.textContent = freedMb() > 0
          ? t("focus.outcomePartial", { n: refused })
          : t("focus.outcomeFailed", { n: refused });
      }
    }
    var launch = $("focus-launch");
    if (launch && !state.busy) {
      var n = pickedCount();
      launch.textContent = n ? t("focus.launchN", { n: n })
        : (state.apps.length ? t("focus.launch") : t("play", "PLAY"));
    }
  }

  function loadSavedPrefs(done) {
    var b = window.apexDesktop;
    if (!b || !b.prefs || !b.prefs.get) { done(); return; }
    b.prefs.get().then(function (res) {
      var p = (res && res.prefs) || {};
      if (p.focusChoices && typeof p.focusChoices === "object") {
        try {
          localStorage.setItem(PREF_KEY, JSON.stringify({
            choices: p.focusChoices,
            remember: p.focusRemember !== false
          }));
        } catch (e) {}
      }
      done();
    }).catch(function () { done(); });
  }

  function applyRemembered() {
    var prefs = readPrefs();
    var choices = prefs.choices || {};
    state.remember = prefs.remember !== false;
    var box = $("focus-remember");
    if (box) box.checked = state.remember;
    state.pick = {};
    state.apps.forEach(function (app) {
      var saved = choices[app.key];
      if (saved === "close") state.pick[app.key] = true;
      else if (saved === "keep") state.pick[app.key] = false;
      else state.pick[app.key] = app.ramMb >= 300; // first time: the heavy ones
    });
  }

  // ------------------------------------------------------------------- open
  function open() {
    var layer = $("focus-layer");
    if (!layer || state.open) return;
    state.open = true;
    state.busy = false;
    state.forcePlay = false;
    state.failures = {};
    state.closed = {};
    state.gameMb = gameMemoryMb();
    layer.hidden = false;
    layer.setAttribute("aria-hidden", "false");
    document.body.classList.add("focus-open");
    $("focus-list").innerHTML = '<li class="focus-scanning">' + esc(t("focus.scanning")) + '</li>';
    var launch = $("focus-launch");
    if (launch) launch.disabled = true;
    paintGain();
    refreshStrings();

    if (state.demo) {
      state.apps = demoApps();
      applyRemembered();
      renderRows();
      if (launch) launch.disabled = false;
      return;
    }

    // choices live in prefs.json so they survive a reinstall; localStorage is
    // the copy the browser preview uses
    loadSavedPrefs(function () {
      var b0 = bridge();
      if (!b0) { close(); return; }
      // If the scan never answers the layer sits over the whole launcher and every
    // control behind it is dead. A screen that covers the app must always have a
    // way out, so the scan gets a deadline.
    var scanGuard = setTimeout(function () {
      if (!state.open) return;
      state.scanNote = t("focus.empty");
      state.apps = [];
      renderRows();
      if (launch) launch.disabled = false;
      if (window.ApexEngine) window.ApexEngine.toast(t("focus.onlyUs"));
    }, 8000);
    b0.scan().then(function (res) {
      clearTimeout(scanGuard);
        var failed = !res || res.ok === false;
        // an empty list means two different things: nothing heavy is running
        // (fine, say so) or the table could not be read (say why)
        var readSomething = !!(res && res.ok !== false && (res.processRows || 0) > 0);
        state.scanNote = failed || !readSomething
          ? ((res && (res.reason || res.note)) || "no answer from the launcher")
          : "";
        state.scanMethod = (res && res.method) || "";
        state.apps = failed ? [] : (res.apps || []).slice(0, 24);
        // A dialog that exists to offer you something, opened when it has nothing
        // to offer, teaches the player to dismiss it without reading. Nothing to
        // close (or a list that cannot be read on this system) goes straight to
        // the launch the player asked for.
        if (!state.apps.length) {
          close();
          playNow();
          return;
        }
        applyRemembered();
        renderRows();
        if (launch) launch.disabled = false;
        // the screen never pretends: an empty or unreadable list says which it is
        if (window.ApexDesktopNote) {
          window.ApexDesktopNote(failed
            ? t("focus.emptyWhy", { why: state.scanNote })
            : t("focus.apps") + ": " + state.apps.length);
        }
      }).catch(function (err) {
        state.apps = [];
        state.scanNote = window.ApexErrorText(err, "scan failed");
        renderRows();
        if (launch) launch.disabled = false;
      });
    });
    return;

    if (!bridge()) { close(); return; }
  }

  function refreshStrings() {
    // data-i18n elements are painted by app.js's applyLanguage; our dynamic
    // parts (counts, buttons, switches) are painted here.
    Array.prototype.forEach.call(document.querySelectorAll("#focus-layer [data-i18n]"), function (el) {
      var key = el.getAttribute("data-i18n");
      var text = t(key);
      if (text && text !== key) el.textContent = text;
    });
    var closeBtn = $("focus-close");
    if (closeBtn) closeBtn.setAttribute("aria-label", t("focus.cancel"));
  }

  function close() {
    var layer = $("focus-layer");
    if (!layer) return;
    state.open = false;
    state.busy = false;
    layer.hidden = true;
    layer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("focus-open");
  }

  function playNow() {
    // replay the real PLAY click: every step app.js owns (memory, profile,
    // watchdog, progress) runs exactly as it would without us
    state.bypass = true;
    var btn = $("play-button");
    if (btn) btn.click();
    setTimeout(function () { state.bypass = false; }, 60);
  }

  // A press on a row that says CLOSE closes that app straight away: the label
  // is an action, not a wish, and what happened is written back on the row.
  function closeOne(app) {
    var b = bridge();
    if (!b) return;
    state.busy = true;
    renderRows();
    var row = document.querySelector('.focus-row[data-key="' + app.key + '"]');
    if (row) row.classList.add("is-closing");
    b.close({ pids: app.pids || [app.pid], name: app.name }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        state.closed[app.key] = true;
        state.pick[app.key] = true;
        delete state.failures[app.key];
        if (state.remember) {
          var choices = Object.assign({}, readPrefs().choices || {});
          choices[app.key] = "close";
          writePrefs({ choices: choices, remember: true });
        }
      } else {
        state.failures[app.key] = (res && (res.reason || (res.failed && res.failed[0] && res.failed[0].reason))) || t("focus.failed");
      }
      renderRows();
    }).catch(function (err) {
      state.busy = false;
      state.failures[app.key] = window.ApexErrorText(err, t("focus.failed"));
      renderRows();
    });
  }

  function confirmLaunch() {
    if (state.busy) return;
    if (state.forcePlay) { close(); playNow(); return; }
    var chosen = state.apps.filter(function (app) {
      return state.pick[app.key] && !state.closed[app.key] && !state.failures[app.key];
    });

    if (state.remember) {
      var choices = {};
      state.apps.forEach(function (app) { choices[app.key] = state.pick[app.key] ? "close" : "keep"; });
      writePrefs({ choices: choices, remember: true });
    } else {
      writePrefs({ remember: false });
    }

    if (state.demo) {
      close();
      if (window.ApexEngine) window.ApexEngine.toast(t("focus.onlyUs"));
      return;
    }

    var launch = $("focus-launch");
    if (!chosen.length) { close(); playNow(); return; }

    state.busy = true;
    if (launch) { launch.disabled = true; launch.textContent = t("focus.closing", { n: chosen.length }); }
    var b = bridge();
    var failed = [];
    var queue = chosen.slice();
    function step() {
      var app = queue.shift();
      if (!app) {
        if (failed.length) {
          // the rows already carry the reason; keep them on screen and let him
          // decide, instead of launching past a failure he never got to read
          state.busy = false;
          state.forcePlay = true;
          var again = $("focus-launch");
          if (again) { again.disabled = false; again.textContent = t("focus.playAnyway"); }
          if (window.ApexEngine) window.ApexEngine.toast(failed.join(", ") + " " + t("focus.failed"));
          return;
        }
        close();
        playNow();
        return;
      }
      var row = document.querySelector('.focus-row[data-key="' + app.key + '"]');
      if (row) row.classList.add("is-closing");
      b.close({ pids: app.pids || [app.pid] }).then(function (res) {
        if (res && res.ok) state.closed[app.key] = true;
        if (row) row.classList.toggle("is-closed", !!(res && res.ok));
        if (!res || !res.ok) {
          failed.push(app.name);
          // a refusal has to say why on the row itself: a button that appears to
          // do nothing is the thing he reported, and silence is the worst answer
          if (row) {
            row.classList.add("is-failed");
            var sub = row.querySelector(".focus-sub");
            if (sub) sub.textContent = (res && res.reason) ? res.reason : t("focus.failed");
          }
        }
        step();
      }).catch(function (e) {
        failed.push(app.name);
        if (row) {
          row.classList.add("is-failed");
          var sub2 = row.querySelector(".focus-sub");
          if (sub2) sub2.textContent = (e && e.message) ? e.message : t("focus.failed");
        }
        step();
      });
    }
    step();
  }

  // ------------------------------------------------------------------ wiring
  function available() {
    if (state.demo) return true;
    return !!bridge();
  }

  // Capture on the document, before app.js's own PLAY handler on the button:
  // that handler stops propagation, so a listener on the button would be too late.
  document.addEventListener("click", function (event) {
    var btn = event.target && event.target.closest ? event.target.closest("#play-button") : null;
    if (!btn) return;
    if (state.bypass || state.open) return;
    // a game that is already starting or running has nothing to close first
    if (btn.classList.contains("is-running") || btn.classList.contains("is-working")) return;
    if (!available()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open();
  }, true);

  document.addEventListener("click", function (event) {
    var layer = event.target && event.target.closest ? event.target.closest("#focus-layer") : null;
    if (!layer) return;

    var toggle = event.target.closest("[data-focus-toggle]");
    if (toggle) {
      if (state.busy) return;
      var key = toggle.getAttribute("data-focus-toggle");
      var app = null;
      for (var ai = 0; ai < state.apps.length; ai++) { if (state.apps[ai].key === key) { app = state.apps[ai]; break; } }
      if (!app) return;
      if (state.closed[key]) return;               // already closed: nothing to do
      if (state.failures[key]) {                   // refused before: this press retries
        delete state.failures[key];
        state.pick[key] = true;
        state.forcePlay = false;
        renderRows();
        closeOne(app);
        return;
      }
      if (!state.pick[key]) {                      // it said KEEP: this press selects it
        state.pick[key] = true;
        state.forcePlay = false;
        renderRows();
        return;
      }
      closeOne(app);                               // it said CLOSE: close it, now
      return;
    }
    var action = event.target.closest("[data-focus-action]");
    if (!action) return;
    var what = action.getAttribute("data-focus-action");
    if (what === "cancel" || what === "skip") {
      if (what === "skip") { close(); playNow(); return; }
      close();
      return;
    }
    if (what === "launch") confirmLaunch();
  });

  document.addEventListener("change", function (event) {
    if (!event.target || event.target.id !== "focus-remember") return;
    state.remember = !!event.target.checked;
  });

  document.addEventListener("keydown", function (event) {
    if (!state.open) return;
    if (event.key === "Escape") { event.preventDefault(); close(); }
    if (event.key === "Enter") { event.preventDefault(); confirmLaunch(); }
  });

  // the language toggle repaints data-i18n; our dynamic copy follows it
  document.addEventListener("apex:language", function () {
    if (!state.open) return;
    refreshStrings();
    renderRows();
  });

  window.ApexFocus = {
    open: open,
    close: close,
    confirm: confirmLaunch,
    isOpen: function () { return state.open; },
    // used by the screenshot pass and by anyone previewing the screen
    preview: function (apps) {
      state.demo = true;
      state.apps = apps || demoApps();
    state.scanNote = "";
      var layer = $("focus-layer");
      if (layer) {
        layer.hidden = false;
        layer.setAttribute("aria-hidden", "false");
        state.open = true;
        state.gameMb = state.gameMb || gameMemoryMb();
        applyRemembered();
        renderRows();
        refreshStrings();
      }
    }
  };

  // ?focus=demo opens the screen on its own, so the layout can be checked and
  // captured without a Windows process table
  function boot() {
    if (!/[?&]focus=demo\b/.test(window.location.search)) return;
    state.demo = true;
    state.gameMb = gameMemoryMb();
    open();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
