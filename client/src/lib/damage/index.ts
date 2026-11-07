export { applyMoreDamageMultiplier } from "./moreDamage";
export { damageAmplificationLayer } from "./damageAmplification";
export { resolveCreatureHit } from "./resolveHit";
export { dodgeLayer } from "./dodge";
export { blockLayer } from "./block";
export { absorbLayer } from "./absorb";
export { reduceLayer } from "./reduce";
export { durabilityLayer } from "./durability";
export { resistanceLayer, effectiveResistancePercent } from "./resistance";
export { applyDamageLayer } from "./applyDamage";
export { alignmentLayer } from "./alignment";
export type { HitContext, HitDamage, HitResolution } from "./types";

export { counterIncomingSpell } from "./spellShield";
export { applyAutoAttackLifesteal, applyOmnivamp } from "./lifesteal";
