import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";
import type { Relic } from "@/lib/relicTypes";
export type RelicProcEvent = { id: string; creature: Creature; relic: Relic };
const listeners = new Set<(event: RelicProcEvent) => void>();
export function subscribeRelicProcs(listener: (event: RelicProcEvent) => void) {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
export function emitRelicProc(creature: Creature, relic: Relic) {
  const event = { id: `${gameClock.wallNow()}-${Math.random()}`, creature, relic };
  listeners.forEach(listener => listener(event));
}
