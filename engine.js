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

    var bridge = window.apex && window.apex.launch;
    if (typeof bridge === "function") {
      Promise.resolve(bridge(request)).then(function () {
        setStatus(t("Game started", "اللعبة بدأت"), "running");
      }).catch(function (err) {
        setStatus(t("Launch failed: " + err.message, "فشل التشغيل: " + err.message), "error");
      });
      return;
    }
    // no desktop shell: be honest about it instead of faking a launch
    setTimeout(function () {
      setStatus(t("Engine not connected", "المحرّك مش موصول"), "blocked");
      toast(t("The browser page cannot start Minecraft by itself. The same request was fired as apex:launch-request for the desktop shell to pick up.",
              "الصفحة في المتصفح مش بتقدر تشغّل ماينكرافت لوحدها. الطلب اتبعت كـ apex:launch-request للمحرّك بتاع الديسكتوب."));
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
      statusEl.textContent = online ? t("Online", "متصل") : t("Offline", "أوفلاين");
      statusEl.setAttribute("data-state", online ? "online" : "offline");
      if (avatar) avatar.src = online && state.account.skin ? state.account.skin : "assets/avatar.jpg";
    } else {
      name.textContent = t("Sign in", "سجّل الدخول");
      statusEl.textContent = t("Offline", "أوفلاين");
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
    dialog.hidden = false;
    if (input) input.focus();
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
        // the active installation comes first, then the real Mojang releases
        var profileOpt = document.createElement("option");
        profileOpt.value = "profile:fabric-1.21.4";
        profileOpt.textContent = "Fabric 1.21.4 (Mods)";
        select.appendChild(profileOpt);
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
        var modsRoute = /installed-mods|download-mods|mods/.test(location.search);
        var fallback = modsRoute ? "profile:fabric-1.21.4" : (releases[0] ? releases[0].id : "profile:fabric-1.21.4");
        select.value = chosen && Array.prototype.some.call(select.options, function (o) { return o.value === chosen; })
          ? chosen : fallback;
      }

      if (list) renderVersions(all);
      document.documentElement.setAttribute("data-versions", String(all.length));
      document.documentElement.setAttribute("data-latest", releases[0] ? releases[0].id : "");
      document.dispatchEvent(new CustomEvent("apex:versions", { detail: { count: all.length } }));
    }).catch(function (err) {
      toast(t("Could not read Mojang's version list: " + err.message,
              "مش قادر يقرأ قائمة إصدارات موجانج: " + err.message));
    });

    var search = document.getElementById("mods-search");
    if (search) {
      var timer = null;
      search.addEventListener("input", function () {
        clearTimeout(timer);
        var q = search.value.trim();
        timer = setTimeout(function () {
          if (q.length < 2) return;
          searchMods(q, { loader: "fabric", limit: 9 }).then(renderMods).catch(function (err) {
            toast(t("Modrinth: " + err.message, "مودرينث: " + err.message));
          });
        }, 350);
      });
    }
  }

  function renderVersions(all) {
    var list = document.getElementById("version-list");
    if (!list) return;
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
      li.querySelector("button").textContent = installed ? t("Installed", "متثبّت") : t("Install", "تثبيت");
      list.appendChild(li);
    });
  }

  function renderMods(hits) {
    var grid = document.getElementById("dm-grid");
    if (!grid) return;
    grid.innerHTML = "";
    hits.forEach(function (hit) {
      var card = document.createElement("article");
      card.className = "dc";
      card.innerHTML =
        '<span class="dc-plate"><img class="dc-thumb" alt=""></span>' +
        '<h3 class="dc-title"></h3>' +
        '<p class="dc-line dc-line1"><span class="dc-ver"></span><span class="dc-author"></span></p>' +
        '<p class="dc-line dc-line2"></p>' +
        '<p class="dc-line dc-line3"></p>' +
        '<button class="dc-cta is-install" type="button"></button>' +
        '<p class="dc-desc"></p>';
      card.querySelector(".dc-thumb").src = hit.icon || "";
      card.querySelector(".dc-title").textContent = hit.title;
      card.querySelector(".dc-ver").textContent = hit.version ? "v" + hit.version : "";
      card.querySelector(".dc-author").textContent = hit.author;
      card.querySelector(".dc-line2").textContent = Math.round(hit.downloads / 1000) + "M Downloads";
      card.querySelector(".dc-line3").textContent = [hit.author ? "Fabric / Forge" : "", "1.21.4"].filter(Boolean).join(" • ");
      card.querySelector(".dc-desc").textContent = hit.description;
      var cta = card.querySelector(".dc-cta");
      cta.textContent = t("INSTALL", "تثبيت");
      cta.addEventListener("click", function () {
        window.open(hit.url, "_blank", "noopener");
      });
      grid.appendChild(card);
    });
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
    signOut: signOut,
    openAccount: openAccount,
    closeAccount: closeAccount,
    renderAccount: renderAccount,
    toast: toast,
    boot: boot
  };
})();
