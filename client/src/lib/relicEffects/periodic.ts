import type { RelicEffect } from "@/lib/relicTypes";
import type { Creature } from "@/lib/creature";
import { executeAct } from "./acts";
import type { ActiveRelicEffectState } from "./runtime";

export const DEFAULT_PERIODIC_INTERVAL_MS = 1000;
export const CONDITIONAL_STAT_INTERVAL_MS = 100;

export function calculatePeriodicRelicValue(creature: Creature, entry: ActiveRelicEffectState, level = 1) {
  const result = executeAct({ creature, effect: entry.effect, level, relicId: entry.relicId, trigger: "periodically", previousDynamicValue: 0 });
  return typeof result === "number" && Number.isFinite(result) ? result : 0;
}

export function periodicModifierStat(effect:RelicEffect) {
  return effect.act === "addFlatStat" ? effect.parameters.stat ?? effect.parameters.statGiven ?? "" : effect.parameters.statGiven ?? "";
}

export function applyPeriodicRelicValue(creature: Creature, entry: ActiveRelicEffectState, next: number) {
  // Publish ownership before a max-HP heal can synchronously refresh effects.
  entry.periodicState = { lastApplied: next };
  if (next) creature.changeStat(periodicModifierStat(entry.effect), next);
}

/** Remove, calculate from the cleaned source, then apply exactly ONE contribution. */
export function updatePeriodicRelicEffect(creature: Creature, entry: ActiveRelicEffectState, level = 1) {
  if (entry.effect.trigger !== "periodically") return;
  creature.withDeferredAbsorptionRecalculation(() => {
    removePeriodicRelicEffect(creature, entry);
    applyPeriodicRelicValue(creature, entry, calculatePeriodicRelicValue(creature, entry, level));
  });
}

export function removePeriodicRelicEffect(creature: Creature, entry: ActiveRelicEffectState) {
  const previous = entry.periodicState?.lastApplied ?? 0;
  // Clear tracking immediately, so an interrupted recalculation cannot subtract twice.
  entry.periodicState = { lastApplied: 0 };
  if (previous) creature.changeStat(periodicModifierStat(entry.effect), -previous);
}

export function isPeriodicEffect(effect: RelicEffect) {
  return effect.trigger === "periodically";
}
