package com.apex.optimize;

import net.fabricmc.api.ClientModInitializer;
import net.minecraft.client.Minecraft;

/** ApeX Optimize - client performance mod. Entry point. */
public class ApexOptimize implements ClientModInitializer {
   public static final String MOD_ID = "apexoptimize";
   public static final String VERSION = version();

   public static Config config = new Config();

   /** Derived from the jar's own metadata, never typed twice. */
   private static String version() {
      try {
         return net.fabricmc.loader.api.FabricLoader.getInstance()
               .getModContainer(MOD_ID).map(c -> c.getMetadata().getVersion().getFriendlyString())
               .orElse("unknown");
      } catch (Throwable t) {
         return "unknown";
      }
   }
   public static Hw hw;
   public static volatile boolean ready;

   @Override
   public void onInitializeClient() {
      config = Config.load();
      Bench.startIfRequested();
      // No GL here: the context is not current yet and glGetString aborts the JVM.
      // Hardware is read on the first frame, and the profile is applied then.
      hw = Hw.detectBasic();
      Log.line("loaded " + VERSION + " (particleBudget=" + config.particleBudget
            + " entityCull=" + config.entityCull + " dist=" + config.entityCullDistance + ")");
   }

   /** Runs once, from the first frame, when GL and the options both exist. */
   public static void firstFrame() {
      if (ready) return;
      ready = true;
      try {
         if (hw == null) hw = Hw.detectBasic();
         boolean glOk = hw.readGl();
         if (!glOk) Log.line("hw gpu=unreadable (" + hw.unreadable + ")");
         Log.line("hw gpu=\"" + hw.gpu + "\" vendor=\"" + hw.vendor + "\" gl=\"" + hw.gl
               + "\" cores=" + hw.cores + " heap=" + hw.heapMb + "MB os=" + hw.os
               + " tier=" + hw.tier);
         if (!config.autoTune) {
            Log.line("profile=skipped (autotune=false in config/apexoptimize.properties)");
            return;
         }
         if (!glOk) {
            // No tier was measured, so there is no profile to apply. The tier field
            // still holds its default; applying it would tune a machine nobody looked at.
            Log.line("profile=skipped (hardware was not read, so no tier is known)");
            return;
         }
         boolean force = Boolean.getBoolean("apexopt.forceProfile");
         if (config.applied && !force) {
            Log.line("profile=skipped (already applied once; set apexopt.forceProfile=true to re-apply)");
            return;
         }
         Profile.Result r = Profile.apply(hw, config);
         if (!r.ran) {
            Log.line("profile=nothing to apply on " + hw.tier);
            return;
         }
         config.applied = true;
         if (!config.save()) {
            Log.line("profile applied but config write FAILED - it will be applied again next launch");
         }
      } catch (Throwable t) {
         Log.line("first-frame setup failed: " + t);
      }
   }

   public static Minecraft mc() {
      return Minecraft.getInstance();
   }
}
