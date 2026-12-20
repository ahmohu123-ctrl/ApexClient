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
    "focus.empty": "Nothing heavy is running. The game already has the machine.",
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
    "focus.closing": "CLOSING",
    "focus.closed": "CLOSED",
    "focus.onlyUs": "Only Apex Client does this before PLAY.",
    "focus.legendGame": "Game now",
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
    "focus.empty": "مفيش حاجة تقيلة شغالة. اللعبة واخدة الجهاز خلاص.",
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
      return '<li class="focus-row" data-key="' + app.key + '">' +
        '<span class="focus-icon" aria-hidden="true">' + app.name.charAt(0).toUpperCase() + '</span>' +
        '<span class="focus-copy"><span class="focus-name">' + esc(app.name) + '</span>' +
        '<span class="focus-sub">' + esc(app.exe) + subFor(app) + '</span></span>' +
        '<span class="focus-ram" dir="ltr">' + fmtMb(app.ramMb) + '</span>' +
        '<button class="focus-switch' + (on ? " is-close" : "") + '" type="button" data-focus-toggle="' + app.key + '" aria-pressed="' + (on ? "true" : "false") + '">' +
        '<span class="focus-switch-dot"></span><span class="focus-switch-label">' + (on ? t("focus.close") : t("focus.keep")) + '</span></button>' +
        '</li>';
    }).join("");
    var wrap = document.querySelector(".focus-list-wrap");
    if (wrap) wrap.classList.toggle("is-empty", !state.apps.length);
    var empty = $("focus-empty");
    if (empty) {
      empty.hidden = state.apps.length > 0;
      if (!state.apps.length) {
        empty.textContent = state.scanNote
          ? t("focus.emptyWhy", { why: state.scanNote })
          : t("focus.empty");
      }
    }
    var stat = $("focus-stat");
    if (stat) {
      var used = state.apps.reduce(function (sum, app) { return sum + app.ramMb; }, 0);
      stat.innerHTML = state.apps.length
        ? esc(t("focus.stat", { n: state.apps.length, size: "\u0001" })).replace("\u0001", "<bdi dir=\"ltr\">" + esc(fmtMb(used)) + "</bdi>")
        : "";
      stat.hidden = !state.apps.length;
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

  function freedMb() {
    return state.apps.reduce(function (sum, app) { return sum + (state.pick[app.key] ? app.ramMb : 0); }, 0);
  }
  function pickedCount() {
    return state.apps.filter(function (app) { return state.pick[app.key]; }).length;
  }

  function paintGain() {
    var freed = freedMb();
    var game = state.gameMb;
    var gain = $("focus-gain");
    if (gain) gain.textContent = (freed ? "+" : "") + fmtMb(freed);
    var before = $("focus-before");
    if (before) before.textContent = fmtMb(game) + " \u2192 " + fmtMb(game + freed);
    var gameBar = $("focus-bar-game");
    var freeBar = $("focus-bar-free");
    var total = Math.max(1, game + freed);
    if (gameBar) gameBar.style.width = Math.round((game / total) * 1000) / 10 + "%";
    if (freeBar) freeBar.style.width = Math.round((freed / total) * 1000) / 10 + "%";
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
      b0.scan().then(function (res) {
        var failed = !res || res.ok === false;
        state.scanNote = (res && (res.reason || res.note)) || (failed ? "no answer from the launcher" : "");
        state.scanMethod = (res && res.method) || "";
        state.apps = failed ? [] : (res.apps || []).slice(0, 24);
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
        state.scanNote = (err && err.message) || "scan failed";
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

  function confirmLaunch() {
    if (state.busy) return;
    var chosen = state.apps.filter(function (app) { return state.pick[app.key]; });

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
        if (failed.length && window.ApexEngine) {
          window.ApexEngine.toast(failed.join(", ") + " " + t("focus.failed") + " - the game still starts");
        }
        close();
        playNow();
        return;
      }
      var row = document.querySelector('.focus-row[data-key="' + app.key + '"]');
      if (row) row.classList.add("is-closing");
      b.close({ pids: app.pids || [app.pid] }).then(function (res) {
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
      var key = toggle.getAttribute("data-focus-toggle");
      state.pick[key] = !state.pick[key];
      toggle.classList.toggle("is-close", !!state.pick[key]);
      toggle.setAttribute("aria-pressed", state.pick[key] ? "true" : "false");
      var label = toggle.querySelector(".focus-switch-label");
      if (label) label.textContent = state.pick[key] ? t("focus.close") : t("focus.keep");
      paintGain();
      // Pressing CLOSE closes that app now, not only at launch: that is what the
      // word means, and a switch that only remembered a choice looked like a
      // button that did nothing. The choice stays for the launch path too.
      var rowEl = toggle.closest(".focus-row");
      var app = null;
      for (var ai = 0; ai < state.apps.length; ai++) { if (state.apps[ai].key === key) { app = state.apps[ai]; break; } }
      if (state.pick[key] && app && !state.demo && bridge()) {
        if (rowEl) rowEl.classList.add("is-closing");
        if (label) label.textContent = t("focus.closing");
        bridge().close({ pids: app.pids || [app.pid] }).then(function (res) {
          if (rowEl) rowEl.classList.remove("is-closing");
          if (res && res.ok) {
            if (rowEl) rowEl.classList.add("is-closed");
            if (label) label.textContent = t("focus.closed");
            if (state.remember) {
              var keep = Object.assign(readPrefs().choices || {}, {});
              keep[app.key] = "close";
              writePrefs({ choices: keep, remember: true });
            }
            paintGain();
          } else {
            if (rowEl) rowEl.classList.add("is-failed");
            var sub = rowEl ? rowEl.querySelector(".focus-sub") : null;
            if (sub) sub.textContent = (res && res.reason) ? res.reason : t("focus.failed");
            if (label) label.textContent = t("focus.keep");
            state.pick[key] = false;
            toggle.classList.remove("is-close");
            toggle.setAttribute("aria-pressed", "false");
            paintGain();
          }
        }).catch(function (e) {
          if (rowEl) { rowEl.classList.remove("is-closing"); rowEl.classList.add("is-failed"); }
          var sub2 = rowEl ? rowEl.querySelector(".focus-sub") : null;
          if (sub2) sub2.textContent = (e && e.message) ? e.message : t("focus.failed");
          if (label) label.textContent = t("focus.keep");
          state.pick[key] = false;
          paintGain();
        });
      }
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
