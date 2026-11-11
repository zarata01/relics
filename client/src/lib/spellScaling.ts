import { getTotalSpellHaste, type SpellScalingProfile } from "@/lib/spellCategories";
import type { Creature } from "@/lib/creature";
import { getEffectiveCooldown, getSpellLevelValue } from "@/lib/spellSystem";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
export const DEFAULT_COMBAT_UNITS_PER_METER = 76; // one Room combat collision diameter
export function resolveSpellDistance(caster: Creature, base: number | number[], level = 1,
  unit: "world" | "meters" = "world", unitsPerMeter = DEFAULT_COMBAT_UNITS_PER_METER, profile?: SpellScalingProfile) {
  const value = Array.isArray(base) ? getSpellLevelValue(base, level) : base;
  const units = Number.isFinite(unitsPerMeter) && unitsPerMeter > 0 ? unitsPerMeter : DEFAULT_COMBAT_UNITS_PER_METER;
  const baseMeters = unit === "meters" ? value : value / units;
  const flat = (Number(caster.stats.additionalSpellRange) || 0) + (profile?.area ? Number(caster.stats.additionalAoeSpellRadius) || 0 : 0) + (profile?.targeted ? Number(caster.stats.additionalTargetedSpellRange)||0 : 0);
  const increased = (Number(caster.stats.increasedSpellRange) || 0) + (profile?.area ? Number(caster.stats.increasedAoeSpellRadius) || 0 : 0) + (profile?.targeted ? Number(caster.stats.increasedTargetedSpellRange)||0 : 0);
  return Math.max(0, (baseMeters + flat) * Math.max(0, 1 + increased / 100)) * units;
}
export function resolveCreatureSpellCooldown(caster: Creature, baseSeconds: number, profile?: SpellScalingProfile) {
  const flat = Number(caster.stats.spellCooldownReductionSeconds) || 0;
  const reduced = Math.max(0, Math.min(100, Number(caster.stats.reducedSpellCooldown) || 0));
  return Math.max(0, getEffectiveCooldown(Math.max(0, baseSeconds - flat) * (1 - reduced / 100), getTotalSpellHaste(caster, profile)));
}
/** Resolve a relic spell's rank value before applying its explicit modifier
 * policy. Fixed cooldowns still scale with the relic rank. */
export function resolveRelicSpellCooldown(caster: Creature, spell: RelicSpellDefinition, level: number, profile?: SpellScalingProfile) {
  const base = Math.max(0, getSpellLevelValue(spell.cooldown, level));
  return spell.damageClass === "secondary" || spell.modifierPolicy?.cooldown === "fixed"
    ? base
    : resolveCreatureSpellCooldown(caster, base, profile);
}
/** A periodic trigger is an ability cadence, but deliberately not a spell
 * cooldown: haste applies, while spell cooldown-reduction stats do not. */
export function resolvePeriodicTriggerInterval(caster: Creature, baseSeconds: number, policy: "affected" | "fixed" = "affected") {
  const base = Math.max(0.1, Number.isFinite(baseSeconds) ? baseSeconds : 0.1);
  if (policy === "fixed") return base;
  return Math.max(0.1, base / Math.max(0.1, 1 + getTotalSpellHaste(caster) / 100));
}

/** Data-defined base × (1 + caster stat × level percentage), e.g. attack speed. */
export function resolveSpellProjectileSpeed(caster: Creature, base: number | number[] = 720,
  scaling?: { stat: string; percentages: number[] }, level = 1) {
  const resolvedBase = Array.isArray(base) ? getSpellLevelValue(base, level) : base;
  const safeBase = Number.isFinite(resolvedBase) ? Math.max(1, resolvedBase) : 720;
  const increased = Number(caster.stats.increasedProjectileSpellSpeed) || 0;
  const specialized = Math.max(0,1 + increased / 100);
  if (!scaling) return Math.max(1,safeBase * specialized);
  const raw = Number(scaling.stat.split(".").reduce((obj: any, key) => obj?.[key], caster.stats));
  const value = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const speed = safeBase * (1 + value * getSpellLevelValue(scaling.percentages, level) / 100) * specialized;
  return Number.isFinite(speed) ? Math.max(1, speed) : safeBase;
}
