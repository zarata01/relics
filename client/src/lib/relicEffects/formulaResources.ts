import { effectNodeId, enterEffectNode, canEnterEffectNode } from "@/lib/effectLineage";
import type { ResourceActionPool } from "@shared/relicBattleCapabilities";
import { evaluateCombatRule, readRuleValue } from "@/lib/combatRules";
import type { Creature } from "@/lib/creature";
import type { IncomingHitDetails } from "@/lib/damage/types";
import { gameClock } from "@/lib/gameClock";
import { withHealingContext } from "@/lib/healingEvents";
import { emitRelicProc } from "@/lib/relicProcEvents";
import { resolveCreatureSpellCooldown } from "@/lib/spellScaling";
import { getSpellLevelValue } from "@/lib/spellSystem";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import { conditionIsMet } from "./conditions";
import type { ActiveRelicState, ActiveRelicEffectState } from "./runtime";

/** Pool restoration, never a stat-capacity grant, damage event or payment. */
export function applyRelicResourceGain(creature: Creature, resource: ResourceActionPool, amount: number, element?: string): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (resource === "health") return creature.gainHealth(amount);
  if (resource === "mana") return creature.gainMana(amount);
  if (resource === "shield") return creature.gainShield(amount);
  if (resource === "spellShields") return creature.gainSpellShields(amount);
  // Never manufacture an unregistered element because of a misspelled destination.
  if (resource === "absorbedPower" && element && Object.prototype.hasOwnProperty.call(creature.stats.elements, element)) return creature.absorb(amount, element);
  return 0;
}

export type FormulaResourceContext = { creature: Creature; target?: Creature; facts?: Record<string, unknown>; lineage?: CastLineage; incomingHit?: IncomingHitDetails; now?: number };
/** Real callers own trigger/active identity. This executor owns conditions, amount,
 * resource application, cooldown and recursion reservation for all those callers. */
export function executeFormulaResourceGain(active: ActiveRelicState, entry: ActiveRelicEffectState, context: FormulaResourceContext): boolean {
  const m = entry.effect.mechanic, creature = context.creature, now = context.now ?? gameClock.wallNow();
  if (entry.effect.act !== "structured" || m?.kind !== "gainResourceByFormula" || !creature.isAlive()
    || now < (entry.mechanicReadyAt ?? 0) || !canEnterEffectNode(context.lineage,effectNodeId(creature.id,active.relic.id,active.effects.indexOf(entry)))) return false;
  const ruleContext = { caster: creature, target: context.target, event: context.facts, level: active.level };
  if (!conditionIsMet(creature, entry.effect, context.incomingHit, active.level, {target:context.target,event:context.facts})
    || !evaluateCombatRule(entry.effect.rules, ruleContext)) return false;
  const amount = readRuleValue(m.amount, ruleContext);
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return false;
  const previousReadyAt = entry.mechanicReadyAt, previousCooldown = entry.mechanicCooldownMs;
  const cooldown = Math.max(0, resolveCreatureSpellCooldown(creature, getSpellLevelValue(m.cooldown, active.level))) * 1000;
  if (!Number.isFinite(cooldown)) return false;
  const lineage=enterEffectNode(context.lineage,effectNodeId(creature.id,active.relic.id,active.effects.indexOf(entry)),active.relic.id,"formulaResourceGain")!;
  entry.mechanicCooldownMs = cooldown; entry.mechanicReadyAt = now + cooldown;
  {
    const applied = withHealingContext(creature, {source:creature,reason:"relic",sourceId:active.relic.id,lineage},
      () => applyRelicResourceGain(creature, m.resource, amount, m.element));
    if (applied > 0) { emitRelicProc(creature, active.relic); return true; }
    // Full/blocked pools do not bank a reward or consume this action's cooldown.
    entry.mechanicReadyAt = previousReadyAt; entry.mechanicCooldownMs = previousCooldown;
    return false;
  }
}
