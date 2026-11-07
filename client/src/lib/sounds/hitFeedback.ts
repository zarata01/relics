import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { getResolvedHitFeedback, HIT_FEEDBACK } from "@/lib/hitFeedback";
import { playTakeHitSound } from "./takeHit";
import { playShieldHitSound } from "./shieldHit";
import { playTakeDamageSound } from "./takeDamage";

const lastTarget = new WeakMap<Creature, number>();
let windowAt = -Infinity, windowCount = 0;
/** One bounded sound mix per completed real hit, never per element/projectile frame. */
export function playResolvedHitSound(projectile: AutoAttackProjectile, result: HitResolution) {
  if (gameClock.isPaused() || projectile.hitCategory === "damageOverTime" || result.status === "dodged") return;
  const now = gameClock.now(), target = result.context.target;
  if (now - (lastTarget.get(target) ?? -Infinity) < HIT_FEEDBACK.soundGapMs) return;
  if (now - windowAt >= 100) { windowAt = now; windowCount = 0; }
  if (windowCount >= HIT_FEEDBACK.soundsPer100Ms) return;
  lastTarget.set(target, now); windowCount++;
  const feedback = getResolvedHitFeedback(projectile, result);
  const guarded = result.status !== "hit";
  playTakeHitSound(feedback.elements[0].element, feedback.intensity, guarded);
  // Existing shield/HP layers live here now, not again inside applyDamage.
  if (result.shieldDamage > 0 || result.context.data.spellCountered === true) playShieldHitSound();
  if (result.hpDamage > 0) playTakeDamageSound(result.hpDamage);
}
