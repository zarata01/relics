import type { Creature } from "@/lib/creature";
import type { CastLineage } from "@/lib/structuredRelicTypes";

export type HealingReason = "maxHp" | "generic" | "regen" | "lifesteal" | "omnivamp" | "spell" | "relic";
export type HealingContext = { source?: Creature; reason?: HealingReason; sourceId?: string; lineage?: CastLineage };
/** A receipt of one finite positive healing offer, including suppressed offers. */
export type HealingEvent = {
  creature: Creature; source: Creature; requested: number; received: number; effective: number;
  healing: number; overheal: number;
  healingAllowed: boolean; suppressedHealing: number; potentialOverheal: number; hpBefore: number; hpAfter: number; maxHp: number;
  reason: HealingReason; sourceId?: string; lineage?: CastLineage; now: number;
};
/** Explain a real spell offer that restored no HP, without calling it a heal. */
export function getSpellHealingFeedback(event: HealingEvent): string | undefined {
  if (event.reason !== "spell" || event.healing > 0) return undefined;
  if (!event.healingAllowed) return "Healing blocked";
  if (event.effective <= 0) return "Healing absorbed";
  if (event.hpBefore >= event.maxHp) return "HP full";
  return "No HP restored";
}
const origins = new WeakMap<Creature, HealingContext>();
const listeners = new Set<(event: HealingEvent) => void>();
export function subscribeHealing(listener: (event: HealingEvent) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function getHealingContext(creature: Creature, explicit: HealingContext = {}): HealingContext {
  return { ...origins.get(creature), ...explicit };
}
/** Always restores a nested origin, even if an action throws. */
export function withHealingContext<T>(creature: Creature, context: HealingContext, fn: () => T): T {
  const previous = origins.get(creature);
  origins.set(creature, { ...previous, ...context });
  try { return fn(); }
  finally { if (previous) origins.set(creature, previous); else origins.delete(creature); }
}
export function emitHealing(event: HealingEvent) {
  Object.freeze(event);
  for (const listener of listeners) listener(event);
}