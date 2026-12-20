# ApeX Optimize — client performance mod for Minecraft Java

Our own performance mod, in the same family as APEX Menu. Fabric builds for
Minecraft 26.4.1, 26.3 and 26.1.2. No Sodium, no OpenGL 4.5 requirement: it is
built for cards that cannot run Sodium (OpenGL 3.3 class).

## What it does

1. **Hardware read** (`Hw`) — on the first frame, with a live GL context, it reads
   renderer, vendor, GL version, CPU cores and heap, and sorts the machine into
   `WEAK` / `MEDIUM` / `STRONG`.
2. **Settings profile** (`Profile`) — applies a set of vanilla options for that
   tier through the game's own `Options` accessors, reached by reflection so one
   file serves every version, and **reads every value back** to confirm it took.
   Weak tier: graphics FAST, render distance 6, simulation distance 5, entity
   distance 0.5, particles MINIMAL, clouds OFF, AO off, mipmaps 0, entity shadows
   off, improved fog/transparency off, vignette off, chunk fade-in 0,
   chunk-update priority NONE, weather radius 5, cloud range 0, FPS cap 60.
3. **Particle budget** (`Budget` + `ParticleEngineMixin`) — above a configurable
   count (default 1200) new particles are refused at `ParticleEngine.add`, so
   they cost neither tick nor draw. It refuses to enforce anything until a real
   recount has run, so a missing hook can never block every particle.
4. **Entity render-distance cull** (`Cull` + `EntityRenderDispatcherMixin`) —
   entities past 64 blocks (configurable) are skipped. Vanilla culls by frustum
   only, never by distance. The local player is never culled.
5. **Config** — `config/apexoptimize.properties`, written once. The profile is
   applied a single time and never overrides the user's later choices.

## Trees

```
fabric-26.4.1/   full source (the reference tree)
fabric-26.3/     same source; fabric.mod.json targets ~26.3
fabric-26.1.2/   same source except one mixin signature (see below)
tools/           fetch-runtime.py, build.sh
```

Shared code is identical across the three trees except:
- `src/main/resources/fabric.mod.json` (`minecraft` range),
- `fabric-26.1.2/src/main/java/com/apex/optimize/mixin/EntityRenderDispatcherMixin.java`.

## The 26.1.2 descriptor difference

`EntityRenderDispatcher.shouldRender` takes a partial tick in 26.4.1 and 26.3:

```
(Entity, Frustum, double, double, double, float) -> boolean
   descriptor (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/client/renderer/culling/Frustum;DDDF)Z
```

and **no** partial tick in 26.1.2:

```
(Entity, Frustum, double, double, double) -> boolean
   descriptor (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/client/renderer/culling/Frustum;DDD)Z
```

Because the mixin target is a string, both trees compile either way; the wrong
descriptor would simply never inject (`require = 0`) and the cull would silently
do nothing. The 26.1.2 tree therefore carries the 3-double descriptor. Check it
per version with:

```
javap -p -s -cp <client.jar> net.minecraft.client.renderer.entity.EntityRenderDispatcher | grep -A1 shouldRender
```

Other targets used, present in all three versions:
`Minecraft.runTick(Z)V`, `ParticleEngine.add(Lnet/minecraft/client/particle/Particle;)V`,
`ParticleEngine.tick()V`, `ParticleEngine.particles` (accessor).

## Building

26.x ships unobfuscated, so no Loom and no remap step: compile with javac against
the client jar plus the version's runtime libraries.

```bash
# 1. fetch a client jar and its libraries (linux-allowed artifacts)
python3 tools/fetch-runtime.py 26.4.1 /tmp/rt2641

# 2. compile + jar one tree
bash tools/build.sh fabric-26.4.1 /tmp/rt2641
# -> fabric-26.4.1/build/libs/apexoptimize-26.4.1-1.0.0.jar
```

Requires a JDK 21 or newer to compile (`--release 21`). The 26.x **runtime**
needs Java 25. `build.gradle` is kept for CI parity with the APEX Menu trees but
was not used here; the javac path is the one that built the shipped jars.

## Testing

Launch a real client with the mod in `mods/` and:

- `-Dapexopt.forceProfile=true` re-applies the settings profile on a machine that
  already applied it once.
- `-Dapexopt.verify=true` runs the in-client benchmark: 5s warm-up, then 15s with
  the particle budget and entity cull off, then 15s with them on, same world and
  spot, and writes `apexopt-bench.txt` next to the game directory. Log lines are
  prefixed `[APEXOPT]`.
- Each hook prints `[APEXOPT] hook=<name> applied` the first time it fires, so a
  log grep shows whether a hook is live in that version.

### Known harness limit

On a 2-core box with a software renderer the integrated server cannot hold a
loaded world (`Can't keep up ... ticks behind`), its entity list empties a couple
of seconds into the run, and any before/after frame-time comparison becomes
noise. That is why there is no FPS number in the report.

## Status

- Built and attached: 26.4.1, 26.3, 26.1.2 (Fabric).
- Not built: 1.21.11 Fabric, 1.21.1 Fabric, 1.21.1 NeoForge, 1.20.1 Fabric,
  1.20.1 Forge. Those are obfuscated (1.20.1 Forge also runs SRG names), so each
  needs a remap/reobf step plus its own option and mixin adaptation.
- Unproven: any frame-time or FPS gain.
