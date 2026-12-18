import { ShaderChunk } from "three";

const STOCK = "float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );";
const PATCHED =
  "float distanceFalloff = decayExponent < 0.0 ? 1.0 / ( 1.0 + 0.45 * lightDistance * lightDistance ) : 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );";

/**
 * Soft point-light falloff 1 / (1 + 0.45 r²), used by lights whose `decay` is negative.
 * Lights with a normal decay (every other scene in the app) keep three's physical falloff.
 * Idempotent.
 */
export function installSoftPointFalloff() {
  if (ShaderChunk.lights_pars_begin.includes(PATCHED)) return;
  ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(STOCK, PATCHED);
}

/** Pass as a PointLight's decay to opt into the soft falloff. */
export const SOFT_DECAY = -1;
