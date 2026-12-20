# Apex Client — web UI

The Apex Client launcher UI as plain HTML/CSS/JS, rebuilt screen by screen from Ahmed's
official-launcher screenshots at 1344x756. No build step, no dependencies, no bundler.

Live: https://ahmohu123-ctrl.github.io/ApexClient/

## Screens

Every screen is the same page with a route in the URL, so a link can open straight into it:

| Route | Screen |
| --- | --- |
| `/` | Home (hero, What's New carousel, PLAY) |
| `?screen=versions` | Versions |
| `?screen=mods` or `?screen=installed-mods` | Installed mods (per-mod toggle, search, filter, counter) |
| `?screen=download-mods` | Download mods (Modrinth-style browser) |
| `?screen=downloads` | Downloads & updates (progress, queue, completed) |
| `?screen=skins` | Skins |
| `?screen=servers` | Server browser |
| `?screen=settings` | Launcher settings |
| `?screen=hud` | In-game HUD overlay (FPS, key cluster, minimap) |
| `?screen=pause` | In-game pause menu (APEX CLIENT) — ESC opens this instead of the vanilla menu |
| `?screen=apex-settings` | APEX CLIENT SETTINGS (two tabs: MODS, HUD OVERLAYS) |
| `?focus=demo` | APEX FOCUS, the pre-launch screen, with sample data |

`?lang=ar` opens the same page in Arabic / RTL. The title-bar button switches language.

## APEX FOCUS (what PLAY does first)

Pressing PLAY opens APEX FOCUS before anything downloads or starts: every app that
owns a window on this PC, the RAM it is holding right now, and a CLOSE / KEEP switch
for each one. The left card adds up what the game gets back and shows its memory
before and after (`4.0 GB -> 9.4 GB`). The choice for each executable is saved in
`prefs.json` (`focusChoices`), so the next PLAY is one click; "remember my choice"
turns that off. EN and AR, following the launcher's language toggle.

- `electron/focus.js` (main process) reads the live process table and sums it per
  program: Chrome with twelve processes is one row of 1.8 GB, not twelve rows. It
  asks three ways before giving up - `Get-Process`, `Get-CimInstance Win32_Process`,
  then `tasklist` - so a blocked or slow PowerShell still yields a real list, and
  closing is what the X button does (`taskkill`, then `/F` only if it refuses). The
  Windows shell, security processes, Java/Minecraft and the launcher itself are never
  listed and never closed. A scan that cannot read anything says why: the screen shows
  the reason instead of an empty list, and the launcher log gets a `FOCUS` line with
  the method, the process count and the note.
- `focus-ui.js` is the screen. It is the only file that talks to the bridge.
- `?focus=demo` opens the screen in a plain browser with sample data, which is how
  its screenshots are taken. The real list only exists inside the desktop app.

## What is real and what is a picture

Everything clickable is a real element: `<button>`, `<select>`, `<nav>`, `<article>`,
`<input>`. Artwork that only exists as pixels in the reference screenshots is cropped out
of them and used as an image, never redrawn: `assets/hero.jpg`, `assets/play.jpg`,
`assets/minimap.png`, `assets/hud-world.jpg`, `assets/sb-world.jpg`, the mod icons
(`assets/m*.jpg`, `assets/d*.jpg`), and the sidebar icons.

The controls work, they are not pictures of controls:

- Mods: the toggle flips a real state, the search filters rows, All/Enabled/Disabled
  filters and the counter follows.
- HUD OVERLAYS: the three elements can be dragged inside a bounded 16:9 preview box and
  the position persists (`localStorage` key `apex.hud.cfg`); sliders resize and fade them.
- Settings → HUD overlay turns the overlay on and off (`localStorage` key `apex.hud`).
- ESC in game goes settings → pause menu, and pause menu → HUD overlay.

## Wiring it to an engine

`engine.js` holds the parts that talk to the outside world (Mojang version manifest,
Modrinth search, the offline account in `localStorage`). `app.js` is UI only and never
fetches anything itself.

- Nav: `data-route` on each sidebar button; `ApexUI.setRoute(route)` changes screens.
- Version: `#version-select` (fires `apex:version`).
- Play: `#play-button` (`data-action="play"`), status text via `ApexUI.setStatus()`.
- Account: `#account-chip`; offline sign-in stores in `localStorage` key `apex.launcher.v1`.
- Every change also fires a DOM event (`apex:route`, `apex:version`, `apex:language`).

## Assets

Type is two families, each in one CSS variable in `styles.css`:

- `--label-font`: Roboto SemiBold for the sidebar labels and the language button.
- `--ui-font`: Inter for everything else.

Fonts live in `assets/fonts/` and are loaded from disk, not from a CDN.

## Run locally

Open `index.html` over HTTP (the engine fetches the version manifest, and `file://`
blocks it):

```
python3 -m http.server 8000
```

Then open http://localhost:8000/.


## Microsoft sign-in (what you have to set up once)

The launcher signs in with the OAuth 2.0 **device code** flow, the same shape Prism uses, so there is no
redirect URL and no client secret in the app. You need one Azure app registration:

1. Go to https://portal.azure.com -> Microsoft Entra ID -> App registrations -> **New registration**.
2. Name it `Apex Client`. Supported account types: **Personal Microsoft accounts only** (or "any org + personal").
   Leave the redirect URI empty - the device flow does not use one.
3. After it is created, copy the **Application (client) ID**.
4. In Authentication -> **Allow public client flows** = **Yes** (this is what enables the device code flow).
5. Paste the id into `electron/config.json`:

   ```json
   { "microsoftClientId": "12345678-1234-1234-1234-123456789012" }
   ```

   (or set `APEX_MS_CLIENT_ID` in the environment for a build machine)

That is the whole setup. Scopes requested are `XboxLive.signin offline_access`; nothing else.
With the placeholder still in place the app says "Microsoft sign-in is not configured yet" instead of failing
silently, and the offline account keeps working exactly as before.
