import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import { getResolvedHitFeedback, HIT_FEEDBACK } from "@/lib/hitFeedback";
/** Shared presentation timing; never influences hit resolution or spell timing. */
export const DAMAGE_FEEDBACK_LIFETIME_MS = 1950;
export type DamageFeedbackMotion = { startX: number; startY: number; driftX: number; rise: number; durationMs: number; drop: number };
function hashText(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}
/** A stable id-based spread: React rerenders cannot restart/reroll trajectories.
 * Each damage component gets a different lane, including multi-element hits. */
export function getDamageFeedbackMotion(id: string, index = 0, componentCount = 1, laneSpacing = 52): DamageFeedbackMotion {
  const seed = hashText(id), variation = hashText(`${id}:${index}`);
  const lanes = [-1, -.5, 0, .5, 1];
  const columns = Math.min(lanes.length, Math.max(1, componentCount));
  const slot = index % lanes.length - (columns - 1) / 2;
  const direction = componentCount > 1 ? slot / Math.max(1, (columns - 1) / 2) : (seed % 2 ? -1 : 1);
  return {
    startX: componentCount > 1 ? slot * laneSpacing : direction * (14 + variation % 8),
    startY: -8 - variation % 10 - Math.floor(index / lanes.length) * 38,
    driftX: (direction || (seed % 2 ? -1 : 1) * .25) * (48 + variation % 22),
    rise: 48 + variation % 18,
    drop: 16 + variation % 12,
    durationMs: 1100 + variation % 201,
  };
}

/** Provisional visual thresholds: room1 uses5/10/20. Parallel rooms share a stage.
 * Only the presentation caller supplies campaign depth; no save/balance stat. */
export function getDamageNumberScale(worldNumber: number, layer: number, layersPerWorld: number) {
  const safe = (value: number, fallback: number) => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
  const depth = Math.max(0, safe(worldNumber, 1) - 1) * Math.max(1, safe(layersPerWorld, 1)) + safe(layer, 0);
  return 1 + depth * .15;
}
export function getDamageNumberSize(amount: number, scale = 1, damageOverTime = false) {
  const value = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const unit = Number.isFinite(scale) ? Math.max(1, scale) : 1;
  const size = value >= 20 * unit ? 29 : value >= 10 * unit ? 23 : value >= 5 * unit ? 19 : 16;
  return damageOverTime ? Math.min(18, size) : size;
}

export type CombatImpact = {
  id: string; x: number; y: number;
  damages: { element: string; amount: number; damageType?: "normal" | "true" }[];
  status: "hit" | "dodged" | "blocked" | "no-damage" | "death";
  relicSpell?: boolean; spellCountered?: boolean;
  elements?: import("@/lib/hitFeedback").HitFlavor[];
  damageOverTime?: boolean; intensity?: number; damageScale?: number;
};

let impactSequence = 0;
/** Presentation identity is per resolution, not the spell's shared cancellation ID. */
export function createCombatImpact(projectile: AutoAttackProjectile, result: HitResolution, x: number, y: number, damageScale = 1): CombatImpact {
  const damages = result.status === "dodged" ? [] : result.damages.length ? result.damages : projectile.damages.map(damage => ({...damage, amount: 0}));
  return { id: `${projectile.id}:impact:${++impactSequence}`, x, y, damages, damageScale,
    status: result.status, relicSpell: Boolean(projectile.delivery?.relicId), spellCountered: result.context.data.spellCountered === true,
    ...getResolvedHitFeedback(projectile,result) };
}
export function appendCombatImpact(current: CombatImpact[], impact: CombatImpact) {
  return [...current.slice(-(HIT_FEEDBACK.impactLimit - 1)), impact];
}

/** Presentation only. Never feed a formatted/rounded number back into combat. */
export function formatDamageNumber(value:number) {
  const safe=Number.isFinite(value)?Math.max(0,value):0;
  if(safe===0)return "0";
  if(safe>=1000)return String(Math.round(safe));
  const visible=Number(safe.toFixed(safe<10?2:1));
  return visible>0?String(visible):String(Number(safe.toPrecision(2)));
}
