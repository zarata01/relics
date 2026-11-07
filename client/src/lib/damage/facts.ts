import type { DamageFacts, DamageMetric, DamagePart } from "@shared/relicDamageConditions";
import type { HitContext, HitDamage } from "./types";
/** Receipt-only snapshots; never change damage or resource application. */
export function damagePart(component: HitDamage, amount = component.amount): DamagePart {
  return {element: component.element, nature: component.damageType === "true" ? "true" : "normal", amount: Number.isFinite(amount) ? Math.max(0, amount) : 0};
}
export function withDamageMetrics(context: HitContext, metrics: Partial<Record<DamageMetric, readonly DamagePart[]>>): HitContext {
  const previous = context.data.damageFacts as DamageFacts | undefined;
  return {...context, data: {...context.data, damageFacts: {metrics: {...previous?.metrics, ...metrics}} satisfies DamageFacts}};
}
export function withDamageMetric(context: HitContext, metric: DamageMetric, values: readonly DamagePart[]): HitContext {
  return withDamageMetrics(context, {[metric]: values.map(p => ({...p}))});
}
export function withDamageSnapshot(context: HitContext, metric: DamageMetric): HitContext {
  return withDamageMetric(context, metric, context.damages.map(d => damagePart(d)));
}
export function withDamageDifference(before: HitContext, after: HitContext, metric: DamageMetric, increase = false): HitContext {
  return withDamageMetric(after, metric, before.damages.map((d, i) => damagePart(d, increase ? (after.damages[i]?.amount ?? 0) - d.amount : d.amount - (after.damages[i]?.amount ?? 0))));
}
