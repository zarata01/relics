import { damagePart, withDamageMetrics } from "./facts";
import type { DamagePart } from "@shared/relicDamageConditions";
import type { HitContext, HitDamage } from "./types";

export function reduceLayer(context: HitContext) {
  let reducedTotal = 0;
  const percentParts: DamagePart[] = [], flatParts: DamagePart[] = [];
  const damages: HitDamage[] = context.damages.map((incoming) => {
    if (incoming.damageType === "true") return { ...incoming };
    const stat = context.target.getElement(incoming.element);
    const percent = Math.max(0, stat.reducePercentDamage);
    const afterPercent = Math.max(0, incoming.amount * (1 - percent / 100));
    const afterFlat = Math.max(0, afterPercent - Math.max(0, stat.reduceFlatDamage));
    percentParts.push(damagePart(incoming, incoming.amount - afterPercent));
    flatParts.push(damagePart(incoming, afterPercent - afterFlat));
    reducedTotal += incoming.amount - afterFlat;
    return { ...incoming, amount: afterFlat };
  });

  return {
    context: withDamageMetrics({ ...context, damages, stage: "reduce", data: { ...context.data, reducedDamage: reducedTotal } }, {percentReducedDamage:percentParts,flatReducedDamage:flatParts}),
    reduced: reducedTotal,
  };
}
