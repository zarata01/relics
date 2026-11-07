import { recordShieldEnd } from "@/lib/shieldEvents";
import { isInvulnerable } from "@/lib/battleProtection";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { Creature } from "@/lib/creature";
/** One charge counters one offensive spell instance, not damage or an auto.
 * DOT ticks are the continuation of a previously applied ailment, not new spells.
 * The shared token kills delayed hits, return phases and remaining AOE/aura hits. */
export function counterIncomingSpell(projectile: AutoAttackProjectile, target: Creature) {
  if (projectile.hitPolicy?.canCounterSpell === false || projectile.kind !== "spell" || projectile.hitCategory === "damageOverTime"
    || projectile.spellLifetime?.cancelled || !Number.isFinite(target.stats.currentSpellShields) || target.stats.currentSpellShields < 1) return false;
  if (!isInvulnerable(target)) {target.stats.currentSpellShields = Math.max(0, target.stats.currentSpellShields - 1);recordShieldEnd({creature:target,id:crypto.randomUUID(),type:"spell",reason:"damage",amount:1});}
  projectile.spellLifetime ??= { cancelled: false };
  projectile.spellLifetime.cancelled = true;
  return true;
}
