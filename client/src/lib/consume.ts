import { spendManaDetailed } from "@/lib/manaSpending";
import type { Creature } from "@/lib/creature";

export type ConsumableResource = "mana";

export type ConsumptionResult = {
  success: boolean;
  resource: ConsumableResource;
  requested: number;
  consumed: number;
  remaining: number;
};

/** Shared resource-consumption layer used by spells and future mechanics. */
export function consumeResource(creature: Creature, resource: ConsumableResource, amount: number): ConsumptionResult {
  const requested = Math.max(0, amount);
  if (resource === "mana") {
    const payment = spendManaDetailed(creature,requested);
    const consumed = payment.consumed;
    return {
      success: payment.success,
      resource,
      requested,
      consumed,
      remaining: creature.stats.currentMana,
    };
  }
  return { success: false, resource, requested, consumed: 0, remaining: 0 };
}

export function consumeMana(creature: Creature, amount: number) {
  return consumeResource(creature, "mana", amount);
}
