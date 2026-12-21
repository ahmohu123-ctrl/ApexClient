package com.apex.optimize;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;

/**
 * Applies a settings profile built for the detected tier.
 *
 * Every option is reached by reflection through the public Options accessor, so
 * one Profile serves every version we ship: a version that does not have an
 * option is skipped and logged, and nothing here can fail to compile because a
 * name moved. Every value is read back after the write, and a value that was
 * already at the target is reported as such instead of being counted as a change.
 */
public final class Profile {

   /** What one apply() did. changed = values that moved, already = values already
    *  at the target, ran = a tier profile was applied at all (false for STRONG). */
   public static final class Result {
      public final int changed;
      public final int already;
      public final boolean ran;

      Result(int changed, int already, boolean ran) {
         this.changed = changed;
         this.already = already;
         this.ran = ran;
      }
   }

   public static Result apply(Hw hw, Config cfg) {
      Minecraft mc = ApexOptimize.mc();
      if (mc == null || mc.options == null) {
         Log.line("profile=skipped (no options yet)");
         return new Result(0, 0, false);
      }
      List<String> changed = new ArrayList<>();
      List<String> already = new ArrayList<>();
      List<String> missing = new ArrayList<>();
      switch (hw.tier) {
         case WEAK:
            set(mc.options, "graphicsPreset", "FAST", changed, already, missing);
            set(mc.options, "renderDistance", "6", changed, already, missing);
            set(mc.options, "simulationDistance", "5", changed, already, missing);
            set(mc.options, "entityDistanceScaling", "0.5", changed, already, missing);
            set(mc.options, "particles", "MINIMAL", changed, already, missing);
            set(mc.options, "cloudStatus", "OFF", changed, already, missing);
            set(mc.options, "ambientOcclusion", "false", changed, already, missing);
            set(mc.options, "mipmapLevels", "0", changed, already, missing);
            set(mc.options, "entityShadows", "false", changed, already, missing);
            set(mc.options, "improvedFog", "false", changed, already, missing);
            set(mc.options, "improvedTransparency", "false", changed, already, missing);
            set(mc.options, "vignette", "false", changed, already, missing);
            set(mc.options, "chunkSectionFadeInTime", "0.0", changed, already, missing);
            set(mc.options, "prioritizeChunkUpdates", "NONE", changed, already, missing);
            set(mc.options, "weatherRadius", "5", changed, already, missing);
            set(mc.options, "cloudRange", "0", changed, already, missing);
            set(mc.options, "framerateLimit", "60", changed, already, missing);
            break;
         case MEDIUM:
            set(mc.options, "graphicsPreset", "FAST", changed, already, missing);
            set(mc.options, "renderDistance", "8", changed, already, missing);
            set(mc.options, "simulationDistance", "6", changed, already, missing);
            set(mc.options, "entityDistanceScaling", "0.75", changed, already, missing);
            set(mc.options, "particles", "DECREASED", changed, already, missing);
            set(mc.options, "cloudStatus", "FAST", changed, already, missing);
            set(mc.options, "entityShadows", "false", changed, already, missing);
            set(mc.options, "chunkSectionFadeInTime", "0.0", changed, already, missing);
            set(mc.options, "framerateLimit", "120", changed, already, missing);
            break;
         default:
            Log.line("profile=STRONG left alone (no settings forced on a machine that does not need them)");
            return new Result(0, 0, false);
      }
      Log.line("profile=" + hw.tier + " changed=" + changed.size() + " already=" + already.size()
            + " changed-list=[" + String.join(",", changed) + "]"
            + (already.isEmpty() ? "" : " already-at-target=[" + String.join(",", already) + "]")
            + (missing.isEmpty() ? "" : " not-in-this-version=[" + String.join(",", missing) + "]"));
      return new Result(changed.size(), already.size(), true);
   }

   private static void set(Options o, String accessor, String value, List<String> changed,
                           List<String> already, List<String> missing) {
      try {
         Method m = o.getClass().getMethod(accessor);
         Object inst = m.invoke(o);
         if (inst == null) { missing.add(accessor); return; }
         Object cur = inst.getClass().getMethod("get").invoke(inst);
         if (cur == null) { missing.add(accessor); return; }
         Object coerced = coerce(cur, value);
         if (coerced == null) { missing.add(accessor + "(no-coercion-for:" + cur.getClass().getSimpleName() + ")"); return; }
         String before = String.valueOf(cur);
         if (before.equals(String.valueOf(coerced))) {
            // already the value we wanted: say so, do not count it as a change
            already.add(accessor + ":" + before);
            return;
         }
         inst.getClass().getMethod("set", Object.class).invoke(inst, coerced);
         Object after = inst.getClass().getMethod("get").invoke(inst);
         if (!String.valueOf(after).equals(String.valueOf(coerced))) {
            // the option clamped or refused: report what it is, not what we asked for
            missing.add(accessor + "(stayed:" + after + ")");
            return;
         }
         changed.add(accessor + ":" + before + "->" + after);
      } catch (NoSuchMethodException e) {
         missing.add(accessor);
      } catch (Throwable t) {
         missing.add(accessor + "(error:" + t.getClass().getSimpleName() + ")");
      }
   }

   @SuppressWarnings({"unchecked", "rawtypes"})
   private static Object coerce(Object cur, String value) {
      if (cur instanceof Boolean) return Boolean.valueOf(value);
      if (cur instanceof Integer) return Integer.valueOf(value);
      if (cur instanceof Double) return Double.valueOf(value);
      if (cur instanceof Float) return Float.valueOf(value);
      if (cur instanceof Long) return Long.valueOf(value);
      if (cur instanceof Enum) {
         try {
            return Enum.valueOf((Class<? extends Enum>) cur.getClass(), value);
         } catch (Throwable t) {
            return null;
         }
      }
      return null;
   }
}
