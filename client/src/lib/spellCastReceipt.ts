import type { Creature } from "@/lib/creature";

/** Where the original spell action came from. Echoes retain this origin. */
export type SpellCastOrigin = "ordinary" | "relic";
export type CastManaSnapshot = Readonly<{ mana: number; maxMana: number }>;
/** One successful cast action, never one projectile/hit or aura pulse.
 * Payments are retained independently of any synchronous refunds or gains. */
export type SpellCastReceipt = Readonly<{
  id: string; spellId: string; origin: SpellCastOrigin; isEcho: boolean; now: number;
  beforePayment: CastManaSnapshot; paid: Readonly<Record<string, number>>;
}>;
let nextCastId = 0;
export function snapshotCastMana(caster: Creature): CastManaSnapshot {
  return Object.freeze({ mana: caster.stats.currentMana, maxMana: caster.stats.maxMana });
}
export function createSpellCastReceipt(spellId: string, origin: SpellCastOrigin,
  beforePayment: CastManaSnapshot, paid: Record<string, number>, now: number, isEcho = false): SpellCastReceipt {
  const payments = Object.fromEntries(Object.entries(paid)
    .filter(([, amount]) => Number.isFinite(amount) && amount >= 0));
  return Object.freeze({ id: `cast-${++nextCastId}`, spellId, origin, isEcho, now,
    beforePayment: Object.freeze({ ...beforePayment }), paid: Object.freeze(payments) });
}
/** Flat facts survive existing scalar-only queued-spell transport; the nested
 * typed receipt stays local to this successful-cast dispatch, not in saves. */
export function spellCastFacts(receipt: SpellCastReceipt): Record<string, number | string | boolean> {
  const { mana, maxMana } = receipt.beforePayment;
  return { castId: receipt.id, spellId: receipt.spellId, castOrigin: receipt.origin,
    relicSpell: receipt.origin === "relic", echo: receipt.isEcho,
    castManaBefore: mana, castMaxManaBefore: maxMana,
    ...(Number.isFinite(mana) && Number.isFinite(maxMana) && maxMana > 0
      ? { castManaPercentBefore: mana / maxMana * 100 } : {}),
    castManaPaid: receipt.paid.mana ?? 0,
    ...Object.fromEntries(Object.entries(receipt.paid).map(([resource, amount]) => [`castPaid:${resource}`, amount])) };
}
