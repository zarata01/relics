import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { Creature } from "@/lib/creature";
import { getDamageStatusFacts } from "@/lib/damageStatusSystem";

/** A live Shock turns its bearer into a conductive relay for Lightning hits. */
export const CONDUCTIVITY = {
  baseRangeMeters: 2,
  rangeMetersPerPower: 1 / 25,
  baseBounces: 1,
  powerPerAdditionalBounce: 50,
  baseMaximumBonusBounces: 3,
} as const;

export type ConductivityBonus = { rangeMeters: number; bounces: number; maximumBonusBounces: number };

export function conductivityBonus(projectile: AutoAttackProjectile): ConductivityBonus {
  const power = Math.max(0, Number(projectile.attacker.stats.elements.light?.conductivity ?? 0));
  const extraBounces = Math.floor((Number.isFinite(power) ? power : 0) / CONDUCTIVITY.powerPerAdditionalBounce);
  return {
    rangeMeters: CONDUCTIVITY.baseRangeMeters + power * CONDUCTIVITY.rangeMetersPerPower,
    bounces: CONDUCTIVITY.baseBounces + extraBounces,
    maximumBonusBounces: CONDUCTIVITY.baseMaximumBonusBounces + extraBounces,
  };
}

export function conductivityChancePercent(projectile: AutoAttackProjectile, target: Creature) {
  const carriesLightning = projectile.damages.some(damage => damage.element === "light" && damage.amount > 0);
  if (!carriesLightning) return 0;
  const shockPower = getDamageStatusFacts(target).shock?.effectPercent ?? 0;
  const lightControl = Number(projectile.attacker.stats.elements.light?.control ?? 0);
  return Math.min(100, Math.max(0, shockPower + (Number.isFinite(lightControl) ? lightControl : 0)));
}

/** Roll once as a Lightning bounce attempts to leave a target. */
export function rollConductivity(projectile: AutoAttackProjectile, target: Creature) {
  return Math.random() * 100 < conductivityChancePercent(projectile, target);
}
