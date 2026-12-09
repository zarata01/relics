import { preservePeriodicAurasForUpgrade } from "@/lib/periodicAuras";
import { takeTransientRelicChanges } from "@/lib/relicTransientEffects";
import { evaluateCombatRule } from "@/lib/combatRules";
import { isCompletedResourceGain, resourceGainStat } from "@shared/relicBattleCapabilities";
import type { StackTrackState } from "@/lib/relicStackingTypes";
import { snapshotSourceTemporaryShields, restoreSourceTemporaryShields } from "@/lib/temporaryShields";
import { preserveStackingForUpgrade, refreshStackBasedEffects } from "@/lib/relicStacking";
import { dynamicStatSourcePath, isBonusFlatStatSource } from "@shared/relicStatSources";
import { registerHitDamageRelic, unregisterHitDamageRelic } from "@/lib/hitDamageMarks";
import { notifyFormulaResourcePulse, notifyRelicTrigger, registerStructuredRelic, unregisterStructuredRelic } from "@/lib/structuredRelics";
import type { IncomingHitDetails } from "@/lib/damage/types";
import { emitRelicProc } from "@/lib/relicProcEvents";
import { emitRelicActionResult } from "./actionEvents";
import { conditionIsMet } from "./conditions";
import type { RelicSpellState } from "@/lib/relicSpellSystem";
import type { Creature } from "@/lib/creature";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import type { Relic, RelicEffect } from "@/lib/relicTypes";
import { applyPeriodicRelicValue, calculatePeriodicRelicValue, removePeriodicRelicEffect, updatePeriodicRelicEffect } from "./periodic";
import { resolvePeriodicTriggerInterval } from "@/lib/spellScaling";
import { getSpellLevelValue } from "@/lib/spellSystem";
import { runTrigger } from "./triggers";
import type { AddFlatStatState } from "./addFlatStat/types";
import type { GainFlatAmountResult } from "./gainFlatAmountStat/types";

import type { ReduceCooldownResult } from "./reduceCooldown";

export type ExtraAutoAttackResult = { kind: "extraAutoAttack"; delayMs: number; relicId: string };
export type RelicTriggerResult = (GainFlatAmountResult & { kind?: "stat" }) | ExtraAutoAttackResult | ReduceCooldownResult;
export type ActiveRelicEffectState = {
  effect: RelicEffect;
  relicId: string;
  state?: AddFlatStatState;
  periodicState?: { lastApplied: number };
  periodicReadyAt?: number;
  periodicEffectiveIntervalMs?: number;
  effectReadyAt?: number;
  effectCooldownMs?: number;
  spellState?: RelicSpellState;
  mechanicReadyAt?: number;
  mechanicCooldownMs?: number;
  mechanicState?: { accumulated: number };
  /** Live reference for reward-spell cooldown reduction, never serialized here. */
  stackCooldown?: { state: StackTrackState; rewardId: string };
};
export type ActiveRelicState = { relic: Relic; level: number; effects: ActiveRelicEffectState[] };

export type EquipRelicOptions = {
  /** Rebuild the runtime effect entries without applying one-time onEquipe stats again. */
  applyOnEquipe?: boolean;
};

export function equipRelic(creature: Creature, relic: Relic, level = 1, options: EquipRelicOptions = {}): ActiveRelicState {
  const safeLevel = Math.min(getRelicMaxLevel(relic), Math.max(1, Math.floor(level)));
  const applyOnEquipe = options.applyOnEquipe ?? true;
  const active: ActiveRelicState = { relic, level: safeLevel, effects: [] };
  for (const effect of relic.effects) {
    const entry: ActiveRelicEffectState = { effect, relicId: relic.id };
    if (effect.trigger === "onEquipe" && effect.act !== "giveStatsBasedOnStack") {
      if (applyOnEquipe) {
        const result = runTrigger({ creature, entry, level: active.level });
        if (result && typeof result === "object" && "applied" in result) entry.state = result as AddFlatStatState;
        if (result && typeof result === "object" && "kind" in result && result.kind === "reduceCooldown") emitRelicActionResult(creature, relic, result);
      } else if (effect.act === "addFlatStat") {
        const stat = effect.parameters.stat ?? effect.parameters.statGiven ?? "";
        const applied = effect.values[Math.max(0, Math.min(effect.values.length - 1, active.level - 1))] ?? 0;
        entry.state = { applied, stat };
      }
    }
    if (effect.trigger === "periodically") entry.periodicState = { lastApplied: 0 };
    active.effects.push(entry);
  }
  if (applyOnEquipe && relic.effects.some(effect => effect.trigger === "onEquipe" && effect.act !== "castSpell")) emitRelicProc(creature, relic);
  registerStructuredRelic(creature, active);
  registerHitDamageRelic(creature, active);
  return active;
}

/**
 * Rehydrates a relic runtime for a player whose serialized stats already contain
 * the relic's one-time bonuses. This intentionally does not run onEquipe.
 */
export function restoreRelic(creature: Creature, relic: Relic, level = 1): ActiveRelicState {
  return creature.withResourceReconstruction(() => equipRelic(creature, relic, level, { applyOnEquipe: false }));
}

const removedRelics=new WeakSet<ActiveRelicState>();
export function deleteRelic(creature: Creature, active: ActiveRelicState) {
  if(removedRelics.has(active))return;removedRelics.add(active);
  unregisterHitDamageRelic(creature, active);
  unregisterStructuredRelic(creature, active);
  for (const entry of active.effects) {
    entry.spellState = undefined;
    if (entry.effect.trigger === "onEquipe" && entry.effect.act !== "giveStatsBasedOnStack") {
      // Restored resources are already spent history, not an equipped modifier.
      // Do not replay a one-shot resource gain as an onDelete action.
      if (entry.effect.act === "gainFlatAmountStat" && resourceGainStat(entry.effect.parameters.stat)) continue;
      runTrigger({ creature, entry: { ...entry, effect: { ...entry.effect, trigger: "onDelete" } }, level: active.level });
    }
    if (entry.effect.trigger === "periodically") removePeriodicRelicEffect(creature, entry);
  }
}

/** The same cleanup applies to removal, destruction and deactivation. */
export const destroyRelic = deleteRelic;
export const deactivateRelic = deleteRelic;
/** Level changes preserve stack counts, caps, earned amounts and cast/aura state. */
export function upgradeRelic(creature: Creature, active: ActiveRelicState, level: number): ActiveRelicState {
 const restorePeriodic=preservePeriodicAurasForUpgrade(creature,active.relic.id);
 const restoreStacks=preserveStackingForUpgrade(creature,active.relic.id);
 const temporary=snapshotSourceTemporaryShields(creature,active.relic.id);
 const resources={hp:creature.stats.currentHp,mana:creature.stats.currentMana,spellShields:creature.stats.currentSpellShields,shield:creature.stats.currentShield};
 const spells=active.effects.map(entry=>entry.spellState);
 const protectionCooldowns=active.effects.map(entry=>({readyAt:entry.mechanicReadyAt,cooldown:entry.mechanicCooldownMs}));
 const effectCooldowns=active.effects.map(entry=>({readyAt:entry.effectReadyAt,cooldown:entry.effectCooldownMs}));
 const firstHitStates=active.effects.map(entry=>entry.effect.mechanic?.kind==="firstHitDodge"?entry.mechanicState:undefined);
 let next:ActiveRelicState=active;
 creature.withDeferredAbsorptionRecalculation(()=>{
   deleteRelic(creature,active);restoreStacks();next=equipRelic(creature,active.relic,level);
   next.effects.forEach((entry,index)=>{if(entry.effect.act==="castSpell" && spells[index])entry.spellState=spells[index];if(["preventDeath","grantInvulnerability"].includes(entry.effect.mechanic?.kind??"")){entry.mechanicReadyAt=protectionCooldowns[index]?.readyAt;entry.mechanicCooldownMs=protectionCooldowns[index]?.cooldown;}entry.effectReadyAt=effectCooldowns[index]?.readyAt;entry.effectCooldownMs=effectCooldowns[index]?.cooldown;if(entry.effect.mechanic?.kind==="firstHitDodge"&&firstHitStates[index])entry.mechanicState={...firstHitStates[index]};});
   creature.stats.currentHp=Math.min(resources.hp,creature.stats.maxHp);
   creature.stats.currentMana=Math.min(resources.mana,creature.stats.maxMana);
   creature.stats.currentSpellShields=Math.min(resources.spellShields,creature.stats.maxSpellShields);
   restoreSourceTemporaryShields(creature,temporary);
   creature.stats.currentShield=Math.min(resources.shield,creature.stats.maxShield);
 });
 restorePeriodic();
 return next;
}

type PeriodicEntry = { entry: ActiveRelicEffectState; level: number; relic: Relic };

function refreshPeriodicEntries(creature: Creature, entries: PeriodicEntry[]) {
  const previous = entries.map(({ entry }) => entry.periodicState?.lastApplied ?? 0);
  creature.withDeferredAbsorptionRecalculation(() => {
    // Same-stat / flat-bonus amplifiers must never read old amplification from
    // themselves OR from another amplifier. Remove all of them first.
    const amplifiers = entries.filter(({ entry }) => {
      if(entry.effect.act !== "giveStatsBasedOnStat")return false;
      const p=entry.effect.parameters;
      const sources=[p.statBased ?? "",...(typeof p.operationParameter === "string"?[p.operationParameter]:[])];
      return sources.some(source=>isBonusFlatStatSource(source) || dynamicStatSourcePath(source)===p.statGiven);
    });
    const amplifierSet = new Set(amplifiers.map(({ entry }) => entry));
    for (const { entry } of amplifiers) removePeriodicRelicEffect(creature, entry);
    // Independent producers (e.g. Velocity Edge) establish the clean source bonus.
    for (const { entry, level } of entries) {
      if (!amplifierSet.has(entry)) updatePeriodicRelicEffect(creature, entry, level);
    }
    // Calculate EVERY amplifier against that same clean source, BEFORE adding any.
    const nextValues = amplifiers.map(({ entry, level }) => calculatePeriodicRelicValue(creature, entry, level));
    amplifiers.forEach(({ entry }, index) => applyPeriodicRelicValue(creature, entry, nextValues[index]));
  });
  const emitted = new Set<string>();
  entries.forEach(({ entry, relic }, index) => {
    const next = entry.periodicState?.lastApplied ?? 0;
    if (next > 0 && Math.abs(next - previous[index]) > 0.0001 && !emitted.has(relic.id)) {
      emitted.add(relic.id); emitRelicProc(creature, relic);
    }
  });
}

function periodicEntries(activeRelics: Record<string, ActiveRelicState>): PeriodicEntry[] {
  return Object.values(activeRelics).flatMap((active) => active.effects
    .filter((entry) => entry.effect.trigger === "periodically" && entry.effect.act !== "castSpell" && entry.effect.mechanic?.kind !== "gainResourceByFormula" && entry.effect.mechanic?.kind !== "grantInvulnerability")
    .map((entry) => ({ entry, level: active.level, relic: active.relic })));
}

export function updatePeriodicRelicEffects(creature: Creature, activeRelics: Record<string, ActiveRelicState>, level = 1) {
  refreshPeriodicEntries(creature, periodicEntries(activeRelics));
}
/** Simulation-only pulse. Do not call from snapshot/equip stat reconstruction. */
export function updatePeriodicResourceActions(creature: Creature) {
  notifyFormulaResourcePulse(creature,"periodically");
}

/** Refresh ALL stat-based and conditional flat modifiers at 100ms, including unconditional live sources
 * such as missing mana. Uses the same remove/recalculate/reapply pipeline as
 * conditional amplifiers. Other periodic actions keep their one-second cadence.
 * Keep the public name for existing combat adapters.
 */
export function updateConditionalRelicEffects(creature: Creature, activeRelics: Record<string, ActiveRelicState>) {
  const transientChanged=takeTransientRelicChanges(creature);
  const stackChanged=refreshStackBasedEffects(creature) || transientChanged;
  const entries = periodicEntries(activeRelics).filter(({ entry }) => ["giveStatsBasedOnStat","addFlatStat"].includes(entry.effect.act));
  if (!entries.length) return stackChanged;
  const previous = entries.map(({ entry }) => entry.periodicState?.lastApplied ?? 0);
  refreshPeriodicEntries(creature, entries);
  // Let the UI refresh for an actual bonus change, not for every polling tick.
  return stackChanged || entries.some(({ entry }, index) => Math.abs((entry.periodicState?.lastApplied ?? 0) - previous[index]) > 0.0001);
}

/** Executes the currently implemented generic periodic action: resource gain.
 * It runs on the combat's 100 ms update, preserves a changing haste ratio, and
 * never consults spell cooldown-reduction stats. Other periodic categories keep
 * their own spell/aura/live-modifier clocks. */
export function updateTimedPeriodicRelicEffects(creature: Creature, activeRelics: Record<string, ActiveRelicState>, now: number) {
  let changed = false;
  for (const active of Object.values(activeRelics)) for (const entry of active.effects) {
    const effect = entry.effect;
    if (effect.trigger !== "periodically" || !["gainFlatAmountStat", "reduceCooldown"].includes(effect.act) || !effect.periodicIntervalSeconds?.length) continue;
    const intervalMs = resolvePeriodicTriggerInterval(creature, getSpellLevelValue(effect.periodicIntervalSeconds, active.level), effect.periodicIntervalPolicy) * 1000;
    if (entry.periodicReadyAt === undefined) { entry.periodicReadyAt = now + intervalMs; entry.periodicEffectiveIntervalMs = intervalMs; continue; }
    if (entry.periodicEffectiveIntervalMs && entry.periodicEffectiveIntervalMs !== intervalMs && entry.periodicReadyAt > now) entry.periodicReadyAt = now + (entry.periodicReadyAt - now) * intervalMs / entry.periodicEffectiveIntervalMs;
    entry.periodicEffectiveIntervalMs = intervalMs;
    if (now < entry.periodicReadyAt) continue;
    const result = runTrigger({ creature, entry, level: active.level });
    entry.periodicReadyAt = now + intervalMs;
    if (result && typeof result === "object" && "kind" in result && result.kind === "reduceCooldown") { emitRelicActionResult(creature, active.relic, result); emitRelicProc(creature, active.relic); changed = true; }
    if (result && typeof result === "object" && "applied" in result && result.applied > 0) { emitRelicProc(creature, active.relic); changed = true; }
  }
  return changed;
}

export function triggerRelicEffects(creature: Creature, activeRelics: Record<string, ActiveRelicState>, trigger: "onAutoAttack" | "onDodge" | "onDash", level = 1): RelicTriggerResult[] {
  const results: RelicTriggerResult[] = [];
  for (const active of Object.values(activeRelics)) {
    for (const entry of active.effects) {
      if (entry.effect.trigger !== trigger || entry.effect.mechanic?.kind === "gainResourceByFormula" || ["giveStatsBasedOnStack","grantStacks"].includes(entry.effect.act) || isCompletedResourceGain(entry.effect)) continue; // centrally dispatched once, including extra attacks
      if (entry.effect.act === "castSpell") {
        if (trigger === "onDodge" || trigger === "onDash") continue; // queued centrally by notifyAvoidedHit
        if (conditionIsMet(creature, entry.effect,undefined,active.level)) {
          entry.spellState ??= { readyAt: 0, auras: [] };
          entry.spellState.pending = true;
        }
        continue;
      }
      const result = runTrigger({ creature, entry, level: active.level });
      if (result && typeof result === "object") {
        results.push(result as RelicTriggerResult);
        if (!("applied" in result) || result.applied > 0) emitRelicProc(creature, active.relic);
      }
    }
  }
  // Dash originally reached only ordinary acts here. Publish the same committed
  // fact to the shared event dispatcher so registered stack generators and
  // structured effects can reuse onDash without a dash-specific combination.
  if (trigger === "onDash") notifyRelicTrigger(creature, trigger);
  return results;
}

/** Per-hit interception: never writes dodgeChance or stores a global dodge flag. */
export function triggerIncomingHitRelics(creature: Creature, activeRelics: Record<string, ActiveRelicState>, incomingHit: IncomingHitDetails) {
  for (const active of Object.values(activeRelics)) for (const entry of active.effects) {
    if (entry.effect.trigger !== "onIncomingHit") continue;
    if(incomingHit.projectile.hitPolicy?.canDodge===false && (entry.effect.mechanic?.kind==="firstHitDodge" || entry.effect.act==="dodgeHit"))continue;
    if(entry.effect.mechanic?.kind==="firstHitDodge"){
      if((entry.mechanicState?.accumulated??0)>0 || !conditionIsMet(creature,entry.effect,incomingHit,active.level) || !evaluateCombatRule(entry.effect.rules,{caster:creature,level:active.level}))continue;
      entry.mechanicState={accumulated:1};emitRelicProc(creature,active.relic);return {dodged_hit:true as const,relicId:active.relic.id,effectiveChance:100};
    }
    if (entry.effect.act === "castSpell") {
      if (conditionIsMet(creature, entry.effect, incomingHit, active.level)) {
        entry.spellState ??= { readyAt: 0, auras: [] };
        entry.spellState.pending = true;
      }
      continue;
    }
    const result = runTrigger({ creature, entry, level: active.level, incomingHit });
    if (result && typeof result === "object" && "kind" in result && result.kind === "reduceCooldown") { emitRelicActionResult(creature, active.relic, result); emitRelicProc(creature, active.relic); continue; }
    if (result && typeof result === "object" && "kind" in result && result.kind === "dodgeHit") {
      emitRelicProc(creature, active.relic);
      return { dodged_hit: true as const, relicId: active.relic.id };
    }
    if (result && typeof result === "object" && "applied" in result && result.applied > 0) emitRelicProc(creature, active.relic);
  }
  return undefined;
}
