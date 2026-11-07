import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
type Listener = (packet: AutoAttackProjectile, target: AutoAttackProjectile["target"], result: HitResolution, point?: {x:number;y:number}) => void;
const listeners = new Set<Listener>();
export function subscribeSpellImpacts(listener: Listener) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function publishSpellImpact(...args: Parameters<Listener>) { for (const listener of listeners) listener(...args); }
