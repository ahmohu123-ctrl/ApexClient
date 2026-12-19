# Apex Launcher — web UI

The launcher UI as HTML/CSS/JS. `index.html` is the first screen, rebuilt from Ahmed's
official-launcher screenshot at 1344x756.

## Run

Open `index.html` in a browser. No build step, no dependencies, no network calls.

## Language

The page starts in English. The button in the title bar switches to Arabic and back; the
same page also accepts `index.html?lang=ar` so a screenshot or a link can open straight
into RTL.

## What is real and what is a picture

Everything you can click is a real element: `<button>`, `<select>`, `<nav>`, `<article>`.
Artwork that exists only as pixels in the screenshot is cropped from it and used as an
image, never redrawn: `assets/hero.jpg` (the panorama with the Minecraft wordmark baked
in), `assets/card-art.jpg`, `assets/thumb1.jpg`, `assets/thumb2.jpg`, `assets/avatar.jpg`,
`assets/play.jpg`, and the six sidebar icons.

## Wiring it to an engine later

- Nav: `data-route="home|versions|mods|skins|servers|settings"` on each `#nav-*` button.
- Version: `#version-select` (fires `apex:version`).
- Play: `#play-button` (`data-action="play"`), status text `#status-text` via `ApexUI.setStatus()`.
- Account: `#account-chip`.
- What's New: `#news-prev` / `#news-next`, thumbs with `data-slide`.
- Language: `#lang-toggle`, or `ApexUI.setLanguage('ar')`.
- Every change also fires a DOM event (`apex:route`, `apex:version`, `apex:language`).

## Assets

Type is two families, each in one CSS variable in `styles.css`:

- `--label-font`: Roboto SemiBold for the sidebar labels and the language button. Measured
  against the reference at matched cap height, Roboto is the closest of the faces tested
  ("VERSIONS" 57px wide against 57 in the screenshot).
- `--ui-font`: Inter for the card copy and the rest of the page, which measured closest for
  the body text.

Both stacks end in `"Segoe UI", system-ui`, so on a Windows machine where the launcher's own
face is a system font the page renders with the real thing. Swap either variable to change
the face in one place.

Fonts: Inter and Roboto, both SIL Open Font License. Everything else in `assets/` is cropped
from the reference screenshot.
