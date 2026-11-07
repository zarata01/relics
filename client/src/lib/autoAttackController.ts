import { canPerformDeliberateAction } from "@/lib/coldEffects";
import type { Creature } from "@/lib/creature";
import { getAutoAttackCooldownMs, createAutoAttackProjectile, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";

export function canAutoAttack(now: number, nextReadyAt: number, creature: Creature) {
  return canPerformDeliberateAction(creature) && now >= nextReadyAt;
}

export function getNextAutoAttackTime(now: number, creature: Creature) {
  return now + getAutoAttackCooldownMs(creature);
}

export function launchAutoAttack(creature: Creature, target: Creature, aimPoint?: {x:number;y:number}): AutoAttackProjectile | null {
  if (!canPerformDeliberateAction(creature)) return null;
  creature.recordAutoAttack(target);
  return createAutoAttackProjectile(creature, target, aimPoint);
}
