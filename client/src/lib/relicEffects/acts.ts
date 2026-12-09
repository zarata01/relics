import { executeStackBasedEffect } from "@/lib/relicStacking";
import { evaluateCombatRule, readRuleValue } from "@/lib/combatRules";
import { withHealingContext } from "@/lib/healingEvents";
import type { IncomingHitDetails } from "@/lib/damage/types";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { Creature } from "@/lib/creature";
import type { RelicEffect, RelicAct, RelicTrigger } from "@/lib/relicTypes";
import { addFlatStatOnEquipe } from "./addFlatStat/onEquipe";
import { addFlatStatOnDelete } from "./addFlatStat/onDelete";
import { gainFlatAmountStatOnAutoAttack } from "./gainFlatAmountStat/onAutoAttack";
import { calculateGiveStatsBasedOnStat } from "./giveStatsBasedOnStat";
import { conditionIsMet } from "./conditions";
import type { AddFlatStatState } from "./addFlatStat/types";
import type { GainFlatAmountResult } from "./gainFlatAmountStat/types";

import type { ReduceCooldownResult } from "./reduceCooldown";

export type ExtraAutoAttackResult = { kind: "extraAutoAttack"; delayMs: number; relicId: string };
export type DodgeHitResult = { kind: "dodgeHit"; dodged_hit: true; relicId: string };
export type ActResult = (GainFlatAmountResult & { kind?: "stat" }) | ExtraAutoAttackResult | ReduceCooldownResult | DodgeHitResult | undefined;

export type ActContext = {
  creature: Creature;
  effect: RelicEffect;
  level: number;
  relicId: string;
  trigger: RelicTrigger;
  target?: Creature;
  event?: Record<string, unknown>;
  lineage?: CastLineage;
  state?: AddFlatStatState;
  previousDynamicValue?: number;
  incomingHit?: IncomingHitDetails;
};

function levelValue(effect: RelicEffect, level: number) {
  return effect.values[Math.max(0, Math.min(effect.values.length - 1, level - 1))] ?? 0;
}

/** A direct action may either use its ranked value or a bounded rule formula.
 * Formula values receive only the caster, target, level, and immutable trigger
 * facts; they never execute script text or mutate event data. */
export function resolveActAmount(context: ActContext) {
  if (context.effect.amount === undefined) return levelValue(context.effect, context.level);
  const value = readRuleValue(context.effect.amount, { caster: context.creature, target: context.target, event: context.event, level: context.level });
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function executeAddFlatStat(context: ActContext): AddFlatStatState | number | undefined {
  const stat = context.effect.parameters.stat ?? context.effect.parameters.statGiven ?? "";
  const amount = resolveActAmount(context);
  if (!stat) return undefined;
  if (context.trigger === "periodically") {
    // A tracked modifier, not a repeated grant. Return its full current value;
    // the periodic owner removes/replaces the prior contribution exactly once.
    return conditionIsMet(context.creature,context.effect,context.incomingHit,context.level,{target:context.target,event:context.event}) &&
      evaluateCombatRule(context.effect.rules,{caster:context.creature,target:context.target,event:context.event,level:context.level}) ? amount : 0;
  }
  if (context.trigger === "onDelete" || context.trigger === "onDisactivate" || context.trigger === "onDestroy") {
    if (context.state) addFlatStatOnDelete(context.creature, stat, context.state);
    else context.creature.changeStat(stat, -amount);
    return context.state;
  }
  context.creature.changeStat(stat, amount);
  return { applied: amount, stat };
}

function executeGainFlatAmountStat(context: ActContext): ActResult {
  if (!conditionIsMet(context.creature, context.effect, context.incomingHit, context.level,{target:context.target,event:context.event})
    || !evaluateCombatRule(context.effect.rules, { caster: context.creature, target:context.target,event:context.event, level: context.level })) return undefined;
  const amount = resolveActAmount(context);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return withHealingContext(context.creature, { source: context.creature, reason: "relic", sourceId: context.relicId, lineage: context.lineage },
    () => ({ kind: "stat" as const, ...gainFlatAmountStatOnAutoAttack(context.creature, { stat: context.effect.parameters.stat ?? "", amount }) }));
}

function executeExtraAutoAttack(context: ActContext): ExtraAutoAttackResult | undefined {
  if (!conditionIsMet(context.creature, context.effect,context.incomingHit,context.level)) return undefined;
  return { kind: "extraAutoAttack", delayMs: 50, relicId: context.relicId };
}

function executeGiveStatsBasedOnStat(context: ActContext): number {
  const effect = context.effect;
  const powerPercent = levelValue(effect, context.level);
  let next = 0;
  if (conditionIsMet(context.creature, effect,context.incomingHit,context.level) && evaluateCombatRule(effect.rules,{caster:context.creature,level:context.level})) {
    next += calculateGiveStatsBasedOnStat(context.creature, {
      parameters: {
        statGiven: effect.parameters.statGiven ?? "",
        statBased: effect.parameters.statBased ?? "",
        operation: (effect.parameters.operation as "multiply" | "perMissingStatStep") ?? "multiply",
        step: effect.parameters.step,
        operationParameter: effect.parameters.operationParameter ?? 0,
      },
      powerPercent,
    });
  }
  for (const bonus of effect.conditionalBonuses ?? []) {
    const bonusPower = bonus.values[Math.max(0, Math.min(bonus.values.length - 1, context.level - 1))] ?? 0;
    if (conditionIsMet(context.creature, bonus,context.incomingHit,context.level)) next += bonusPower;
  }
  return next;
}

/**
 * Acts are independent from triggers. The trigger decides WHEN an effect runs;
 * this registry decides WHAT the act does. The same act can therefore be reused
 * by any future trigger without creating trigger×act handlers.
 */
export const actHandlers: Record<RelicAct, (context: ActContext) => ActResult | AddFlatStatState | number | undefined> = {
  // Combat-context spells are queued by runtime and executed by relicSpellSystem.
  castSpell: () => undefined,
  structured: () => undefined,
  grantStacks: () => undefined, // central completed-event stack dispatcher
  modifyHealingBasedOnStack: () => undefined, // owned pre-restoration healing hook
  // Projectile factories attach the data; the hit pipeline evaluates/commits it.
  addHitDamageMark: () => undefined,
  dodgeHit: context => context.incomingHit && conditionIsMet(context.creature, context.effect, context.incomingHit, context.level)
    ? { kind: "dodgeHit", dodged_hit: true, relicId: context.relicId } : undefined,
  addFlatStat: executeAddFlatStat,
  gainFlatAmountStat: executeGainFlatAmountStat,
  extraAutoAttack: executeExtraAutoAttack,
  giveStatsBasedOnStat: executeGiveStatsBasedOnStat,
  giveStatsBasedOnStack: context => executeStackBasedEffect(context.creature,context.effect,context.relicId,context.level,{incomingHit:context.incomingHit}),
  reduceCooldown: (context): ReduceCooldownResult => ({
    kind: "reduceCooldown",
    spellTarget: context.effect.parameters.spellTarget ?? (context.effect.parameters.spell === "last" ? "lastSpellUsed" : context.effect.parameters.spell && context.effect.parameters.spell !== "all" ? "specificSpell" : "allSpells"),
    spell: context.effect.parameters.spell,
    spellSlot: context.effect.parameters.spellSlot,
    amount: Math.max(0, resolveActAmount(context)),
    amountMode: context.effect.parameters.amountMode ?? "milliseconds",
  }),
};

export function executeAct(context: ActContext) {
  return actHandlers[context.effect.act](context);
}

/** Used by receipt dispatchers that already know the trigger's factual context.
 * Special interception, spell, stack, and structured acts retain their owners. */
export function executeEventAct(context: ActContext) {
  if (!conditionIsMet(context.creature, context.effect, context.incomingHit, context.level, { target: context.target, event: context.event })
    || !evaluateCombatRule(context.effect.rules, { caster: context.creature, target: context.target, event: context.event, level: context.level })) return undefined;
  return executeAct(context);
}
