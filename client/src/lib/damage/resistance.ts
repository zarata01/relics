import config from "@/config/damage.json";
import type { HitContext, HitDamage } from "./types";

/** Cap protection only; finite negative resistance has no lower gameplay cap. */
export function effectiveResistancePercent(resistance: number, increasedResistance = 0) {
  const total = (Number.isFinite(resistance) ? resistance : 0)
    + (Number.isFinite(increasedResistance) ? increasedResistance : 0);
  return Math.min(config.maxEffectiveResistancePercent, total);
}
export function resistanceLayer(context: HitContext) {
  let mitigated = 0, amplified = 0;
  const damages: HitDamage[] = context.damages.map((incoming) => {
    if (incoming.damageType === "true") return { ...incoming };
    const stat = context.target.getElement(incoming.element);
    const effective = effectiveResistancePercent(stat.resistance, stat.increasedResistance);
    const after = Math.max(0, incoming.amount * (1 - effective / 100));
    // Keep reductions and extra damage distinct instead of reporting negative mitigation.
    mitigated += Math.max(0, incoming.amount - after);
    amplified += Math.max(0, after - incoming.amount);
    return { ...incoming, amount: after };
  });
  return {
    context: { ...context, damages, stage: "resistance", data: { ...context.data,
      resistanceMitigated: mitigated, resistanceAmplified: amplified } },
    mitigated, amplified,
  };
}
