/* Apex Launcher engine layer.
   Real data, real state, no pictures of data:
   - the version list comes from Mojang's own version manifest
   - mod search comes from the Modrinth API
   - the account, the profiles and the settings live in localStorage
   - Play hands a launch request to a desktop bridge when one is present, and says
     plainly when there is not one, instead of pretending the game started. */

(function () {
  "use strict";

  var STORE_KEY = "apex.launcher.v1";
  var MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
  var MODRINTH_SEARCH = "https://api.modrinth.com/v2/search";
  var MANIFEST_TTL = 60 * 60 * 1000;

  var DEFAULTS = {
    settings: { language: "en", memory: "4 GB", autoUpdate: "auto", javaPath: "" },
    account: { type: "offline", name: "Player" },
    profiles: [],
    installed: [],
    manifest: null
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return clone(DEFAULTS);
      var parsed = JSON.parse(raw);
      return Object.assign(clone(DEFAULTS), parsed, {
        settings: Object.assign(clone(DEFAULTS.settings), parsed.settings || {})
      });
    } catch (e) {
      return clone(DEFAULTS);
    }
  }

  var state = load();

  function save() {
    // The Mojang manifest is big (900+ versions) and is refetched on boot, so it
    // is cached in memory only and never written to localStorage.
    var persist = Object.assign({}, state, { manifest: null });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(persist)); } catch (e) { /* private mode */ }
  }

  // ------------------------------------------------------------------ mojang

  function cachedManifest() {
    if (state.manifest && Date.now() - state.manifest.at < MANIFEST_TTL) {
      return Promise.resolve(state.manifest.data);
    }
    return fetch(MANIFEST_URL, { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("manifest HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        state.manifest = { at: Date.now(), data: data };
        return data;
      });
  }

  // Which versions are really on disk. The desktop app answers from the
  // filesystem; in a plain browser nothing is installed.
  function installedIds() {
    if (window.apexDesktop && window.apexDesktop.installedVersions) {
      return window.apexDesktop.installedVersions()
        .then(function (res) { return (res && res.versions) || []; })
        .catch(function () { return []; });
    }
    return Promise.resolve([]);
  }

  function versions() {
    return Promise.all([cachedManifest(), installedIds()]).then(function (both) {
      var data = both[0];
      state.installed = both[1] || [];
      return (data.versions || []).map(function (v) {
        return {
          id: v.id,
          type: v.type,
          date: (v.releaseTime || "").slice(0, 10),
          url: v.url,
          installed: state.installed.indexOf(v.id) !== -1
        };
      });
    });
  }

  function latestRelease() {
    return cachedManifest().then(function (data) { return data.latest && data.latest.release; });
  }

  // --------------------------------------------------------------- modrinth

  function searchMods(query, opts) {
    opts = opts || {};
    var params = new URLSearchParams();
    params.set("query", query || "");
    params.set("limit", String(opts.limit || 12));
    var INDEX = { downloads: "downloads", follows: "follows", newest: "newest", updated: "updated", relevance: "relevance" };
    params.set("index", INDEX[opts.sort] || "relevance");
    var facets = [["project_type:mod"]];
    if (opts.category && opts.category !== "all") facets.push(["categories:" + opts.category]);
    if (opts.loader) facets.push(["categories:" + opts.loader]);
    if (opts.gameVersion) facets.push(["versions:" + opts.gameVersion]);
    params.set("facets", JSON.stringify(facets));
    return fetch(MODRINTH_SEARCH + "?" + params.toString(), { headers: { "Accept": "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error("Modrinth HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        return (data.hits || []).map(function (h) {
          return {
            id: h.project_id,
            slug: h.slug,
            title: h.title,
            author: h.author,
            description: h.description,
            downloads: h.downloads,
            icon: h.icon_url,
            url: "https://modrinth.com/mod/" + (h.slug || h.project_id)
          };
        });
      });
  }

  // ------------------------------------------------------------------ play

  function currentProfile() {
    var name = (document.getElementById("version-select") || {}).value || "";
    for (var i = 0; i < state.profiles.length; i++) {
      if (state.profiles[i].version === name) return state.profiles[i];
    }
    return { name: "Default", version: name, loader: "fabric", memory: state.settings.memory };
  }

  function setStatus(text, mode) {
    if (window.ApexUI && window.ApexUI.setStatus) window.ApexUI.setStatus(text, mode);
  }

  function t(en, ar) {
    // the document is the single source of truth for the language the screen is
    // showing; the settings object can lag behind a switch
    var arOn = document.documentElement.lang === "ar" || document.documentElement.dir === "rtl";
    return arOn ? ar : en;
  }

  function play() {
    var profile = currentProfile();
    if (!state.account) {
      setStatus(t("Sign in to play", "سجّل الدخول الأول"), "blocked");
      openAccount();
      return;
    }
    if (!profile.version) {
      setStatus(t("Choose a version first", "اختار إصدار الأول"), "blocked");
      return;
    }
    var request = {
      account: state.account,
      profile: profile,
      version: profile.version,
      loader: profile.loader,
      memory: state.settings.memory
    };
    setStatus(t("Preparing " + profile.version + "…", "بيجهّز " + profile.version + "…"), "launching");
    document.dispatchEvent(new CustomEvent("apex:launch-request", { detail: request }));

    // There is one launch path, in app.js, and it goes through apexDesktop.launch.
    // This second one called window.apex, which the preload never exposes, so it
    // was dead code standing next to a live path: one line away from launching a
    // game twice. Only the honest fallback is kept.
    setTimeout(function () {
      setStatus(t("Engine not connected", "المحرّك غير موصول"), "blocked");
      toast(t("The browser page cannot start Minecraft by itself. The same request was fired as apex:launch-request for the desktop shell to pick up.",
              "صفحة المتصفح لا تستطيع تشغيل Minecraft وحدها. أُرسل الطلب نفسه باسم apex:launch-request ليلتقطه تطبيق سطح المكتب."));
    }, 350);
  }

  // --------------------------------------------------------------- accounts

  function uuid() {
    var b = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  function signInOffline(name) {
    name = (name || "").trim();
    if (name.length < 3 || name.length > 16) {
      return { ok: false, error: t("A name is 3 to 16 characters.", "الاسم من ٣ لـ ١٦ حرف.") };
    }
    state.account = { type: "offline", name: name, uuid: uuid() };
    save();
    renderAccount();
    return { ok: true, account: state.account };
  }

  function signInMicrosoft() {
    var bridge = window.apexDesktop && window.apexDesktop.auth;
    if (bridge && bridge.begin) return bridge.begin();
    return Promise.reject(new Error(t(
      "Microsoft sign-in needs the desktop shell: it holds the client id and the token exchange. The page cannot do it alone.",
      "تسجيل الدخول بمايكروسوفت محتاج المحرّك بتاع الديسكتوب: هو اللي شايل الـ client id وتبديل التوكن. الصفحة لوحدها مش بتقدر.")));
  }

  function signOut() {
    state.account = null;
    save();
    renderAccount();
  }

  function renderAccount() {
    var name = document.getElementById("account-name");
    var statusEl = document.getElementById("account-state");
    var avatar = document.querySelector(".account-avatar");
    if (!name || !statusEl) return;
    if (state.account) {
      var online = state.account.type === "msa";
      name.textContent = state.account.name;
      statusEl.textContent = online ? t("Online", "متصل") : t("Offline", "غير متصل");
      statusEl.setAttribute("data-state", online ? "online" : "offline");
      if (avatar) avatar.src = online && state.account.skin ? state.account.skin : "assets/avatar.jpg";
    } else {
      name.textContent = t("Sign in", "سجّل الدخول");
      statusEl.textContent = t("Offline", "غير متصل");
      statusEl.setAttribute("data-state", "offline");
    }
  }

  // the desktop shell owns the Microsoft tokens; the page only shows the result
  function setAccount(account) {
    state.account = account || null;
    save();
    renderAccount();
  }

  function openAccount() {
    var dialog = document.getElementById("account-dialog");
    if (!dialog) return;
    var input = document.getElementById("offline-name");
    if (input) input.value = state.account && state.account.type === "offline" ? state.account.name : "";
    // a player who is signed in must be able to leave: the button appears only then,
    // so the dialog never offers to sign out of nothing
    var out = document.getElementById("account-signout");
    if (out) out.hidden = !state.account;
    dialog.hidden = false;
    // focus the field and take the whole name with it: the dialog opens with the
    // current name already in it, and typing into a prefilled box without selecting
    // it turned "Player" plus "Ahmed" into "PlayerAhmed"
    if (input) { input.focus(); try { input.select(); } catch (e) {} }
  }

  function closeAccount() {
    var dialog = document.getElementById("account-dialog");
    if (dialog) dialog.hidden = true;
  }

  // ------------------------------------------------------------------ toast

  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.hidden = true; }, 6000);
  }

  // ------------------------------------------------------------------ boot

  function boot() {
    renderAccount();
    var select = document.getElementById("version-select");
    var list = document.getElementById("version-list");

    versions().then(function (all) {
      var releases = all.filter(function (v) { return v.type === "release"; });
      var snapshots = all.filter(function (v) { return v.type === "snapshot"; });
      var chosen = select ? select.value : null;

      // the app paints the real profile list into this picker; when it has, the
      // engine must not overwrite it with the placeholder profile and raw
      // releases, which is what made the bar disagree with the profile header
      var realProfiles = (window.ApexProfile && window.ApexProfile.list) ? window.ApexProfile.list() : [];
      if (select && realProfiles.length) {
        var activeP = window.ApexProfile.active ? window.ApexProfile.active() : null;
        if (activeP) select.value = "profile:" + activeP.id;
      } else if (select) {
        select.innerHTML = "";
        // Only real options: the app paints the user's own profiles into this
        // picker. A made-up "Fabric 1.21.4 (Mods)" entry used to sit at the top
        // and send "profile:fabric-1.21.4" to Modrinth as a game version.
        releases.slice(0, 6).forEach(function (v) {
          var opt = document.createElement("option");
          opt.value = v.id;
          opt.textContent = t("Release ", "إصدار ") + v.id;
          select.appendChild(opt);
        });
        snapshots.slice(0, 2).forEach(function (v) {
          var opt = document.createElement("option");
          opt.value = v.id;
          opt.textContent = t("Snapshot ", "سنابشوت ") + v.id;
          select.appendChild(opt);
        });
        var fallback = releases[0] ? releases[0].id : (select.options[0] ? select.options[0].value : "");
        select.value = chosen && Array.prototype.some.call(select.options, function (o) { return o.value === chosen; })
          ? chosen : fallback;
      }

      if (list) renderVersions(all);
      document.documentElement.setAttribute("data-versions", String(all.length));
      document.documentElement.setAttribute("data-latest", releases[0] ? releases[0].id : "");
      document.dispatchEvent(new CustomEvent("apex:versions", { detail: { count: all.length } }));
    }).catch(function (err) {
      var why = window.ApexErrorText ? window.ApexErrorText(err, "the launcher did not say why") : ((err && err.message) || "unknown reason");
      toast(t("Could not read Mojang's version list: " + why,
              "مش قادر يقرأ قائمة إصدارات موجانج: " + why));
    });

    // The Download Mods grid is painted by the app's Modrinth bridge (app.js),
    // which installs real jars and reads the profile's loader and game version.
    // A second renderer here used to race it with fake "Fabric / Forge" chips.
  }

  var lastVersionList = null;
  function renderVersions(all) {
    var list = document.getElementById("version-list");
    if (!list) return;
    lastVersionList = all;
    list.innerHTML = "";
    all.forEach(function (v) {
      var li = document.createElement("li");
      li.className = "row";
      li.setAttribute("data-version", v.id);
      var installed = state.installed.indexOf(v.id) !== -1;
      li.innerHTML =
        '<span class="row-main"><span class="row-name"></span>' +
        '<span class="badge ' + (v.type === "release" ? "badge-release" : "badge-snapshot") + '"></span></span>' +
        '<span class="row-meta"></span>' +
        '<span class="row-action"><button class="btn btn-quiet" type="button" data-action="install-version"></button></span>';
      li.querySelector(".row-name").textContent = v.id;
      li.querySelector(".badge").textContent = v.type === "release" ? t("Release", "إصدار") : t("Snapshot", "تجريبي");
      li.querySelector(".row-meta").textContent = v.date;
      li.querySelector("button").textContent = installed ? t("Installed", "مثبّت") : t("Install", "تثبيت");
      list.appendChild(li);
    });
  }
  // Rows carry translated badges and buttons written at render time, so a live
  // language switch has to paint them again.
  document.addEventListener("apex:language", function () {
    if (lastVersionList) renderVersions(lastVersionList);
    // the account line is state, not a fixed label: an offline account must say
    // غير متصل in Arabic and Offline in English, whatever the language pass does
    renderAccount();
  });

  function fmtDownloads(n) {
    n = Number(n) || 0;
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B Downloads";
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M Downloads";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K Downloads";
    return n + " Downloads";
  }


  window.ApexEngine = {
    state: state,
    save: save,
    versions: versions,
    latestRelease: latestRelease,
    searchMods: searchMods,
    play: play,
    signInOffline: signInOffline,
    signInMicrosoft: signInMicrosoft,
    setAccount: setAccount,
    account: function () { return state.account; },
    signOut: signOut,
    openAccount: openAccount,
    closeAccount: closeAccount,
    renderAccount: renderAccount,
    toast: toast,
    boot: boot
  };
})();
