import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
const listeners = new Set<(projectile: AutoAttackProjectile) => void>();
export function subscribeProjectileLaunch(listener: (projectile: AutoAttackProjectile) => void) {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
/** Renderer-owned hint only. Never feeds relics, counters, casts or damage. */
export function presentProjectileLaunch(projectile: AutoAttackProjectile) {
  for (const listener of listeners) { try { listener(projectile); } catch { /* Cosmetic observer only. */ } }
}
