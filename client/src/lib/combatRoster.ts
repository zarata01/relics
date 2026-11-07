/** Adapter-owned live roster/geometry, shared by recipient actions without DOM access.
 * Weak ownership; binding cleanup cannot delete a newer room binding. */
import type { Creature } from "@/lib/creature";
export type CombatRoster = { creatures: () => readonly Creature[];
 position: (c: Creature) => {x:number;y:number} | undefined; unitsPerMeter: number };
const rosters = new WeakMap<Creature, CombatRoster>();
export function bindCombatRoster(c: Creature, roster: CombatRoster) {
 rosters.set(c,roster);
 return () => { if(rosters.get(c)===roster)rosters.delete(c); };
}
export function getCombatRoster(c: Creature) { return rosters.get(c); }
