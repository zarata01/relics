import type { HitContext } from "./types";

export function blockLayer(context: HitContext) {
  const chance = (context.data.canBlock === false || context.data.isDamageOverTime || context.data.frozenAtHitStart) ? 0 : Math.max(0, Math.min(100, Number(context.data.effectiveBlockChance??context.target.stats.blockChance)));
  const blocked = chance > 0 && Math.random() * 100 < chance;
  const next: HitContext = {
    ...context,
    stage: "block",
    data: { ...context.data, blockChance: chance, blocked },
  };
  return { context: next, blocked };
}
