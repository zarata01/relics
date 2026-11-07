import { getTemporaryShieldTotal } from "@/lib/temporaryShields";
import { readDamageAmount, evaluateDamagePredicate, type DamageFacts } from "@shared/relicDamageConditions";
import { RULE_MAX_DEPTH, RULE_MAX_NODES, type CombatRule, type RuleValue, type RuleResource } from "@shared/relicRuleConditions";
import { effectiveResistancePercent } from "@/lib/damage/resistance";
import { COUNTER_KEYS } from "@/lib/counters";
import { getCompletedStackCount } from "@/lib/relicStacking";
import type { Creature } from "@/lib/creature";
export type { CombatRule, RuleValue } from "@shared/relicRuleConditions";
export type RuleContext = { caster: Creature; target?: Creature; event?: Record<string, unknown>; level: number };
type Budget = { remaining: number; exhausted: boolean };
const budget = (): Budget => ({ remaining: RULE_MAX_NODES, exhausted: false });
function enter(b: Budget, depth: number) {
  if (depth > RULE_MAX_DEPTH || --b.remaining < 0) { b.exhausted = true; return false; }
  return true;
}
function finite(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
/** Own properties only. Missing, null and nonfinite observations are unavailable. */
function pathValue(source: unknown, path: string): unknown {
  if (!path || path.length > 256) return undefined;
  let node = source;
  for (const key of path.split(".")) {
    if (!key || ["__proto__", "prototype", "constructor"].includes(key) || !node || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, key)) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node == null || (typeof node === "number" && !Number.isFinite(node)) ? undefined : node;
}
function resourceValue(resource: RuleResource, context: RuleContext): number | undefined {
  const creature = context[resource.scope];
  if (!creature) return undefined;
  const paths = { hp: ["currentHp", "maxHp"], mana: ["currentMana", "maxMana"], shield: ["currentShield", "maxShield"], spellShields: ["currentSpellShields", "maxSpellShields"] };
  const pair = resource.pool === "absorbedPower"
    ? resource.element ? [`elements.${resource.element}.currentAbsorbedPower`, `elements.${resource.element}.maxAbsorbedPower`] : undefined
    : paths[resource.pool];
  if (!pair) return undefined;
  const current = pathValue(creature.stats, pair[0]), maximum = pathValue(creature.stats, pair[1]);
  if (resource.measure === "current") return finite(current) ? current : undefined;
  if (resource.measure === "maximum") return finite(maximum) ? maximum : undefined;
  if (!finite(current) || !finite(maximum) || maximum < 0) return undefined;
  const missing = Math.max(0, maximum - current);
  if (resource.measure === "missing") return finite(missing) ? missing : undefined;
  if (maximum <= 0) return undefined;
  const result = resource.measure === "percent" ? current / maximum * 100 : resource.measure === "missingPercent" ? missing / maximum * 100 : undefined;
  return finite(result) ? result : undefined;
}
function read(value: RuleValue, context: RuleContext, b: Budget, depth: number): unknown {
  if (!enter(b, depth)) return undefined;
  if (value == null) return undefined;
  if (typeof value !== "object") return typeof value === "number" && !Number.isFinite(value) ? undefined : value;
  if ("damageAmount" in value) return readDamageAmount(context.event?.damage as DamageFacts | undefined, value.damageAmount);
  if ("resource" in value) return resourceValue(value.resource, context);
  if ("counter" in value) {
    const owner = context[value.counter.scope];
    // Registered measurements only: unknown names are NOT synthetic zero counters.
    if (!owner || !(COUNTER_KEYS as readonly string[]).includes(value.counter.id)) return undefined;
    const result = owner.getCounter(value.counter.id);
    return finite(result) ? result : undefined;
  }
  if ("stacks" in value) {
    const owner = context[value.stacks.scope];
    return owner ? getCompletedStackCount(owner, value.stacks.id, value.stacks.relicId) : undefined;
  }
  if ("percent" in value) {
    const numerator = read(value.percent.value, context, b, depth + 1), denominator = read(value.percent.of, context, b, depth + 1);
    if (!finite(numerator) || !finite(denominator) || denominator <= 0) return undefined;
    const result = numerator / denominator * 100;
    return finite(result) ? result : undefined;
  }
  if ("round" in value) {
    const input = read(value.value, context, b, depth + 1);
    return finite(input) ? Math[value.round](input) : undefined;
  }
  if ("list" in value) {
    const values = value.list.map(v => read(v, context, b, depth + 1));
    return values.some(v => v === undefined) ? undefined : values;
  }
  if ("calc" in value) {
    const values = value.values.map(v => read(v, context, b, depth + 1));
    if (!values.length || !values.every(finite)) return undefined;
    const result = value.calc === "add" ? values.reduce((a,c) => a+c, 0)
      : value.calc === "multiply" ? values.reduce((a,c) => a*c, 1)
      : value.calc === "min" ? Math.min(...values) : value.calc === "max" ? Math.max(...values)
      : value.calc === "subtract" ? values.slice(1).reduce((a,c) => a-c, values[0])
      : value.calc === "divide" ? values.slice(1).reduce((a,c) => c === 0 ? NaN : a/c, values[0])
      : value.calc === "modulo" && values.length === 2 && values[1] !== 0 ? values[0] % values[1] : NaN;
    return finite(result) ? result : undefined;
  }
  if ("levels" in value) {
    if (!value.levels.length || !finite(context.level)) return undefined;
    const result = value.levels[Math.max(0, Math.min(value.levels.length - 1, Math.floor(context.level) - 1))];
    return finite(result) ? result : undefined;
  }
  if (!("scope" in value) || !["caster", "target", "event"].includes(value.scope) || typeof value.path !== "string") return undefined;
  if (value.scope !== "event" && value.path.startsWith("stacks.")) {
    const owner = context[value.scope];
    return owner ? getCompletedStackCount(owner, value.path.slice(7)) : undefined;
  }
  if (value.scope !== "event") {
    const owner=context[value.scope]; if(!owner)return undefined;
    if(value.path==="shielded")return owner.stats.currentShield>0 || getTemporaryShieldTotal(owner)>0 || owner.stats.currentSpellShields>=1 || Object.values(owner.stats.elements).some(e=>e.currentElementShield>0);
    if(value.path==="attackSpeedIncreasePercent")return (owner.baseStats.increasedAttackSpeed || 0)+(owner.statBonuses.percent.attackSpeed || 0);
    const resistance=value.path.match(/^elements\.([^.]+)\.(totalResistance|cappedResistance)$/);
    if(resistance){const e=owner.stats.elements[resistance[1]];return e?(resistance[2]==="totalResistance"?e.resistance+e.increasedResistance:effectiveResistancePercent(e.resistance,e.increasedResistance)):undefined;}
  }
  return pathValue(value.scope === "event" ? context.event : context[value.scope]?.stats, value.path);
}
export function readRuleValue(value: RuleValue, context: RuleContext): unknown {
  const b = budget(), result = read(value, context, b, 0);
  return b.exhausted ? undefined : result;
}
function comparable(value: unknown): value is number | string | boolean { return typeof value === "string" || typeof value === "boolean" || finite(value); }
/** Three outcomes internally. Only literal true authorizes an action. */
export function evaluateCombatRule(rule: CombatRule | undefined, context: RuleContext): boolean {
  const b = budget(), result = evaluate(rule, context, b, 0);
  return !b.exhausted && result === true;
}
function evaluate(rule: CombatRule | undefined, context: RuleContext, b: Budget, depth: number): boolean | undefined {
  if (!enter(b, depth)) return undefined;
  if (!rule) return true;
  if ("damage" in rule) return evaluateDamagePredicate(rule.damage, context.event?.damage as DamageFacts | undefined, context.level, context.caster.stats.maxHp, context.target?.stats.maxHp);
  if ("all" in rule || "any" in rule) {
    const all = "all" in rule;
    const results = ("all" in rule ? rule.all : rule.any).map(item => evaluate(item, context, b, depth + 1));
    if (all && results.includes(false)) return false;
    if (!all && results.includes(true)) return true;
    return results.includes(undefined) ? undefined : all;
  }
  if ("not" in rule) { const result = evaluate(rule.not, context, b, depth + 1); return result === undefined ? undefined : !result; }
  // Explicit availability checks are the only intentional way to test absent facts.
  if ("exists" in rule) return read(rule.exists, context, b, depth + 1) !== undefined;
  const a = read(rule.left, context, b, depth + 1), c = read(rule.right, context, b, depth + 1);
  if (a === undefined || c === undefined) return undefined;
  if (rule.op === "includes" || rule.op === "in") {
    const container = rule.op === "in" ? c : a, item = rule.op === "in" ? a : c;
    if (!comparable(item)) return undefined;
    if (Array.isArray(container)) return container.includes(item);
    return typeof container === "string" && typeof item === "string" ? container.includes(item) : undefined;
  }
  if (rule.op === "eq" || rule.op === "ne") return comparable(a) && comparable(c) ? rule.op === "eq" ? a === c : a !== c : undefined;
  if (!finite(a) || !finite(c)) return undefined;
  return rule.op === "lt" ? a < c : rule.op === "lte" ? a <= c : rule.op === "gt" ? a > c : rule.op === "gte" ? a >= c : undefined;
}
/** Diagnostic text only; player-facing rank-aware prose lives in descriptions/formatters. */
export function printCombatRule(rule: CombatRule): string { return JSON.stringify(rule); }
