import config from "@/config/damage.json";
import type { HitContext } from "./types";

/** Placeholder post-damage alignment hook. Mechanics can supply a chance later without changing the pipeline. */
export function alignmentLayer(context: HitContext, chancePercent = config.alignmentChanceDefaultPercent) {
  const chance = Math.max(0, Math.min(100, chancePercent));
  const applied = context.target.isAlive() && chance > 0 && Math.random() * 100 < chance;
  return {
    context: { ...context, stage: "alignment", data: { ...context.data, alignmentChance: chance, alignmentApplied: applied } },
    applied,
  };
}
