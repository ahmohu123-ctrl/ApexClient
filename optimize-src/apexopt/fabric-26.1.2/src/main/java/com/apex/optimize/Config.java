package com.apex.optimize;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;

/** config/apexoptimize.properties - plain properties, no parser to get wrong. */
public class Config {
   public boolean autoTune = true;
   public boolean applied = false;
   public int particleBudget = 1200;
   public boolean entityCull = true;
   public int entityCullDistance = 64;

   public static File file() {
      return new File("config", "apexoptimize.properties");
   }

   public static Config load() {
      Config c = new Config();
      try {
         File f = file();
         if (!f.isFile()) return c;
         Properties p = new Properties();
         try (FileInputStream in = new FileInputStream(f)) { p.load(in); }
         c.autoTune = bool(p, "autotune", c.autoTune);
         c.applied = bool(p, "profile.applied", c.applied);
         c.particleBudget = num(p, "particles.budget", c.particleBudget);
         c.entityCull = bool(p, "entity.cull", c.entityCull);
         c.entityCullDistance = num(p, "entity.distance", c.entityCullDistance);
      } catch (Throwable t) {
         Log.line("config read failed, using defaults: " + t);
      }
      return c;
   }

   /** @return true only when the file was written. */
   public boolean save() {
      try {
         File f = file();
         File dir = f.getParentFile();
         if (dir != null && !dir.isDirectory()) dir.mkdirs();
         Properties p = new Properties();
         p.setProperty("autotune", String.valueOf(autoTune));
         p.setProperty("profile.applied", String.valueOf(applied));
         p.setProperty("particles.budget", String.valueOf(particleBudget));
         p.setProperty("entity.cull", String.valueOf(entityCull));
         p.setProperty("entity.distance", String.valueOf(entityCullDistance));
         try (FileOutputStream out = new FileOutputStream(f)) { p.store(out, "ApeX Optimize"); }
         Log.line("config written to " + f.getAbsolutePath());
         return true;
      } catch (Throwable t) {
         Log.line("config write FAILED for " + file().getAbsolutePath() + ": " + t);
         return false;
      }
   }

   private static boolean bool(Properties p, String k, boolean d) {
      String v = p.getProperty(k);
      return v == null ? d : Boolean.parseBoolean(v.trim());
   }

   private static int num(Properties p, String k, int d) {
      String v = p.getProperty(k);
      if (v == null) return d;
      try {
         return Integer.parseInt(v.trim());
      } catch (Throwable t) {
         // say it out loud: a typo in the file must not look like a value that was read
         Log.line("config: " + k + "=\"" + v + "\" is not a whole number, using " + d);
         return d;
      }
   }
}
