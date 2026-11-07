import { getCompletedStackCount } from "@/lib/relicStacking";
import { resolveSpellEffectPower, resolveSupportSpellDuration } from "@/lib/spellCategories";
import { removeDamageStatus } from "@/lib/damageStatusSystem";
import { addTemporaryShield } from "@/lib/temporaryShields";
import { addElementalShield } from "@/lib/elementalShields";
import { evaluateCombatRule, type CombatRule } from "@/lib/combatRules";
import { withHealingContext, type HealingEvent } from "@/lib/healingEvents";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { SpellAmount } from "@/lib/relicSpellTypes";
import type { Creature } from "@/lib/creature";

export type SpellCondition = {
  type: "statIsLessThanNumber" | "statIsGreaterThanNumber";
  parameters: { stat: string; number: number };
  rules?: CombatRule;
};

export type SpellEffect = {
  act: "gainHealth" | "loseHealth" | "gainShield" | "gainTemporaryShield" | "gainElementShield" | "removeDamageStatus" | "gainMana" | "gainSpellShields" | "changeStat";
  values?: number[];
  /** Optional stat/event-scaled amount; legacy numeric arrays remain valid. */
  amount?: SpellAmount;
  condition?: SpellCondition | SpellCondition[];
  bonusEffectForCondition?: number[];
  parameters?: { stat?: string; element?: string; durationSeconds?: number; ailmentId?:string };
};

export type SpellConditionalBonus = {
  conditions: SpellCondition[];
  values: number[];
  description?: string;
};

export function getSpellLevelValue(values: number[] | undefined, level = 1) {
  const list = Array.isArray(values) && values.length ? values : [0];
  return list[Math.max(0, Math.min(list.length - 1, level - 1))];
}

export function getEffectiveCooldown(baseCooldown: number, abilityHaste: number) {
  return baseCooldown * (100 / (100 + Math.max(-90, Number.isFinite(abilityHaste)?abilityHaste:0)));
}

function readStat(creature: Creature, stat: string) {
  if (stat.startsWith("stacks.")) return getCompletedStackCount(creature,stat.slice(7));
  if (stat === "currentHpPercentage") return (creature.stats.currentHp / Math.max(1, creature.stats.maxHp)) * 100;
  if (stat === "currentManaPercentage") return (creature.stats.currentMana / Math.max(1, creature.stats.maxMana)) * 100;
  return Number(stat.split(".").reduce((obj: any, key) => obj?.[key], creature.stats) ?? 0);
}

export function checkSpellCondition(creature: Creature, condition?: SpellCondition | SpellCondition[]) {
  if (!condition) return true;
  const conditions = Array.isArray(condition) ? condition : [condition];
  return conditions.every((entry) => {
    if (entry.rules) return evaluateCombatRule(entry.rules, { caster: creature, level: 1 });
    const value = readStat(creature, entry.parameters.stat);
    if (entry.type === "statIsLessThanNumber") return value < entry.parameters.number;
    if (entry.type === "statIsGreaterThanNumber") return value > entry.parameters.number;
    return false;
  });
}

export function resolveSpellEffectValue(creature: Creature, effect: SpellEffect, level = 1) {
  const base = getSpellLevelValue(effect.values, level);
  const bonus = getSpellLevelValue(effect.bonusEffectForCondition, level);
  return base + (effect.condition && checkSpellCondition(creature, effect.condition) ? bonus : 0);
}

export function resolveConditionalBonus(creature: Creature, bonus: SpellConditionalBonus, level = 1) {
  return checkSpellCondition(creature, bonus.conditions) ? getSpellLevelValue(bonus.values, level) : 0;
}

export function getTotalBonusFlatDamage(creature: Creature) {
  return Object.values(creature.stats.elements).reduce((sum, element) => sum + Math.max(0, Number(element.flatDamage) || 0), 0);
}
export function resolveSpellAmount(creature: Creature, amount: any, level = 1, context: Record<string, number> = {}): number {
  if (Array.isArray(amount)) return getSpellLevelValue(amount, level);
  if (amount && typeof amount === "object") {
    if (typeof amount.context === "string") {
      const source = context[amount.context];
      return source === undefined ? NaN : source * getSpellLevelValue(amount.percentages, level) / 100 + getSpellLevelValue(amount.flat, level);
    }
    if (typeof amount.stat !== "string") return NaN;
    const value = amount.stat.startsWith("stacks.") ? getCompletedStackCount(creature,amount.stat.slice(7)) : amount.stat === "totalBonusFlatDamage"
      ? getTotalBonusFlatDamage(creature)
      : amount.stat.split(".").reduce((obj: any, key: string) => obj?.[key], creature.stats);
    return (Number(value) || 0) * getSpellLevelValue(amount.percentages, level) / 100 + getSpellLevelValue(amount.flat, level);
  }
  return amount === undefined || amount === null ? 0 : Number(amount);
}

export function resolveSpellDamage(creature: Creature, spell: any, level = 1, context: Record<string,number> = {}) {
  const base = resolveSpellAmount(creature, spell.damage, level, context);
  const bonus = (spell.conditionalBonuses ?? []).reduce((sum: number, item: SpellConditionalBonus) => sum + resolveConditionalBonus(creature, item, level), 0);
  return base + bonus;
}

export function executeSpellEffects(creature: Creature, effects: SpellEffect[], level = 1,
  context: { source?: string; now?: number; lineage?: CastLineage; values?: Record<string, number> } = {}) {
  return effects.map((effect) => {
    const conditionMet = effect.condition ? checkSpellCondition(creature, effect.condition) : true;
    const rawAmount = effect.amount !== undefined ? resolveSpellAmount(creature, effect.amount, level, context.values)
      + (effect.condition && conditionMet ? getSpellLevelValue(effect.bonusEffectForCondition, level) : 0)
      : resolveSpellEffectValue(creature, effect, level);
    const amount = resolveSpellEffectPower(creature,effect.act,rawAmount);
    let applied = 0;
    let healingReceipt: HealingEvent | undefined;
    if (!Number.isFinite(amount)) return { effect, applied, conditionMet };
    if (effect.act === "gainHealth") {
      // Ordinary skills, soul relic spells and aura pulses use the same current
      // offer -> received -> absorbed -> actual-heal contract, never raw HP writes.
      healingReceipt = withHealingContext(creature,
        { source: creature, reason: "spell", sourceId: context.source, lineage: context.lineage },
        () => creature.gainHealthDetailed(amount));
      applied = healingReceipt?.healing ?? 0;
    }
    else if (effect.act === "loseHealth") applied = creature.loseHealth(amount, {reason:"effect",sourceId:context.source,lineage:context.lineage});
    else if (effect.act === "gainShield") applied = creature.gainShield(amount);
    else if (effect.act === "gainTemporaryShield") applied = addTemporaryShield(creature, amount, resolveSupportSpellDuration(creature,effect.parameters?.durationSeconds ?? 5), context.source ?? "spell:temporary-shield", context.now);
    else if (effect.act === "gainElementShield" && effect.parameters?.element) applied = addElementalShield(creature, effect.parameters.element, amount, resolveSupportSpellDuration(creature,effect.parameters.durationSeconds ?? 5), context.source ?? "spell:elemental-shield", context.now);
    else if (effect.act === "removeDamageStatus") applied = removeDamageStatus(creature,effect.parameters?.ailmentId);
    else if (effect.act === "gainSpellShields") applied = creature.gainSpellShields(amount);
    else if (effect.act === "gainMana") applied = creature.gainMana(amount, {reason:"nonRegen",sourceId:context.source,lineage:context.lineage});
    else if (effect.act === "changeStat" && effect.parameters?.stat) {
      creature.ChangeStat(effect.parameters.stat, amount);
      applied = amount;
    }
    return { effect, applied, conditionMet, healingReceipt };
  });
}
