package com.apex.optimize.mixin;

import com.apex.optimize.ApexOptimize;
import com.apex.optimize.Bench;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** One frame per runTick: this is the clock the benchmark and the log read. */
@Mixin(Minecraft.class)
public class MinecraftMixin {
   private static boolean logged;

   @Inject(method = "runTick(Z)V", at = @At("TAIL"), require = 0)
   private void apex$afterFrame(boolean renderLevel, CallbackInfo ci) {
      if (!logged) {
         logged = true;
         System.out.println("[APEXOPT] hook=frame-sampler applied");
      }
      if (!ApexOptimize.ready) ApexOptimize.firstFrame();
      Bench.frame();
   }
}
