package com.apex.optimize;

/** Entity render-distance culling: the state the mixin reads, set by config. */
public final class Cull {
   public static volatile boolean enabled = true;
   public static volatile long culled;

   public static boolean shouldCull(double distSq) {
      if (!enabled) return false;
      int d = ApexOptimize.config == null ? 64 : ApexOptimize.config.entityCullDistance;
      if (d <= 0) return false;
      if (distSq > (double) d * (double) d) {
         culled++;
         return true;
      }
      return false;
   }
}
