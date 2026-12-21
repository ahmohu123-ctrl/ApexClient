package com.apex.optimize;

import org.lwjgl.opengl.GL11;

/**
 * What the machine actually is.
 *
 * The GL strings are only readable while a context is current: calling
 * glGetString before that is a native fatal abort, not an exception, so nothing
 * here touches GL until there is a context, and the caller defers to the first
 * frame instead of guessing. A failed read is reported as a failure, and the
 * caller then applies no profile at all: the tier field keeps its default and a
 * default is not a measurement.
 */
public class Hw {
   public String gpu = "unknown";
   public String vendor = "unknown";
   public String gl = "unknown";
   public int cores = 1;
   public long heapMb;
   public String os = "";
   public Tier tier = Tier.MEDIUM;
   public boolean glRead;
   /** Why the GL read failed, when it did. */
   public String unreadable = "not read";

   public enum Tier { WEAK, MEDIUM, STRONG }

   /** Safe at any time: no GL, no game state. */
   public static Hw detectBasic() {
      Hw h = new Hw();
      h.cores = Runtime.getRuntime().availableProcessors();
      h.heapMb = Runtime.getRuntime().maxMemory() / (1024L * 1024L);
      h.os = System.getProperty("os.name", "") + " " + System.getProperty("os.arch", "");
      return h;
   }

   /**
    * Only ever called from the first frame, where the render thread holds the
    * context. Calling it without a context is a native abort, not an exception.
    */
   public boolean readGl() {
      try {
         String r = GL11.glGetString(GL11.GL_RENDERER);
         String v = GL11.glGetString(GL11.GL_VENDOR);
         String g = GL11.glGetString(GL11.GL_VERSION);
         if (r == null || g == null) {
            unreadable = "renderer or version string was null";
            return false;
         }
         gpu = r;
         vendor = v == null ? "unknown" : v;
         gl = g;
         glRead = true;
         tier = classify(gpu, gl, cores);
         return true;
      } catch (Throwable t) {
         unreadable = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage());
         gpu = "unreadable(" + t.getClass().getSimpleName() + ")";
         return false;
      }
   }

   /**
    * The tier decides the settings profile only. It never decides whether an
    * optimisation runs: those are behaviour, and behaviour is the same on every
    * machine so a bug is not machine-dependent.
    *
    * What it does, in order: a pre-4.x GL context is WEAK; then any integrated or
    * software renderer is MEDIUM (that includes Intel HD Graphics, which reports
    * GL 4.x on Windows drivers, so the version test cannot catch it); then 4 cores
    * or fewer is MEDIUM; otherwise STRONG. Whether the integrated/software class
    * should be WEAK instead is a product question, not something this method
    * settles silently.
    */
   public static Tier classify(String gpu, String gl, int cores) {
      String s = (gpu == null ? "" : gpu).toLowerCase();
      int major = 0;
      try {
         String g = gl == null ? "" : gl.trim();
         int dot = g.indexOf('.');
         major = Integer.parseInt(dot > 0 ? g.substring(0, dot) : g);
      } catch (Throwable ignored) { }
      boolean weakGpu = s.contains("hd graphics") || s.contains("gma") || s.contains("mesa")
            || s.contains("llvmpipe") || s.contains("swiftshader") || s.contains("basic render");
      if (major > 0 && major <= 3) return Tier.WEAK;
      if (weakGpu) return Tier.MEDIUM;
      if (cores <= 4) return Tier.MEDIUM;
      return Tier.STRONG;
   }

   public String describe() {
      return tier + " (" + gpu + ", GL " + gl + ", " + cores + " cores)";
   }

}
