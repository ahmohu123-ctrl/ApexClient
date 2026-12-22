# Where I stopped - 22 Dec 2026

Stopped on instruction (urgent, everything halted). Nothing is half-written: every
change below is committed and pushed, and the last run finished before this note.

## Done and verified today
- Menu: batch three and four in, pause/update/servers screens Arabic, the miss log clean.
- PLAY button: Arabic artwork (assets/play-ar.jpg), original kept as play-original.jpg.
- Mods: one row per mod from jar metadata, toggle acts on every jar, older copy can be
  switched off, list repaints from a fresh folder read.
- Launcher: dead game record no longer blocks PLAY; crash says what happened in Arabic;
  focus dialog skips itself when it has nothing to close, bar can no longer be full at
  zero, amounts shown as labels; language follows the OS locale (lang.js + its test);
  memory line is a fact plus one button; visible sign-out that also clears the stored
  Microsoft tokens.
- Released v1.7.26 (Setup + Portable) with Arabic-first notes; /releases/latest points at it.

## Stopped in the middle of
Title-screen capture, new instrument: run the game with -Dapexmenu.verify=true and NO
world, so the client stays on its own title screen, and let the mod's own grabFrame()
(Screenshot.grab) write the PNG. The run completed with no [apex-shot] line and no file
in <game>/screenshots, so the next step is to find out why the title screen never
rendered: check the game log for which screen was current, and whether ApexTitleScreen
is installed as the title screen at all on 1.21.11.

## Next, in order (as set)
1. Title screen capture (above), reporting what the instrument returned if it fails.
2. The 20-pass review, 14 passes left.
3. Later: the account list and second slot (after the review passes).
