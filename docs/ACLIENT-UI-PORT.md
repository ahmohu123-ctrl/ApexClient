# Hosting the AClient screen set in the PC launcher

Written 22 Dec 2026, when Main sent the four AClient reference screens and said another agent
is building them in HTML/CSS/JS for Android and the same set should serve both.

## What the PC launcher's UI is today

- Electron 45, **no framework**. One page, plain DOM.
  - `index.html` 821 lines: sections switched by `data-route`, every string carries a
    `data-i18n` key, RTL handled with `dir` attributes.
  - `styles.css` ~95k characters, one file.
  - `app.js` 5,142 lines plus `engine.js`, `lang.js`, `focus-ui.js`, `update-ui.js`.
- The renderer has no Node access. Everything goes through `window.apexDesktop`
  (`electron/preload.js`, contextBridge), 29 namespaces: app, versions, info, versionsList,
  installedVersions, java, prefs, conflicts, serverPing, backup, launch, crashAnalyze,
  crashFix, runningGame, forgetGame, stop, install, onProgress, onLog, onNotice, uninstall,
  appVersion, restart, update, background, focus, log, auth, mods.
- Behind that, ~55 IPC channels in `electron/main.js`, including `apex:launch`,
  `apex:versions`, `apex:installed-versions`, `apex:install`, `apex:stop`,
  `apex:forget-game`, `apex:server-ping`, `mods:list`, `mods:toggle`, `mods:toggle-mod`,
  `mods:disable-older`, `mods:search`, `mods:install`, `mods:import`, `mods:projects`,
  `mods:check-updates`, `auth:*`, `update:check`, `update:download`, `update:run`,
  `profile:*`, `backup:*`, `java:*`, `prefs:get/set`, `bg:*`, `focus:*`, `log:*`, `app:*`,
  `perf:*`, `conflicts:check`, `crash:analyze`, `crash:fix`.

## Can it host the new screen set directly?

Yes. The launcher is already a self-contained HTML/CSS/JS screen set in an Electron window;
the new one replaces `index.html` + `styles.css` + the view half of `app.js`. Nothing about
the engine, the IPC or the launch path has to change.

## What has to be adapted

1. **Bridge wiring.** Every control in the design needs to call an existing IPC. The design
   shows roughly forty: PLAY, instance dropdown, +New, memory bar, Enable All, per-mod
   toggle and gear, Install on each card, search/sort/filters, Uninstall, Settings/Edit,
   Check for Updates, Open Mods Folder, Manage Installed Mods, Back to Launcher, the account
   chip and the four header buttons. Most map straight onto channels that already exist.
2. **Screens the design does not show.** Its sidebar is Home, Versions, Mods, Custom
   Controls, Downloads. Today the launcher also has Settings (RAM, language, auto-update,
   Java path), Skins, Focus mode and Accounts. Those need a home - most naturally behind the
   gear and the account chip - and that is the designer's or Main's call, not mine.
3. **Arabic and RTL.** The design is LTR English. The launcher is Arabic-first with an
   English switch. The new set must keep a `data-i18n` hook on every string and mirror for
   RTL, or Arabic ships broken. This is the largest adaptation and it is not optional.
4. **Assets.** The design uses a Minecraft scene background, mod logos, instance icons and
   an "AC" mark. Mod icons already come from Modrinth at runtime through the main process;
   the background and the mark have to be supplied as files. Nothing is redrawn here.
5. **No remote loads.** The renderer runs from a local file origin; remote images go through
   the main process today. Any web font in the set has to be bundled.
6. **The name.** The design says AClient. The product is Apex Client (APEX) on the installer,
   the site, the release and the in-game menu. That is Main's call before anything ships.

## What this does not cover

The in-game menu is Java (Fabric screens drawn with GuiGraphics) - it cannot host HTML.
"One UI serves both" is true for the Android app and this launcher window. If the in-game
menu should share the AClient visual language, that is a separate port of colours, radii and
layout into the Java screens, not the same files.
