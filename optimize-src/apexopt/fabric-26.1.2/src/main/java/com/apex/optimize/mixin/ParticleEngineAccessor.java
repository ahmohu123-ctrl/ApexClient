package com.apex.optimize.mixin;

import java.util.Map;
import net.minecraft.client.particle.ParticleEngine;
import net.minecraft.client.particle.ParticleGroup;
import net.minecraft.client.particle.ParticleRenderType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Read-only view of the engine's particle groups, for the live count. */
@Mixin(ParticleEngine.class)
public interface ParticleEngineAccessor {
   @Accessor("particles")
   Map<ParticleRenderType, ParticleGroup<?>> apex$groups();
}
