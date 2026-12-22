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

## Version, one number (Main's call, taken)
The in-game version is no longer a literal. Gradle takes -PapexVersion=1.7.26, writes
apexmenu-version.txt into the jar, and ApexMenu.VERSION reads it at runtime; missing
resource prints "unknown". Jar is apexmenu-1.21.11-1.7.26.jar, sha1 3fa01868..., the old
1.7.4 jar is deleted from assets and from the handoff profile. index.json updated.
Verified: the resource says 1.7.26 and the class no longer holds "1.7.4". NOT verified:
a frame showing v1.7.26 on the plate - do that first next run.

## Open findings from the settings screen (frame sweep, pass 7)
1. Labels are truncated before they are translated: "BACK TO M..." and "Reset to De..."
   are English fragments on an Arabic screen. Cut after the lookup, then draw raw.
   (buttonInset in ApexScreen: `Draw.truncate(this.font, var2, varTextW)` then Draw.text.)
2. The pause header builds an Arabic line from translated parts and then sends it through
   the lookup again (ApexPauseScreen ~line 262, Draw.textCentered on the composed string).
   It draws right; the cost is a false miss in the log. Draw it raw.
3. "FPS: 3" is English on an Arabic screen - add the "FPS: " prefix to the table.
None of the three is changed yet: each needs a frame to prove it.

## Frame sweep so far (pass 7 + 18 + 9)
- Title screen: clean after the fixes. Zero misses.
- Pause screen: clean. Zero misses. Seven rows, all Arabic.
- Settings screen: clean. Zero misses. Labels no longer cut before translation, FPS counted
  as a counted noun, mod rows fit their version line, header and mod list both v1.7.26.
- Servers screen (empty state): clean. Zero misses. The empty state is a sentence
  ("مفيش سيرفرات محفوظة لسه، ضيف واحد من اللعب الجماعي وهيبان هنا."), not a blank.
- Downloads screen: the capture landed MID-LOAD (the "بيجهّز المود" bar), so the screen's
  own content was not seen. Two suspects in ApexDownloadScreen to check on a settled frame:
  * line ~294: the label is centred with this.font.width(label) - the Latin, unshaped width
    of an Arabic string - so the centring is wrong even though the label is translated.
  * line ~296: the note "You will be back in your world in a moment" is truncated BEFORE it
    is translated, the same class the footer buttons had.
- Update screen: clean. Zero misses. All Arabic: the version rows, the changelog bullets,
  the four buttons and the restart checkbox. One defect found and fixed in the same pass:
  the download bar was drawn FULL GREEN next to "No download needed" - a full bar at zero,
  the memory-bar class again (UpdateScreen: var26 = var10 ? 0 : 1, inverted). Now no bar
  when there is nothing to download; re-measured on the new frame, no green bar rows.
- The vanilla move/jump hint override (assets/minecraft/lang/ar_sa.json) is verified in the
  jar only; the toast shows once per profile and Main agreed not to spend a profile on it.

## Next, in order
1. The Latin-metrics sweep, as a class, screen by screen: pause, servers, downloads, update,
   settings, in Arabic at 1440x900, each frame tied to a build. Only the title screen had
   the two-lines-in-a-fixed-box pattern by code (one lineHeight use across the other four
   screens), so this sweep has to be frames.
2. The remaining review passes in docs/REVIEW-20-PASSES.md (7-20).
3. Later: the account list and the second slot.

## Apex Menu (in-game) - started
The pause screen is the Apex Menu and it now carries the launcher's own look:
- Theme is the launcher palette (accent #8B5CF6 over #6D43D6, text #ECEAFB, panel #16122D).
- Accent default is Violet = that exact accent, so a fresh profile opens violet.
- Wordmark is one string, "AClient", drawn with the triangle mark; the old
  APEX + CLIENT split is gone. Footer line reads "AClient v<ver> | <status>".
- Entries: RESUME / MODS | HUD OVERLAYS / APEX OPTIMIZER | LANGUAGE /
  APEX MENU SETTINGS (primary) / ADVANCEMENTS | STATISTICS / OPTIONS... |
  OPEN TO LAN / DISCONNECT. Nothing was removed to make room.
- LANGUAGE opens the game's own LanguageSelectScreen; OPTIMIZER opens
  ApexScreen tab 2 (PERFORMANCE); MODS and HUD OVERLAYS open tabs 0 and 1.
- Arabic: RESUME رجوع للعبة, APEX OPTIMIZER محسّن أبيكس, LANGUAGE اللغة,
  APEX MENU SETTINGS إعدادات قائمة أبيكس, colour names translated.
Jar: assets/mods/apexmenu-1.21.11-1.7.26.jar, sha1 e829e924... , build stamp 1.7.26.
Not yet done: the MODS and HUD OVERLAYS tabs themselves have not been restyled
past the shared Theme, and no in-game frame has been taken in English.
