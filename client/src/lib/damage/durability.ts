import config from "@/config/damage.json";
import type { HitContext, HitDamage } from "./types";

export function durabilityLayer(context: HitContext) {
  const effective = Math.min(config.maxEffectiveDurabilityPercent, Math.max(0, context.target.stats.durability));
  let mitigated = 0;
  const damages: HitDamage[] = context.damages.map((incoming) => {
    if (incoming.damageType === "true") return { ...incoming };
    const after = Math.max(0, incoming.amount * (1 - effective / 100));
    mitigated += incoming.amount - after;
    return { ...incoming, amount: after };
  });
  return {
    context: { ...context, damages, stage: "durability", data: { ...context.data, effectiveDurability: effective, durabilityMitigated: mitigated } },
    mitigated,
  };
}
