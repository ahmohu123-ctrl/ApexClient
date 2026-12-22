# Where I stopped - 22 Dec 2026 (second stop of the day)

Everything below is committed and pushed. Tip: see `git log -1`.

## Done since the stop at 13:39
- Title screen captured for the first time, with a working instrument. The old job could
  never succeed: the capture in the mod only fires when a marker file `apex-shot` exists in
  the game directory, and no harness ever created it. `titleshot2.js` arms the marker,
  waits for the mod's own line, and copies what came out.
- The in-game grab is the broken one, not scrot. It wrote a 1440x900 PNG that is one colour
  (pure black, 1 distinct colour) and logged it as a success. Removed from the mod
  (b2026-12-22-1623 onward). Frames come off the display now.
- Six English strings on the Arabic title screen translated; [APEX I18N] is empty on that
  screen. Pairs sent to Main for review.
- Two boxes sized in Latin metrics cut their Arabic (plate tail through the bottom border,
  status line on the card's edge). Fixed and measured. Plate moved on-screen from -4 to +6.
- Account chip: the empty green square now carries the account's initial.
- "Modded Client Menu" renamed to "APEX CLIENT MENU" per Main; Arabic stays قائمة أبيكس.
- VerifyHook no longer enters a world while a load overlay is up (it locked the same
  session.lock twice in one JVM: OverlappingFileLockException, and neither load finished).

## Broken by me and fixed
The harnesses moved the profile's `saves` folder aside for a title-screen run and moved it
back into a folder the game had just created, so the world ended up five levels deep
(`saves/saves-aside/saves-aside/.../apex-verify`) and every later run launched into no
world. Restored: `saves/apex-verify/level.dat` is in place again. From here, move it to
`saves.aside` (same directory, same filesystem) and never into a path that may already
exist.

## Next, in order
1. The Latin-metrics sweep, as a class, screen by screen: pause, servers, downloads, update,
   settings, in Arabic at 1440x900, each frame tied to a build. Only the title screen had
   the two-lines-in-a-fixed-box pattern by code (one lineHeight use across the other four
   screens), so this sweep has to be frames.
2. The remaining review passes in docs/REVIEW-20-PASSES.md (7-20).
3. Later: the account list and the second slot.
