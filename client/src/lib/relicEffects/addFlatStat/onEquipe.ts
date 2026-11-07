import type { Creature } from "@/lib/creature";
import type { AddFlatStatPayload, AddFlatStatState } from "./types";

/** Equip handler for addFlatStat. The stat name determines flat vs percent. */
export function addFlatStatOnEquipe(creature: Creature, payload: AddFlatStatPayload): AddFlatStatState {
  creature.ChangeStat(payload.stat, payload.amount);
  return { applied: payload.amount, stat: payload.stat };
}
