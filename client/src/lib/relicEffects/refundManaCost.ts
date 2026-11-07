import type { Creature } from "@/lib/creature";
import type { SpellCastReceipt } from "@/lib/spellCastReceipt";

/** Each source reads the same immutable actual payment. No shared refund budget:
 * multiple sources may refund more than 100%, but normal mana capacity applies. */
export function refundManaCost(caster: Creature, receipt: SpellCastReceipt | undefined, percent: number): number {
  if (!receipt || receipt.origin === "echo" || !Number.isFinite(percent) || percent <= 0) return 0;
  const paid = receipt.paid.mana ?? 0;
  const amount = paid * percent / 100;
  return Number.isFinite(amount) && amount > 0 ? caster.gainMana(amount) : 0;
}
