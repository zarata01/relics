import type { Creature } from "@/lib/creature";
import type { AddFlatStatState } from "./types";

/** Reverse exactly the same modifier type used when the effect was equipped. */
export function addFlatStatOnDelete(creature: Creature, stat: string, state: AddFlatStatState) {
  creature.changeStat(stat, -state.applied);
}
