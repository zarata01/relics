import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { Creature } from "@/lib/creature";

export type HitDamage = import("@/lib/hitDamageMarkTypes").DamageComponent;

export type IncomingHitDetails = {
  projectile: AutoAttackProjectile;
  projectileSpeed: number; // shared combat coordinate units / second
  ownerMoveSpeed: number;
};

export type HitContext = {
  dodged_hit: boolean; // fresh, per-hit flag; never a creature-stat mutation
  projectileId: string;
  attacker: Creature;
  target: Creature;
  damages: HitDamage[];
  originalDamages: HitDamage[];
  totalOriginalDamage: number;
  stage: string;
  data: Record<string, unknown>;
};

export type HitResolution = {
  status: "hit" | "dodged" | "blocked" | "no-damage";
  damages: HitDamage[];
  totalDamage: number;
  shieldDamage: number;
  hpDamage: number;
  manaDamage: number; // damage prevented from reaching HP, NOT actual mana spent
  manaSpent: number; // actual resource loss after efficiency/cost modifiers
  absorbedDamage: number;
  reducedDamage: number;
  durabilityMitigated: number;
  resistanceMitigated: number;
  alignmentApplied: boolean;
  context: HitContext;
};

export function cloneDamages(damages: HitDamage[]): HitDamage[] {
  return damages.map((damage) => ({ ...damage }));
}

export function totalDamage(damages: HitDamage[]): number {
  return damages.reduce((sum, damage) => sum + Math.max(0, damage.amount), 0);
}
