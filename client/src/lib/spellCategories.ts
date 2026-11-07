import { getChillRateMultiplier } from "@/lib/coldEffects";
import type { Creature } from "@/lib/creature";
/** Structural categories are derived from spell JSON, never a relic-name list. */
export type SpellScalingProfile = {
  elements?:string[];
  targeted?:boolean;
  type: "projectile" | "aoe" | "aura" | "instant";
  area: boolean; healing: boolean; shielding: boolean; support: boolean;
};
type SpellShape = { targeting?:{mode:string}; spatialProgram?:{type:string}; element?:string; damages?:readonly {element:string}[]; type?: string; effects?: readonly {act:string}[]; aura?: {pulseEffects?: readonly {act:string}[]; periodicDamage?: {element:string}} };
const numericShieldActs = new Set(["gainShield", "gainTemporaryShield", "gainElementShield"]);
export function getSpellScalingProfile(spell: SpellShape = {}): SpellScalingProfile {
  const type = spell.type === "aoe" || spell.type === "aura" || spell.type === "instant" ? spell.type : "projectile";
  const effects = [...(spell.effects ?? []), ...(spell.aura?.pulseEffects ?? [])];
  const healing = ["allyHeal","healingChannel"].includes(spell.spatialProgram?.type??"") || effects.some(e => e.act === "gainHealth");
  const shielding = effects.some(e => numericShieldActs.has(e.act));
  const targeted=spell.targeting?.mode==="otherCreature"||["allyHeal","targetRelic","strikeSequence"].includes(spell.spatialProgram?.type??"");
  return {targeted,elements:[...new Set([...(spell.element && spell.element!=="random"?[spell.element]:[]),...(spell.damages??[]).map(d=>d.element)])],type, area:type === "aoe" || type === "aura", healing, shielding, support:healing || shielding};
}
function finitePoints(value: unknown) {
  const points = Number(value);
  return Number.isFinite(points) ? points : 0;
}
function stat(caster: Creature, key: string) {
  return finitePoints((caster.stats as unknown as Record<string, unknown>)[key]);
}
export function getCategorySpellDamageIncrease(caster: Creature, profile?: SpellScalingProfile) {
  return profile?.type === "projectile" ? stat(caster,"increasedProjectileSpellDamage") : profile?.area ? stat(caster,"increasedAoeSpellDamage") : 0;
}
export function getCategorySpellHaste(caster: Creature, profile?: SpellScalingProfile) {
  const speedBonus = finitePoints(caster.baseStats.increasedAttackSpeed)
    + finitePoints(caster.statBonuses.percent.attackSpeed);
  // Hybrid elements use the greatest matching conversion once, not one copy per element.
  const conversion = Math.max(0, ...(profile?.elements ?? []).map(element =>
    finitePoints(caster.stats.elements[element]?.attackSpeedCooldownConversion)));
  return speedBonus*conversion/100 + (profile?.type === "projectile" ? stat(caster,"projectileSpellHaste") : 0)
    + (profile?.area ? stat(caster,"aoeSpellHaste") : 0)
    + (profile?.support ? stat(caster,"supportSpellHaste") : 0);
}
/** One additive ability-haste total for every cooldown resolver.
 * Missing profiles are global-only; support is counted once by its boolean flag.
 * Keep signed contributions until getEffectiveCooldown clamps the combined total.
 */
export function getTotalSpellHaste(caster: Creature, profile?: SpellScalingProfile) {
  const total=stat(caster, "haste") + getCategorySpellHaste(caster, profile);
  return (100+total)*getChillRateMultiplier(caster)-100;
}
/** This effect executor is shared by ordinary/relic spells, not regen/direct relic actions. */
export function resolveSpellEffectPower(caster: Creature, act: string, amount: number) {
  const increase = act === "gainHealth" ? stat(caster,"increasedHealingSpellEffect")
    : numericShieldActs.has(act) ? stat(caster,"increasedShieldingSpellEffect") : 0;
  return amount * Math.max(0, 1 + increase / 100);
}
export function resolveSupportSpellDuration(caster: Creature, baseSeconds: number, eligible = true) {
  return Math.max(0, baseSeconds) * (eligible ? Math.max(0,1 + stat(caster,"increasedSupportSpellDuration") / 100) : 1);
}
export function resolveAreaSpellHits(caster: Creature, baseHits: number, profile?: SpellScalingProfile) {
  return Math.max(1, Math.floor(baseHits + (profile?.area ? stat(caster,"additionalAoeSpellHits") : 0)));
}
