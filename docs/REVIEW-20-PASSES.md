# The 20-pass review

He asked for twenty passes, each with different eyes rather than the same read repeated.
Passes 1-6 are done (code review of the mod, the layout/tab instrumentation, the click
harness, the i18n table, the launcher launch path, the release artifact). The rest:

7.  **The Arabic eye.** Every screen in Arabic at 1440x900. Does any box cut its Arabic -
    text touching a border, a tail through an edge, a line on a line. (Found on the title
    screen: the plate and the player card.)
8.  **The English eye.** The same screens with lang:en_us. Anything Arabic leaking into an
    English screen, any width that only held because Arabic is narrower, any clipped Latin.
9.  **The empty eye.** Every screen with nothing in it: no servers, no mods, no downloads,
    no profile, no search results. What does it say, and is the empty state a sentence.
10. **The full eye.** Every screen at its worst: twenty servers, long mod names, a 16-letter
    player name, the longest Arabic label in the table.
11. **The click eye.** Every button pressed as a person would, and the result seen on screen.
    A button that computes and does not show is a dead button.
12. **The numbers eye.** Every number on screen traced back to what measured it. No number
    that nothing measured, no number a server did not just report.
13. **The resize eye.** 1280x720, 1440x900, 1920x1080, GUI scale 1, 2 and 3: nothing
    overlapping, nothing off the edge, nothing at a size where a label no longer fits.
14. **The keyboard eye.** ESC, Enter, typing in the search box, tab order. Does ESC close a
    dialog or quit the game, and does a field keep the keystroke it was given.
15. **The state eye.** Close and reopen: settings, language, toggles, the chosen profile, the
    account. Does anything reset silently.
16. **The failure eye.** No network, a dead Modrinth, a missing jar, a full disk. What the
    screen says when the thing behind it fails.
17. **The log eye.** Read a whole session's log end to end. Every silent catch, every
    exception, every line that claims something it did not verify.
18. **The i18n log eye.** Drive every screen in Arabic and require zero misses in
    [APEX I18N]. One miss is a blank or English word on a shipped screen.
19. **The launcher eye.** The launcher's own screens with the same eyes as the mod's: box
    cuts, missing Arabic, dead buttons, numbers nobody measured.
20. **The stranger eye.** The first run as someone who has never seen it: install, open,
    find PLAY, get in a world. What confuses them, in order.

21. **The meaning eye** (added after Main read a frame at 4x): a wrong-but-present translation
    passes every check we have - it is in the table, it is not blank, the miss log is quiet.
    Read every line that is assembled from parts back for meaning, not just for presence:
    the sidebar counts, the keystroke hint, the composed headers.

Each pass is reported as it lands, with the frames and the numbers behind it.
