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
 * name moved. The values are the ones that actually cost frames on an
 * integrated GPU: what the game draws, how far, and how much of it.
 */
public final class Profile {

   /** @return how many options actually changed value. */
   public static int apply(Hw hw, Config cfg) {
      Minecraft mc = ApexOptimize.mc();
      if (mc == null || mc.options == null) {
         Log.line("profile=skipped (no options yet)");
         return 0;
      }
      List<String> applied = new ArrayList<>();
      List<String> missing = new ArrayList<>();
      switch (hw.tier) {
         case WEAK:
            set(mc.options, "graphicsPreset", "FAST", applied, missing);
            set(mc.options, "renderDistance", "6", applied, missing);
            set(mc.options, "simulationDistance", "5", applied, missing);
            set(mc.options, "entityDistanceScaling", "0.5", applied, missing);
            set(mc.options, "particles", "MINIMAL", applied, missing);
            set(mc.options, "cloudStatus", "OFF", applied, missing);
            set(mc.options, "ambientOcclusion", "false", applied, missing);
            set(mc.options, "mipmapLevels", "0", applied, missing);
            set(mc.options, "entityShadows", "false", applied, missing);
            set(mc.options, "improvedFog", "false", applied, missing);
            set(mc.options, "improvedTransparency", "false", applied, missing);
            set(mc.options, "vignette", "false", applied, missing);
            set(mc.options, "chunkSectionFadeInTime", "0.0", applied, missing);
            set(mc.options, "prioritizeChunkUpdates", "NONE", applied, missing);
            set(mc.options, "weatherRadius", "5", applied, missing);
            set(mc.options, "cloudRange", "0", applied, missing);
            set(mc.options, "framerateLimit", "60", applied, missing);
            break;
         case MEDIUM:
            set(mc.options, "graphicsPreset", "FAST", applied, missing);
            set(mc.options, "renderDistance", "8", applied, missing);
            set(mc.options, "simulationDistance", "6", applied, missing);
            set(mc.options, "entityDistanceScaling", "0.75", applied, missing);
            set(mc.options, "particles", "DECREASED", applied, missing);
            set(mc.options, "cloudStatus", "FAST", applied, missing);
            set(mc.options, "entityShadows", "false", applied, missing);
            set(mc.options, "chunkSectionFadeInTime", "0.0", applied, missing);
            set(mc.options, "framerateLimit", "120", applied, missing);
            break;
         default:
            Log.line("profile=STRONG left alone (no settings forced on a machine that does not need them)");
            return 0;
      }
      Log.line("profile=" + hw.tier + " changed=" + applied.size() + " applied=[" + String.join(",", applied) + "]"
            + (missing.isEmpty() ? "" : " not-in-this-version=[" + String.join(",", missing) + "]"));
      return applied.size();
   }

   private static void set(Options o, String accessor, String value, List<String> applied, List<String> missing) {
      try {
         Method m = o.getClass().getMethod(accessor);
         Object inst = m.invoke(o);
         if (inst == null) { missing.add(accessor); return; }
         Object cur = inst.getClass().getMethod("get").invoke(inst);
         if (cur == null) { missing.add(accessor); return; }
         Object coerced = coerce(cur, value);
         if (coerced == null) { missing.add(accessor); return; }
         String before = String.valueOf(cur);
         inst.getClass().getMethod("set", Object.class).invoke(inst, coerced);
         Object after = inst.getClass().getMethod("get").invoke(inst);
         if (!String.valueOf(after).equals(String.valueOf(coerced))) {
            // the option clamped or refused: report what it is, not what we asked for
            missing.add(accessor + "(stayed:" + after + ")");
            return;
         }
         applied.add(accessor + ":" + before + "->" + after);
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
