import type { HitContext, HitDamage } from "./types";

/** Absorption mitigates the hit independently of stored-power capacity.
 * Apply percentage first, then flat absorption to the remaining damage.
 * Only the power gained is capped; a full bar never cancels damage mitigation.
 */
export function absorbLayer(context: HitContext) {
  const remaining: HitDamage[] = [];
  let absorbedTotal = 0;
  let storedTotal = 0;
  const absorbedByElement: Record<string, number> = {};
  const storedByElement: Record<string, number> = {};
  for (const incoming of context.damages) {
    const amount = Number.isFinite(incoming.amount) ? Math.max(0, incoming.amount) : 0;
    if (incoming.damageType === "true") { remaining.push({ ...incoming, amount }); continue; }
    const stat = context.target.getElement(incoming.element);
    const percent = Number.isFinite(stat.absorbPercent) ? Math.max(0, Math.min(100, stat.absorbPercent)) : 0;
    const flat = Number.isFinite(stat.absorbFlat) ? Math.max(0, stat.absorbFlat) : 0;

    const percentAbsorbed = amount * percent / 100;
    const afterPercent = Math.max(0, amount - percentAbsorbed);
    const flatAbsorbed = Math.min(flat, afterPercent);
    const absorbed = percentAbsorbed + flatAbsorbed;
    const damageLeft = Math.max(0, afterPercent - flatAbsorbed);

    // Creature.absorb returns the power accepted by the storage cap, NOT the
    // damage mitigated. Never use that return value to subtract incoming damage.
    const stored = context.target.absorb(absorbed, incoming.element);
    absorbedTotal += absorbed;
    storedTotal += stored;
    absorbedByElement[incoming.element] = (absorbedByElement[incoming.element] ?? 0) + absorbed;
    storedByElement[incoming.element] = (storedByElement[incoming.element] ?? 0) + stored;
    remaining.push({ ...incoming, amount: damageLeft });
  }
  return {
    context: {
      ...context, damages: remaining, stage: "absorb",
      data: { ...context.data, absorbedDamage: absorbedTotal, absorbedByElement, storedAbsorbedPower: storedTotal, storedAbsorbedPowerByElement: storedByElement },
    },
    absorbed: absorbedTotal,
  };
}
