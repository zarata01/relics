import { effectNodeId, enterEffectNode, canEnterEffectNode } from "@/lib/effectLineage";
import { isCompletedResourceGain, resourceGainStat, type CompletedBattleTrigger } from "@shared/relicBattleCapabilities";
import { evaluateCombatRule } from "@/lib/combatRules";
import type { Creature } from "@/lib/creature";
import type { IncomingHitDetails } from "@/lib/damage/types";
import { withHealingContext } from "@/lib/healingEvents";
import { emitRelicProc } from "@/lib/relicProcEvents";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import { conditionIsMet } from "./conditions";
import type { ActiveRelicState, ActiveRelicEffectState } from "./runtime";

export type CompletedResourceContext = {
  creature: Creature; target?: Creature; trigger: CompletedBattleTrigger;
  facts: Record<string,unknown>; incomingHit?: IncomingHitDetails; lineage?: CastLineage;
};
// The child node budget is reserved before publishing synchronous resource events.
/** Self resources only. Persistent stat grants and adapter directives have other owners. */
export function executeCompletedResourceGain(active: ActiveRelicState, entry: ActiveRelicEffectState, context: CompletedResourceContext) {
  const effect=entry.effect, {creature,target,facts,incomingHit,lineage}=context;
  if (effect.trigger !== context.trigger || !isCompletedResourceGain(effect) || !creature.isAlive()
    || !canEnterEffectNode(lineage,effectNodeId(creature.id,active.relic.id,active.effects.indexOf(entry)))) return;
  if (!conditionIsMet(creature,effect,incomingHit,active.level,{target,event:facts})
    || !evaluateCombatRule(effect.rules,{caster:creature,target,event:facts,level:active.level})) return;
  const index=Math.max(0,Math.min(effect.values.length-1,Math.floor(active.level)-1));
  const amount=effect.values[index];
  if (!Number.isFinite(amount) || amount <= 0) return;
  const stat=resourceGainStat(effect.parameters.stat);
  const child=enterEffectNode(lineage,effectNodeId(creature.id,active.relic.id,active.effects.indexOf(entry)),active.relic.id,"completedResourceGain")!;
  {
    const applied=withHealingContext(creature,{source:creature,reason:"relic",sourceId:active.relic.id,lineage:child},()=>
      stat === "currentHp" ? creature.gainHealth(amount) : stat === "currentMana" ? creature.gainMana(amount)
        : stat === "currentShield" ? creature.gainShield(amount) : stat === "currentSpellShields" ? creature.gainSpellShields(amount) : 0);
    if (applied > 0) emitRelicProc(creature,active.relic);
  }
}
