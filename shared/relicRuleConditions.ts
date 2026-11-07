/** Data-only vocabulary. Runtime readers and player formatters consume these shapes. */
import type { DamageAmountSelector, DamagePredicate } from "./relicDamageConditions";
export const RULE_COMPARISON_OPERATORS = ["lt", "lte", "gt", "gte", "eq", "ne", "includes", "in"] as const;
export const RULE_CALCULATIONS = ["add", "subtract", "multiply", "divide", "min", "max", "modulo"] as const;
export const RULE_ROUNDINGS = ["floor", "ceil", "round", "abs"] as const;
export const RESOURCE_RULE_POOLS = ["hp", "mana", "shield", "spellShields", "absorbedPower"] as const;
export const RESOURCE_RULE_MEASURES = ["current", "maximum", "missing", "percent", "missingPercent"] as const;
export type CreatureRuleScope = "caster" | "target";
export type RuleResource = { scope: CreatureRuleScope; pool: typeof RESOURCE_RULE_POOLS[number]; element?: string; measure: typeof RESOURCE_RULE_MEASURES[number] };
export type RuleValue = number | string | boolean | { damageAmount: DamageAmountSelector }
  | { scope: CreatureRuleScope | "event"; path: string } | { levels: number[] }
  | { resource: RuleResource } | { counter: { scope: CreatureRuleScope; id: string } }
  | { stacks: { scope: CreatureRuleScope; id: string; relicId?: string } }
  | { percent: { value: RuleValue; of: RuleValue } }
  | { round: typeof RULE_ROUNDINGS[number]; value: RuleValue }
  | { list: RuleValue[] }
  | { calc: typeof RULE_CALCULATIONS[number]; values: RuleValue[] };
export type CombatRule = { damage: DamagePredicate } | { all: CombatRule[] } | { any: CombatRule[] }
  | { not: CombatRule } | { exists: RuleValue }
  | { left: RuleValue; op: typeof RULE_COMPARISON_OPERATORS[number]; right: RuleValue };
/** Separate budgets for each synchronous eligibility check; no persistent history. */
export const RULE_MAX_DEPTH = 32;
export const RULE_MAX_NODES = 1024;
