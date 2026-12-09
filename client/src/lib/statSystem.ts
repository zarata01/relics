import type { CreatureStats } from "./creature";

export type StatBonusMode = "flat" | "percent";
export type StatBonusBuckets = {
  flat: Record<string, number>;
  percent: Record<string, number>;
};

/** Increased* stats are percentage modifiers of their corresponding final stat. */
export const PERCENT_STAT_TARGETS: Record<string, string> = {
  increasedMaxHp: "maxHp",
  increasedMaxMana: "maxMana",
  increasedHpRegen: "hpRegen",
  increasedManaRegen: "manaRegen",
  increasedHpRegenInterval: "hpRegenIntervalSeconds",
  increasedManaRegenInterval: "manaRegenIntervalSeconds",
  increasedAttackSpeed: "attackSpeed",
  increasedMoveSpeed: "moveSpeed",
  increasedHaste: "haste",
  ...Object.fromEntries(["physical", "cold", "fire", "light"].map(element =>
    [`elements.${element}.increasedControl`, `elements.${element}.control`])),
  ...Object.fromEntries(["physical", "cold", "fire", "light"].map(element =>
    [`elements.${element}.increasedFlatDamage`, `elements.${element}.flatDamage`])),
};

export function getStatBonusMode(stat: string): StatBonusMode {
  return Object.prototype.hasOwnProperty.call(PERCENT_STAT_TARGETS, stat) ? "percent" : "flat";
}

export function getUnderlyingStat(stat: string) {
  return PERCENT_STAT_TARGETS[stat] ?? stat;
}

export function createStatBonusBuckets(stats: CreatureStats): StatBonusBuckets {
  return { flat: {}, percent: {} };
}

export function calculateFinalStat(baseValue: number, flatBonus: number, percentBonus: number, stat?: string) {
  const rawValue = (baseValue + flatBonus) * (1 + percentBonus / 100);
  const minimum = ["hpRegenIntervalSeconds", "manaRegenIntervalSeconds"].includes(stat ?? "") ? 0.05 : stat === "maxHp" ? 1 : ["maxMana", "hpRegen", "manaRegen", "attackSpeed", "moveSpeed"].includes(stat ?? "") ? 0 : -Infinity;
  const value = Math.max(minimum, rawValue);
  // Combat rates such as attack speed must retain fractional values (1.5, 2.25, ...).
  if (["additionalTargetedSpellRange", "increasedTargetedSpellRange", "additionalDashCharges", "increasedDashRecoveryRate", "increasedDashDistance", "increasedDashSpeed", "projectiles_auto_aim", "projectiles_auto_aim_rotating_speed", "haste", "increasedProjectileSpellDamage", "increasedProjectileSpellSpeed", "projectileSpellHaste", "reducedProjectileSpellScatter", "additionalAoeSpellRadius", "increasedAoeSpellRadius", "increasedAoeSpellDamage", "aoeSpellHaste", "increasedHealingSpellEffect", "increasedShieldingSpellEffect", "supportSpellHaste", "increasedSupportSpellDuration", "hpRegen", "manaRegen", "hpRegenIntervalSeconds", "manaRegenIntervalSeconds", "can_regenerate_health", "can_heal_by_spells", "regen_when_full_health", "regen_mana_at_full_mana", "damage_taken_from_mana_before_life", "manaEfficiency", "reducedManaSpending", "attackSpeed", "moveSpeed", "additionalSpellRange", "increasedSpellRange", "spellCooldownReductionSeconds", "reducedSpellCooldown"].includes(stat ?? "")) return Math.round(value * 100) / 100;
  if (["increasedDotDuration","increasedDotTickSpeed","increasedBurnDuration","increasedBurnTickSpeed","increasedBurnDamage","instantBurnDamagePercent"].includes(stat ?? "")) return Math.round(value * 10000) / 10000;
  if (stat && /(?:chill|freeze|Chill|Freeze|Ailment|ThermalShatter)/.test(stat)) return Math.round(value * 10000) / 10000;
  // Burn intervals/durations must survive ordinary stat reconstruction.
  if (["burnTickIntervalSeconds", "burnDurationSeconds", "bleedTickIntervalSeconds", "bleedDurationSeconds"].includes(stat ?? "")) return Math.round(value * 10000) / 10000;
  // Keep fractional rates: the default spell coefficient is 0.1, not 0.
  if (stat?.endsWith(".controlAbsorptionCapacityPerPoint") || stat?.endsWith(".controlSpellDamagePercentPerPoint")) return Math.round(value * 10000) / 10000;
  if (stat?.endsWith(".attackSpeedCooldownConversion") || ["increasedShockEffect", "shockEffect", "shockDurationSeconds", "reducedShockEffect"].includes(stat ?? "")) return Math.round(value * 100) / 100;
  return Math.round(value);
}

export function configureFinalStat(baseValue: number, bonuses: StatBonusBuckets, stat: string, basePercentBonus = 0) {
  return calculateFinalStat(baseValue, bonuses.flat[stat] ?? 0, basePercentBonus + (bonuses.percent[stat] ?? 0), stat);
}

/** Change a modifier. The stat name itself determines whether it is flat or percentage. */
export function changeStat(
  stat: string,
  amount: number,
  bonuses: StatBonusBuckets,
) {
  const mode = getStatBonusMode(stat);
  const targetStat = mode === "percent" ? getUnderlyingStat(stat) : stat;
  const bucket = bonuses[mode];
  bucket[targetStat] = (bucket[targetStat] ?? 0) + amount;
  if (Math.abs(bucket[targetStat]) < 1e-9) delete bucket[targetStat];
  return bucket[targetStat] ?? 0;
}

/** @deprecated Use changeStat. Retained for callers using the previous export. */
export const ChangeStat = changeStat;

export function getBonus(bonuses: StatBonusBuckets, stat: string, mode: StatBonusMode) {
  return bonuses[mode][stat] ?? 0;
}
