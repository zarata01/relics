/** Data-only, per-resolution damage condition vocabulary. Never imports gameplay. */
import { compareFiniteNumbers, type NumericComparisonOperator } from "./relicBattleCapabilities";
export const DAMAGE_METRICS = ["incomingDamage", "actualResourceDamage", "hitDamage", "damageDealt", "damageTaken", "hpDamage", "shieldDamage", "absorbedDamage", "storedAbsorbedPower", "reducedDamage", "flatReducedDamage", "percentReducedDamage", "durabilityMitigated", "resistanceMitigated", "resistanceAmplified", "manaDamage"] as const;
export const DAMAGE_ELEMENTS = ["any", "physical", "fire", "cold", "light"] as const;
export const DAMAGE_NATURES = ["any", "normal", "true"] as const;
export type DamageMetric = typeof DAMAGE_METRICS[number];
export type DamageSelection = { element: typeof DAMAGE_ELEMENTS[number]; nature: typeof DAMAGE_NATURES[number] };
export type DamagePart = { element: string; nature: "normal" | "true"; amount: number };
export type DamageFacts = { metrics: Partial<Record<DamageMetric, readonly DamagePart[]>> };
export type DamageAmountSelector = { metric: DamageMetric; selection: DamageSelection };
export type DamageThreshold = { kind: "flat"; value: number | number[] } | { kind: "percent"; value: number | number[]; of: DamageAmountSelector | { stat: "ownerMaxHp" | "targetMaxHp" } };
export type DamagePredicate = { kind: "composition"; metric: "incomingDamage" | "hitDamage"; selection: DamageSelection; mode: "contains" | "only" } |
  { kind: "compare"; amount: DamageAmountSelector; op: NumericComparisonOperator; threshold: DamageThreshold };
function parts(facts: DamageFacts | undefined, metric: DamageMetric) {
  const values = facts?.metrics?.[metric];
  return Array.isArray(values) && values.every(p => p && typeof p.element === "string" && ["normal", "true"].includes(p.nature) && Number.isFinite(p.amount) && p.amount >= 0) ? values : undefined;
}
function matches(part: DamagePart, selection: DamageSelection) {
  return (selection.element === "any" || part.element === selection.element) && (selection.nature === "any" || part.nature === selection.nature);
}
/** Missing phase is unavailable, not zero. A present phase with no matching component is zero. */
export function readDamageAmount(facts: DamageFacts | undefined, selector: DamageAmountSelector): number | undefined {
  const values = parts(facts, selector.metric);
  if (!values) return undefined;
  const total = values.reduce((sum, part) => sum + (matches(part, selector.selection) ? part.amount : 0), 0);
  return Number.isFinite(total) ? total : undefined;
}
export function evaluateDamagePredicate(predicate: DamagePredicate, facts: DamageFacts | undefined, level: number, ownerMaxHp?: number, targetMaxHp?: number): boolean | undefined {
  if (predicate.kind === "composition") {
    const values = parts(facts, predicate.metric);
    if (!values) return undefined;
    const positive = values.filter(p => p.amount > 0);
    return positive.length > 0 && (predicate.mode === "only" ? positive.every(p => matches(p, predicate.selection)) : positive.some(p => matches(p, predicate.selection)));
  }
  const amount = readDamageAmount(facts, predicate.amount);
  const values = predicate.threshold.value;
  const rank = Array.isArray(values) ? values[Math.max(0, Math.min(values.length - 1, Math.floor(level) - 1))] : values;
  if (amount === undefined || !Number.isFinite(rank) || rank < 0) return undefined;
  let threshold = rank;
  if (predicate.threshold.kind === "percent") {
    const of = predicate.threshold.of;
    const reference = "stat" in of ? of.stat === "ownerMaxHp" ? ownerMaxHp : targetMaxHp : readDamageAmount(facts, of);
    // A zero denominator is undefined: do not manufacture a 0% success.
    if (reference === undefined || !Number.isFinite(reference) || reference <= 0) return undefined;
    threshold = reference * rank / 100;
  }
  return Number.isFinite(threshold) ? compareFiniteNumbers(amount, predicate.op, threshold) : undefined;
}
