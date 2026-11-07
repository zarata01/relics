import type { Creature } from "@/lib/creature";
import type { CastLineage } from "@/lib/structuredRelicTypes";

/** Apply lifesteal only to damage dealt by an auto-attack projectile. */
export function applyAutoAttackLifesteal(attacker: Creature, damageDealt: number, lineage?: CastLineage) {
  if (damageDealt <= 0 || attacker.stats.lifesteal <= 0 || !attacker.isAlive()) return 0;
  return attacker.gainHealth(damageDealt * (attacker.stats.lifesteal / 100), { reason: "lifesteal", lineage });
}

/** Omnivamp accepts all actually dealt damage, including spell/ailment damage.
 * Uses the same shield/mana/HP accounting as lifesteal; never overkill damage. */
export function applyOmnivamp(attacker: Creature, damageDealt: number, lineage?: CastLineage) {
  if (damageDealt <= 0 || !Number.isFinite(damageDealt) || !attacker.isAlive()) return 0;
  const percent = Math.max(0, Number(attacker.stats.omnivamp) || 0);
  return percent > 0 ? attacker.gainHealth(damageDealt * percent / 100, { reason: "omnivamp", lineage }) : 0;
}
