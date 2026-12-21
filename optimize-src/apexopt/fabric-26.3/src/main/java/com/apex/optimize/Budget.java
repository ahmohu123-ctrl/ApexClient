package com.apex.optimize;

/**
 * The particle budget. Vanilla caps particles per render group at a fixed high
 * number; on a weak GPU every extra particle is another quad the card has to
 * push, and rain or an explosion turns that into a visible frame drop. This
 * keeps a live count and refuses new particles above the configured budget.
 */
public final class Budget {
   public static volatile int total;
   public static volatile boolean enabled = true;
   public static volatile long dropped;

   private static volatile boolean recounted;
   private static volatile boolean reportedFailure;

   public static boolean allow() {
      if (!enabled) return true;
      // if the recount hook never ran, this counter only ever grows and would
      // block every particle after the budget: refuse to enforce what we cannot count
      if (!recounted) return true;
      int budget = ApexOptimize.config == null ? 1200 : ApexOptimize.config.particleBudget;
      if (budget <= 0) return true;
      if (total >= budget) {
         dropped++;
         return false;
      }
      total++;
      return true;
   }

   public static void recount(int live) {
      total = live;
      recounted = true;
   }

   /** The live count could not be read: say so once instead of looking healthy. */
   public static void recountFailed(Throwable t) {
      if (reportedFailure) return;
      reportedFailure = true;
      Log.line("particle budget INACTIVE: live count unavailable (" + t.getClass().getSimpleName()
            + (t.getMessage() == null ? "" : ": " + t.getMessage()) + ")");
   }
}
