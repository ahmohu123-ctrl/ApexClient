package com.apex.optimize.mixin;

import com.apex.optimize.Cull;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.entity.EntityRenderDispatcher;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Entity render-distance culling. Vanilla frustum-culls but never distance-culls
 * an entity that is inside the frustum, so a mob farm 80 blocks out is still
 * fully submitted every frame. Beyond the configured distance it is skipped.
 * The local player and the entity the camera rides are never culled.
 */
@Mixin(EntityRenderDispatcher.class)
public class EntityRenderDispatcherMixin {
   private static boolean logged;

   @Inject(method = "shouldRender(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/client/renderer/culling/Frustum;DDDF)Z",
         at = @At("HEAD"), cancellable = true, require = 0)
   private void apex$distanceCull(Entity entity, Frustum frustum, double camX, double camY, double camZ,
                                  float partialTick, CallbackInfoReturnable<Boolean> cir) {
      if (!logged) {
         logged = true;
         System.out.println("[APEXOPT] hook=entity-cull applied");
      }
      Minecraft mc = Minecraft.getInstance();
      if (entity == null || (mc != null && entity == mc.player)) return;
      double dx = entity.getX() - camX;
      double dy = entity.getY() - camY;
      double dz = entity.getZ() - camZ;
      if (Cull.shouldCull(dx * dx + dy * dy + dz * dz)) {
         cir.setReturnValue(Boolean.FALSE);
      }
   }
}
