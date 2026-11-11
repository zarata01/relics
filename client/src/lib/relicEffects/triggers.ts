import type { IncomingHitDetails } from "@/lib/damage/types";
import type { Creature } from "@/lib/creature";
import type { RelicEffect, RelicTrigger } from "@/lib/relicTypes";
import type { ActiveRelicEffectState } from "./runtime";
import { executeAct, executeEventAct } from "./acts";
import { conditionIsMet } from "./conditions";
import type { AddFlatStatState } from "./addFlatStat/types";
import { reserveEffectInternalCooldown, rollbackEffectInternalCooldown } from "./internalCooldown";

export type TriggerContext = {
  creature: Creature;
  entry: ActiveRelicEffectState;
  level: number;
  incomingHit?: IncomingHitDetails;
};

/** Trigger definitions contain timing/event logic only. They never implement an act. */
export const triggerHandlers: Record<RelicTrigger, (context: TriggerContext) => boolean> = {
  onDeath: () => false, // finalized-death resolver, not equipment removal
  onShieldPointsLost: () => false, // central durable-loss receipt owns dispatch
  onBeforeDeath: () => false, // dedicated exclusive rescue resolver owns this phase
  onDamageTaken: () => true,
  onHpLost: () => true,
  onManaOffered: () => true,
  onManaGained: () => true,
  onManaRegenerated: () => true,
  onManaGainedNonRegen: () => true,
  onBlock: () => true,
  onKill: () => true,
  onHealingAttempt: () => true,
  onHeal: () => true,
  onOverheal: () => true,
  onManaSpent: () => true,
  onAilmentApplied: () => true,
  onAilmentReceived: () => true,
  onSpellCast: () => true,
  onSuccessfulSpellCast: () => true,
  onSpellHit: () => true,
  onDamageDealt: () => true,
  onDamageAbsorbed: () => true,
  onDamageReduced: () => true,
  onShieldDamageTaken: () => true,
  onShieldBroken: () => true,
  onHpDamageTaken: () => true,
  onEquipe: () => true,
  onDelete: () => true,
  onDisactivate: () => true,
  onDestroy: () => true,
  onActivate: () => true,
  onUpgrade: () => true,
  onAutoAttack: ({ creature, entry, level }) => conditionIsMet(creature, entry.effect,undefined,level),
  onIncomingHit: ({ creature, entry, incomingHit, level }) => !!incomingHit && conditionIsMet(creature, entry.effect, incomingHit, level),
  onDodge: ({ creature, entry, level }) => conditionIsMet(creature, entry.effect,undefined,level),
  onDash: ({ creature, entry, level }) => conditionIsMet(creature, entry.effect,undefined,level),
  periodically: () => true,
};

export function triggerCanRun(effect: RelicEffect, creature: Creature, incomingHit?: IncomingHitDetails, level = 1) {
  if (effect.trigger === "onIncomingHit") return !!incomingHit && conditionIsMet(creature, effect, incomingHit, level);
  const handler = triggerHandlers[effect.trigger];
  return !!handler && (effect.trigger !== "onAutoAttack" || conditionIsMet(creature, effect,incomingHit,level));
}

export function runTrigger(context: TriggerContext) {
  const { entry, creature, level } = context;
  const trigger = entry.effect.trigger;
  const triggerHandler = triggerHandlers[trigger];
  if (!triggerHandler || !triggerHandler(context)) return undefined;
  const actContext = {
    creature,
    effect: entry.effect,
    level,
    relicId: entry.relicId,
    trigger,
    state: entry.state as AddFlatStatState | undefined,
    previousDynamicValue: entry.periodicState?.lastApplied ?? 0,
    incomingHit: context.incomingHit,
  };
  const reservation = reserveEffectInternalCooldown(creature, entry, level);
  if (reservation === null) return undefined;
  const result = ["gainFlatAmountStat", "reduceCooldown"].includes(entry.effect.act)
    ? executeEventAct(actContext)
    : executeAct(actContext);
  if (result === undefined) rollbackEffectInternalCooldown(entry, reservation);
  return result;
}
