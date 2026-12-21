package com.apex.optimize;

import java.io.File;
import java.io.FileWriter;
import java.util.Arrays;
import net.minecraft.client.Minecraft;

/**
 * Measurement, not decoration.
 *
 * Started with -Dapexopt.verify=true, this samples real frame times inside the
 * running client: a warm-up, then a baseline window with the mod's runtime work
 * switched off, then the same window with it switched on, in the same world at
 * the same spot. Settings are identical across both windows, so the difference
 * is the code and nothing else.
 */
public final class Bench {
   private static boolean on;
   private static final long[] buf = new long[8192];
   private static int n;
   private static long lastNs;
   private static int phase; // 0 idle, 1 warmup, 2 baseline, 3 optimized, 4 done
   private static long phaseAt;
   private static long[] base = new long[0];
   private static long[] opt = new long[0];
   private static int entities;
   private static int entitiesNear;
   private static long lastSec = -1;
   private static int particles;
   private static long droppedAtStart;
   private static long culledAtStart;
   private static final int WARMUP_S = 5, WINDOW_S = 15;

   public static void startIfRequested() {
      if (Boolean.getBoolean("apexopt.verify")) {
         on = true;
         Log.line("bench=enabled (warmup " + WARMUP_S + "s, then " + WINDOW_S + "s baseline, "
               + WINDOW_S + "s optimized)");
      }
   }

   /** Called once per frame from the client's frame hook. */
   public static void frame() {
      if (!on || phase == 4) return;
      long now = System.nanoTime();
      if (lastNs != 0 && n < buf.length) buf[n++] = now - lastNs;
      lastNs = now;
      Minecraft mc = ApexOptimize.mc();
      if (mc == null || mc.level == null || mc.player == null) {
         phase = 0;
         return;
      }
      if (phase == 0) {
         phase = 1;
         phaseAt = now;
         Log.line("bench world detected at " + fmtPos(mc) + ", warmup begins");
         return;
      }
      long elapsed = (now - phaseAt) / 1_000_000_000L;
      if (elapsed != lastSec && phase >= 2) {
         lastSec = elapsed;
         Log.line("bench t=" + elapsed + "s phase=" + phase + " entities=" + named(countEntities(mc, 96.0D))
               + " particles=" + Budget.total + " culled=" + Cull.culled + " dropped=" + Budget.dropped);
      }
      if (phase == 1 && elapsed >= WARMUP_S) {
         begin(2, now);
      } else if (phase == 2 && elapsed >= WINDOW_S) {
         base = slice();
         Budget.enabled = true;
         Cull.enabled = true;
         begin(3, now);
      } else if (phase == 3 && elapsed >= WINDOW_S) {
         opt = slice();
         phase = 4;
         report();
      }
   }

   private static void begin(int p, long now) {
      phase = p;
      phaseAt = now;
      n = 0;
      lastNs = 0;   // no sample may span the boundary between two windows
      lastSec = -1;
      // per-window counters: a lifetime total printed beside a window count reads
      // as if it belonged to the window
      droppedAtStart = Budget.dropped;
      culledAtStart = Cull.culled;
      if (p == 2) {
         Budget.enabled = false;
         Cull.enabled = false;
         Log.line("bench baseline window starts (particle budget OFF, entity cull OFF)");
      } else {
         Log.line("bench optimized window starts (particle budget ON, entity cull ON)");
      }
      Minecraft mc = ApexOptimize.mc();
      entities = countEntities(mc, 96.0D);
      entitiesNear = countEntities(mc, 32.0D);
      particles = Budget.total;
      Log.line("bench window " + p + " at " + fmtPos(mc) + " entities96=" + named(entities)
            + " entities32=" + named(entitiesNear) + " particles=" + particles);
   }

   private static String fmtPos(Minecraft mc) {
      if (mc == null || mc.player == null) return "none";
      return String.format("(%.1f,%.1f,%.1f)", mc.player.getX(), mc.player.getY(), mc.player.getZ());
   }

   /**
    * Authoritative count from the integrated server, not from the render list:
    * ClientLevel.entitiesForRendering() is rebuilt per frame and reads 0 outside
    * the render pass, which is what made an earlier run look like the world had
    * emptied when it had not. Without an integrated server (multiplayer) there is
    * no authoritative count here, so this reports -1 = unknown rather than 0.
    */
   private static int countEntities(Minecraft mc, double radius) {
      if (mc == null || mc.player == null) return -1;
      try {
         net.minecraft.client.server.IntegratedServer srv = mc.getSingleplayerServer();
         if (srv == null) return -1;
         net.minecraft.server.level.ServerLevel lvl = srv.overworld();
         if (lvl == null) return -1;
         net.minecraft.world.phys.Vec3 at = mc.player.position();
         int n = 0;
         for (net.minecraft.world.entity.Entity e : lvl.getAllEntities()) {
            if (e == mc.player) continue;
            if (e.position().distanceToSqr(at) <= radius * radius) n++;
         }
         return n;
      } catch (Throwable t) {
         return -1;
      }
   }

   private static long[] slice() {
      long[] s = Arrays.copyOf(buf, n);
      Arrays.sort(s);
      return s;
   }

   private static void report() {
      Minecraft mc = ApexOptimize.mc();
      particles = Budget.total;
      StringBuilder b = new StringBuilder();
      b.append("BENCH summary\n");
      b.append("  world      ").append(mc != null && mc.level != null ? "loaded" : "none").append('\n');
      b.append("  settings   renderDistance=").append(opt("renderDistance"))
            .append(" simulation=").append(opt("simulationDistance"))
            .append(" particles=").append(opt("particles"))
            .append(" graphics=").append(opt("graphicsPreset")).append('\n');
      b.append("  entities96 ").append(named(entities)).append(" entities32 ").append(named(entitiesNear))
            .append(" culled_in_window=").append(Cull.culled - culledAtStart).append('\n');
      b.append("  particles  ").append(particles).append(" dropped_in_window=")
            .append(Budget.dropped - droppedAtStart).append('\n');
      b.append("  baseline   ").append(describe(base)).append('\n');
      b.append("  optimized  ").append(describe(opt)).append('\n');
      double b50 = pct(base, 50), o50 = pct(opt, 50);
      if (b50 > 0 && o50 > 0) {
         b.append("  delta_p50_frame_time ").append(String.format("%+.1f%%", (o50 / b50 - 1.0) * 100.0))
               .append(" (negative = shorter frames = faster)\n");
      } else {
         b.append("  delta      not computed (a window had no frames)\n");
      }
      String s = b.toString();
      Log.line(s.replace("\n", " | "));
      try {
         File f = new File("apexopt-bench.txt");
         try (FileWriter w = new FileWriter(f, true)) {
            w.write(s);
            w.write("----\n");
         }
         Log.line("bench written to " + f.getAbsolutePath());
      } catch (Throwable t) {
         Log.line("bench write failed: " + t);
      }
   }

   private static String named(int v) {
      return v < 0 ? "unknown" : String.valueOf(v);
   }

   private static String opt(String accessor) {
      try {
         Minecraft mc = ApexOptimize.mc();
         Object inst = mc.options.getClass().getMethod(accessor).invoke(mc.options);
         return String.valueOf(inst.getClass().getMethod("get").invoke(inst));
      } catch (Throwable t) {
         return "?";
      }
   }

   private static String describe(long[] s) {
      if (s.length < 20) return "too few frames (" + s.length + ")";
      double mean = 0;
      for (long v : s) mean += v;
      mean /= s.length;
      return String.format("frames=%d mean=%.2fms (%.1f fps) p50=%.2fms p95=%.2fms p99=%.2fms",
            s.length, mean / 1e6, 1e9 / mean, pct(s, 50), pct(s, 95), pct(s, 99));
   }

   private static double pct(long[] s, int p) {
      if (s.length == 0) return 0;
      int i = (int) Math.min(s.length - 1L, Math.round((p / 100.0) * (s.length - 1)));
      return s[i] / 1e6;
   }
}
