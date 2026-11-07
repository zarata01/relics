import type { Creature } from "@/lib/creature";
import type { GainFlatAmountStatPayload, GainFlatAmountResult } from "./types";

/**
 * onAutoAttack handler for gainFlatAmountStat.
 * Resource-like stats use their Creature gain functions; persistent stats use
 * ChangeStat so flat and Increased* modifiers follow the central stat system.
 */
export function gainFlatAmountStatOnAutoAttack(
  creature: Creature,
  payload: GainFlatAmountStatPayload,
): GainFlatAmountResult {
  const amount = Math.max(0, Number(payload.amount) || 0);
  const stat = payload.stat;

  if (stat === "hp" || stat === "health" || stat === "currentHp") {
    return { stat, amount, applied: creature.gainHealth(amount) };
  }
  if (stat === "mana" || stat === "currentMana") {
    return { stat, amount, applied: creature.gainMana(amount) };
  }
  if (stat === "shield" || stat === "currentShield") {
    return { stat, amount, applied: creature.gainShield(amount) };
  }
  if (stat === "spellShields" || stat === "currentSpellShields") {
    return { stat, amount, applied: creature.gainSpellShields(amount) };
  }

  creature.ChangeStat(stat, amount);
  return { stat, amount, applied: amount };
}
