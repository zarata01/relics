import type { HitContext } from "./types";

export function dodgeLayer(context: HitContext) {
  const chance = (context.data.canDodge === false || context.data.isDamageOverTime || context.data.frozenAtHitStart) ? 0 : Math.max(0, Math.min(100,Number(context.data.effectiveDodgeChance??context.target.stats.dodgeChance)));
  const forced = context.data.canDodge !== false && !context.data.frozenAtHitStart && context.dodged_hit === true;
  const dodged = forced || (chance > 0 && Math.random() * 100 < chance);
  const next: HitContext = {
    ...context,
    stage: "dodge",
    dodged_hit: dodged,
    data: { ...context.data, dodgeChance: chance, dodged, dodged_hit: dodged, forcedDodge: forced },
  };
  return { context: next, dodged };
}
