package com.apex.optimize.mixin;

import com.apex.optimize.Budget;
import net.minecraft.client.particle.Particle;
import net.minecraft.client.particle.ParticleEngine;
import net.minecraft.client.particle.ParticleGroup;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The particle budget, at the one place every particle passes through: if the
 * budget is full the particle is never added, so it costs neither tick nor draw.
 */
@Mixin(ParticleEngine.class)
public abstract class ParticleEngineMixin {
   private static boolean loggedAdd;
   private static boolean loggedTick;

   @Inject(method = "add(Lnet/minecraft/client/particle/Particle;)V", at = @At("HEAD"),
         cancellable = true, require = 0)
   private void apex$budget(Particle particle, CallbackInfo ci) {
      if (!loggedAdd) {
         loggedAdd = true;
         System.out.println("[APEXOPT] hook=particle-budget applied");
      }
      if (!Budget.allow()) ci.cancel();
   }

   @Inject(method = "tick()V", at = @At("TAIL"), require = 0)
   private void apex$recount(CallbackInfo ci) {
      int live = 0;
      try {
         for (ParticleGroup<?> g : ((ParticleEngineAccessor) this).apex$groups().values()) {
            live += g.size();
         }
      } catch (Throwable t) {
         // the count failed: say so, do not report a hook that cannot do its job
         Budget.recountFailed(t);
         return;
      }
      Budget.recount(live);
      if (!loggedTick) {
         loggedTick = true;
         System.out.println("[APEXOPT] hook=particle-recount applied (live=" + live + ")");
      }
   }
}
