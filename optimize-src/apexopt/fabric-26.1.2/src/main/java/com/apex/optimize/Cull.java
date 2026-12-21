package com.apex.optimize;

/** Entity render-distance culling: the state the mixin reads, set by config. */
public final class Cull {
   public static volatile boolean enabled = true;
   public static volatile long culled;

   public static boolean shouldCull(double distSq) {
      if (!enabled) return false;
      Config c = ApexOptimize.config;
      if (c == null) return false;
      // the switch the config file exposes; before this the key changed nothing
      if (!c.entityCull) return false;
      int d = c.entityCullDistance;
      if (d <= 0) return false;
      if (distSq > (double) d * (double) d) {
         culled++;
         return true;
      }
      return false;
   }
}
