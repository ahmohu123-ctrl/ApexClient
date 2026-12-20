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
         if (!hw.readGl()) Log.line("hw gpu=unreadable (no current context on first frame)");
         Log.line("hw gpu=\"" + hw.gpu + "\" vendor=\"" + hw.vendor + "\" gl=\"" + hw.gl
               + "\" cores=" + hw.cores + " heap=" + hw.heapMb + "MB os=" + hw.os
               + " tier=" + hw.tier);
         if (config.autoTune || Boolean.getBoolean("apexopt.forceProfile")) {
            int changed = Profile.apply(hw, config);
            if (changed > 0) {
               config.applied = true;
               if (!config.save()) Log.line("profile applied but config write FAILED - it will be applied again next launch");
            } else {
               Log.line("profile=no option took effect; nothing recorded as applied");
            }
         } else {
            Log.line("profile=skipped (already applied once; set apexopt.forceProfile=true to re-apply)");
         }
      } catch (Throwable t) {
         Log.line("first-frame setup failed: " + t);
      }
   }

   public static Minecraft mc() {
      return Minecraft.getInstance();
   }
}
