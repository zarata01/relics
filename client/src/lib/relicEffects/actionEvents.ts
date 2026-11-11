import type { Creature } from "@/lib/creature";
import type { Relic } from "@/lib/relicTypes";
import type { ActResult } from "./acts";
import type { ReduceCooldownResult } from "./reduceCooldown";

/**
 * Delivers an executed direct-action result to the active combat host.
 * The effect runtime owns deciding when an act runs; RoomPage/TestArea own
 * their local spell-cooldown stores and therefore consume cooldown directives.
 */
export type RelicActionEvent = { creature: Creature; relic: Relic; result: ActResult };
const listeners = new Set<(event: RelicActionEvent) => void>();

export function subscribeRelicActionResults(listener: (event: RelicActionEvent) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function emitRelicActionResult(creature: Creature, relic: Relic, result: ActResult) {
  listeners.forEach(listener => listener({ creature, relic, result }));
}

export function isReduceCooldownAction(result: ActResult): result is ReduceCooldownResult {
  return !!result && typeof result === "object" && "kind" in result && result.kind === "reduceCooldown";
}
