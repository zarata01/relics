import type { Creature } from "@/lib/creature";
import type { CastLineage } from "@/lib/structuredRelicTypes";
export type ManaGainContext = { reason?: "regen" | "nonRegen"; sourceId?: string; lineage?: CastLineage };
export type ManaGainEvent = { creature: Creature; offered: number; gained: number; overflow: number; before: number; after: number; maximum: number; reason: "regen" | "nonRegen"; sourceId?: string; lineage?: CastLineage };
export type HpLossContext = { reason?: "damage" | "cost" | "effect"; sourceId?: string; lineage?: CastLineage };
export type HpLossEvent = { creature: Creature; amount: number; before: number; after: number; maximum: number; reason: "damage" | "cost" | "effect"; sourceId?: string; lineage?: CastLineage };
export type ShieldPointsLossEvent = { creature: Creature; amount: number; before: number; after: number;
 reason: "damage" | "effect"; sourceId?: string; lineage?: CastLineage };
const shieldPointsListeners = new Set<(event: Readonly<ShieldPointsLossEvent>) => void>();
export function subscribeShieldPointsLost(listener: (event: Readonly<ShieldPointsLossEvent>) => void) {
 shieldPointsListeners.add(listener); return () => { shieldPointsListeners.delete(listener); };
}
export function emitShieldPointsLost(event: ShieldPointsLossEvent) {
 if(event.amount<=0)return;
 Object.freeze(event); for(const listener of shieldPointsListeners)listener(event);
}
const manaListeners = new Set<(event: Readonly<ManaGainEvent>) => void>();
const hpListeners = new Set<(event: Readonly<HpLossEvent>) => void>();
export function subscribeManaGain(listener: (event: Readonly<ManaGainEvent>) => void) { manaListeners.add(listener); return () => { manaListeners.delete(listener); }; }
export function subscribeHpLoss(listener: (event: Readonly<HpLossEvent>) => void) { hpListeners.add(listener); return () => { hpListeners.delete(listener); }; }
export function emitManaGain(event: ManaGainEvent) { Object.freeze(event); for (const listener of manaListeners) listener(event); }
export function emitHpLoss(event: HpLossEvent) { Object.freeze(event); for (const listener of hpListeners) listener(event); }
