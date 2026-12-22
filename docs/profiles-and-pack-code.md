# Profiles, the optimizer, and what a pack code has to carry

Measured from his mockup (`37514-5eda546d-fecd854b.jpg`), which is the only spec.
Every field below is either visible on that screen or is the minimum needed to make
one of its buttons do what it says. The pack code carries the same list, because a
code that loses a field silently hands a friend a different setup than the one
that was shared.

## Screen layout, as drawn
- Left rail: VERSIONS, SERVERS, **PROFILES & OPTIMIZER** (active), SETTINGS
- Left column, heading "Game Profiles & Shareable Codes", overline
  "GAMEPLAY PROFILES & SHARING (PACK CODES)"
  - **Active Profile**: a list of profiles. Each row: thumbnail, name, an
    "(Active)" marker on the selected one, and a one-line summary under it
    ("144 FPS optimized, minimal HUD, 16 mods")
  - **Share Modpack / Profile Code**: the code in a monospace field, a copy
    button, a share button, one line of explanation, and an "Import Pack Code"
    field
- Right column, heading "Memory & Java Optimizer", overline
  "SMART RAM ALLOCATION & PERFORMANCE TUNER"
  - **Interactive RAM slider**: the chosen value in a bubble, total system RAM on
    the right, a track with three labelled zones - Recommended 4-6 GB,
    Caution >8 GB, Insufficient <2 GB
  - an allocation verdict line ("Optimal Allocation - 6.0 GB allocated.")
  - **Toggle Options**, four switches in a two-by-two grid
- Footer: the profile dropdown with the version and loader
  ("PvP & Speed Run (1.21.4 Fabric)") and **SAVE & LAUNCH GAME**

## A profile
| field | type | where it comes from |
| --- | --- | --- |
| `id` | string | generated |
| `name` | string | typed by the player |
| `summary` | string | the one line under the name |
| `art` | string | one of the built-in card images |
| `versionId` | string | the Minecraft version this profile launches |
| `loader` | `vanilla` \| `fabric` \| `forge` \| `neoforge` | the profile's loader |
| `memoryMb` | number | the RAM slider |
| `mods` | list of `{projectId, versionId, source}` | what is installed into this profile |
| `createdAt` / `updatedAt` | epoch ms | for ordering and for "last played" |

## The optimizer's four toggles, and what each one actually does
These are the fields the pack code must carry. Each one maps to a real JVM flag or
a real game setting; none of them is a decoration.

| field | UI label | what it sets |
| --- | --- | --- |
| `g1gc` | JVM Garbage Collection Optimization (G1GC) | adds the G1 flags to the java command line |
| `precompile` | Pre-compile Shaders & Chunks | turns on the game's own pre-render/compile paths at launch |
| `autoFreeRam` | Auto-Free Background RAM on game launch | asks the OS to trim other processes before spawning java |
| `multiThreadedChunks` | Multi-Threaded Chunk Loading | enables the loader's parallel chunk path when the version has it |

A toggle that cannot be applied on a given version is shown as unavailable with
the reason, not silently ignored - the same rule as everything else in the app.

## The pack code
- Format: `APEX-` then the payload in four-character groups, Base32, upper case.
  The mockup drew four groups of four; that shape cannot hold a mod list, and a
  code that cannot be decoded on the machine that receives it is a decoration.
  A profile with no mods comes out around 80 characters, one with a dozen mods
  around 250. It is pasted, not typed, and it is case-insensitive because Base32
  is.
- Contents: schema, version, loader, memory, the four toggles, and the mod list
  as `slug@version`. Nothing about the player's account, their world, their files
  or their machine - none of it is read when the code is made.
- Import: decodes the code, creates a profile with its version, loader, memory,
  toggles and mod list, makes it the active one, and says how many mods it holds.
  Nothing is installed by an import; the profile is selectable and its toggles are
  set, and installing is a separate press.
- Unknown or newer `schema` is refused with the reason, not half-applied.

## No unmeasured number goes on this screen
The mockup carried "Estimated FPS Boost: +28%" and a profile summary reading
"144 FPS optimized". Neither ships. There is no benchmark strip, and a profile
summary says what the profile sets - render distance, particles, HUD, shaders -
so he can judge the speed himself. The "total system RAM" figure is the machine's
own value from the main process, and is omitted when that value is unavailable.
The only numbers on this screen are ones something measured.

## What is not in a pack code
Account, UUID, token, skin, worlds, screenshots, launcher settings outside the
four toggles, and any absolute path. A code is shareable by design, so nothing in
it may be private.
