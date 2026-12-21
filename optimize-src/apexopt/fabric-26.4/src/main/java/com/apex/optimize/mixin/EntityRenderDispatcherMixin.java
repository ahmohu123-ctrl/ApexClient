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
      if (entity == null || mc == null || mc.player == null) return;
      // never cull the player, the vehicle he is riding (a boat or a mount past
      // the limit would vanish from under him), the root of that chain, or
      // anything riding him
      if (entity == mc.player) return;
      if (entity == mc.player.getVehicle() || entity == mc.player.getRootVehicle()) return;
      if (mc.player.hasPassenger(entity)) return;
      double dx = entity.getX() - camX;
      double dy = entity.getY() - camY;
      double dz = entity.getZ() - camZ;
      if (Cull.shouldCull(dx * dx + dy * dy + dz * dz)) {
         cir.setReturnValue(Boolean.FALSE);
      }
   }
}
