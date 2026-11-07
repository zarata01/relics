/** Data-only capability contract shared by runtime, validation and printing.
 * These are committed events, not incoming interception. onDeath is a narrow
 * finalized lifecycle bridge: only immediate living-ally grants execute there. */
export const COMPLETED_BATTLE_TRIGGERS = [
  "onDeath", "onShieldPointsLost", "onSpellCast", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced",
  "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent",
  "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal", "onDodge", "onBlock", "onKill",
] as const;
export type CompletedBattleTrigger = typeof COMPLETED_BATTLE_TRIGGERS[number];
export const DEFENDER_BATTLE_TRIGGERS = ["onDodge", "onBlock", "onDamageAbsorbed", "onDamageReduced", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken"] as const;
export const RESOURCE_GAIN_STATS = {
  hp:"currentHp", health:"currentHp", currentHp:"currentHp", mana:"currentMana", currentMana:"currentMana",
  shield:"currentShield", currentShield:"currentShield", spellShields:"currentSpellShields", currentSpellShields:"currentSpellShields",
} as const;
export function isCompletedBattleTrigger(trigger: string): trigger is CompletedBattleTrigger {
  return (COMPLETED_BATTLE_TRIGGERS as readonly string[]).includes(trigger);
}
export function resourceGainStat(stat: string | undefined) {
  return stat && Object.prototype.hasOwnProperty.call(RESOURCE_GAIN_STATS,stat)
    ? RESOURCE_GAIN_STATS[stat as keyof typeof RESOURCE_GAIN_STATS] : undefined;
}
export function isCompletedResourceGain(effect: {trigger:string;act:string;parameters?:{stat?:string}}) {
  return effect.act === "gainFlatAmountStat" && isCompletedBattleTrigger(effect.trigger) && !!resourceGainStat(effect.parameters?.stat);
}
/** Self-pool restoration; capacities and healing stages remain Creature-owned. */
export const RESOURCE_ACTION_POOLS = ["health", "mana", "shield", "spellShields", "absorbedPower"] as const;
export type ResourceActionPool = typeof RESOURCE_ACTION_POOLS[number];
export const RESOURCE_FORMULA_EXTRA_TRIGGERS = ["onAutoAttack", "periodically"] as const;
export function isFormulaResourceTrigger(trigger: string) {
  return isCompletedBattleTrigger(trigger) || (RESOURCE_FORMULA_EXTRA_TRIGGERS as readonly string[]).includes(trigger);
}
export const NUMERIC_COMPARISON_OPERATORS = ["lt", "lte", "gt", "gte", "eq", "ne"] as const;
export type NumericComparisonOperator = typeof NUMERIC_COMPARISON_OPERATORS[number];
export const NUMERIC_COMPARISON_SYMBOLS: Record<NumericComparisonOperator,string> = {lt:"<",lte:"≤",gt:">",gte:"≥",eq:"=",ne:"≠"};
export function compareFiniteNumbers(left: number, operator: NumericComparisonOperator | undefined, right: number) {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
  return operator === "lt" ? left < right : operator === "lte" ? left <= right : operator === "gt" ? left > right
    : operator === "gte" ? left >= right : operator === "eq" ? left === right : operator === "ne" ? left !== right : false;
}
