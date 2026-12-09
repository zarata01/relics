import { effectNodeId, enterEffectNode, canEnterEffectNode, copyLineage } from "@/lib/effectLineage";
import type { CombatRule } from "@/lib/combatRules";
import { STACK_BASED_RESOURCE_TRIGGERS, STACK_BASED_RESOURCE_STATS, type RelicEffect, type RelicTrigger } from "@/lib/relicTypes";
import { withHealingContext } from "@/lib/healingEvents";
import type { IncomingHitDetails } from "@/lib/damage/types";
import type { Creature } from "@/lib/creature";
import type { ActiveRelicState, ActiveRelicEffectState } from "@/lib/relicEffects/runtime";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import { conditionIsMet } from "@/lib/relicEffects/conditions";
import { evaluateCombatRule, readRuleValue } from "@/lib/combatRules";
import { resolveSpellAmount } from "@/lib/spellSystem";
import { resolveCreatureSpellCooldown } from "@/lib/spellScaling";
import { resolveSupportSpellDuration, resolveSpellEffectPower, getSpellScalingProfile } from "@/lib/spellCategories";
import { addTemporaryShield } from "@/lib/temporaryShields";
import { emitCombatTelemetry } from "@/lib/combatTelemetry";
import { emitRelicProc } from "@/lib/relicProcEvents";
import { reserveEffectInternalCooldown, rollbackEffectInternalCooldown } from "@/lib/relicEffects/internalCooldown";
import { stackRank, type RelicStackTrack, type StackEventName, type StackReward, type StackTrackState, type OwnedStackGrant, type ExternalStackGrant, type StackingSnapshot, type StackResetRule, type StackLocalProgress } from "@/lib/relicStackingTypes";
export type StackEvent = { incomingHit?: IncomingHitDetails; target?: Creature; lineage?: CastLineage; facts?: Record<string, unknown>; now?: number };
type Enqueue = (spell: RelicSpellDefinition, entry: ActiveRelicEffectState, event: StackEvent, lineage: CastLineage) => void;
type GrantedStackContribution = { recipientRelicId: string; stackId: string; grantId: string; amount: number };
type Owner = { active: ActiveRelicState; tracks: Map<string, StackTrackState>; derived: { grants: OwnedStackGrant[] }; outgoingStackGrants: Map<string, GrantedStackContribution>; spellEntries: Map<string, ActiveRelicEffectState>; enqueue: Enqueue };
type Runtime = { owners: Map<string, Owner>; pending?: StackingSnapshot; roomId?: string; completedRoomId?: string; roomDamage: number; roomHpDamage: number; busy: Set<string> };
const runtimes = new WeakMap<Creature, Runtime>();
const LIMIT = 1_000_000;
/** Bounded synchronous work; excess unprocessed stacks are retained up to maxStacks. */
const MAX_OBJECTIVES_PER_EVENT = 32;
function runtime(c: Creature): Runtime { let r = runtimes.get(c); if (!r) { r = { owners: new Map(), roomDamage: 0, roomHpDamage: 0, busy: new Set() }; runtimes.set(c, r); } return r; }
function nonnegative(n: unknown): number { return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(LIMIT, n)) : 0; }
function remainingTime(n: unknown): number { return typeof n === "number" && Number.isFinite(n) ? Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,n)) : 0; }
function whole(n: number): number { return Math.floor(nonnegative(n)); }
function cap(t: RelicStackTrack, level: number) { return whole(stackRank(t.maxRewards, level)); }
function fresh(t: RelicStackTrack, level: number): StackTrackState { return { currentStacks: 0, completedStacks: 0, externalStackGrants: {}, rewardCount: 0, timerRemainingMs: Math.max(.1, stackRank(t.timerResetSeconds, level, 1)) * 1000, grants: [], spellCooldowns: {} }; }
function safeStat(c: Creature, path: string): boolean {
 if (path.split(".").some(k => ["__proto__", "prototype", "constructor"].includes(k)) || path.split(".").some(k => k.startsWith("current"))) return false;
 const v = path.split(".").reduce<unknown>((node, k) => node && typeof node === "object" ? (node as Record<string, unknown>)[k] : undefined, c.stats);
 return typeof v === "number" && Number.isFinite(v);
}
function changeGrant(c: Creature, state: { grants: OwnedStackGrant[] }, id: string, stat: string, amount: number) {
 if (!safeStat(c, stat) || !Number.isFinite(amount)) return;
 let grant = state.grants.find(g => g.rewardId === id && g.stat === stat);
 const previous = grant?.amount ?? 0;
 if (amount === previous) return;
 if (!grant) { grant = { rewardId: id, stat, amount: 0 }; state.grants.push(grant); }
 grant.amount = amount;
 c.changeStat(stat, amount - previous);
}
function clearGrants(c: Creature, state: { grants: OwnedStackGrant[] }) { for (const g of state.grants) if (safeStat(c, g.stat)) c.changeStat(g.stat, -g.amount); state.grants = []; }
/** Stable creature-wide ID pool, with optional explicit contributor lookup. */
export function getCompletedStackCount(c: Creature, stackId: string, relicId?: string): number {
 let total = 0;
 for (const [id, owner] of runtime(c).owners) {
  if (relicId && relicId !== id) continue;
  for (const t of owner.active.relic.stacking ?? []) if (t.enabled && t.completedStack?.id === stackId)
   total += whole(owner.tracks.get(t.stackNameOrID)?.completedStacks ?? 0);
 }
 return Math.min(LIMIT, total);
}
/** External grants target a recipient contribution, obey its cap, and never reset progress. */
export function grantCompletedStacks(c: Creature, recipientRelicId: string, stackId: string, amount: number): number {
 if (!Number.isFinite(amount) || amount === 0) return 0;
 const state=completedStackState(c,recipientRelicId,stackId);
 if(!state)return 0;
 return setCompletedStackCount(c,recipientRelicId,stackId,intrinsicCompletedStacks(state.state)+Math.trunc(amount));
}
/** Record externally granted stacks under the granting relic. This makes the
 * contribution reversible without touching stacks created by another relic or
 * by the recipient's own objective. */
function grantOwnedCompletedStacks(c: Creature, source: Owner, grantId: string, recipientRelicId: string, stackId: string, amount: number) {
 const target=completedStackState(c,recipientRelicId,stackId);
 if(!target)return 0;
 const cap=whole(stackRank(target.track.completedStack?.maxStacks,target.owner.active.level));
 const applied=Math.max(0,Math.min(Math.max(0,whole(amount)),cap-target.state.completedStacks));
 if(applied<=0)return 0;
 const contributionKey=`${source.active.relic.id}:${grantId}`;
 const previousTarget=target.state.externalStackGrants?.[contributionKey];
 target.state.externalStackGrants={...target.state.externalStackGrants,[contributionKey]:{sourceRelicId:source.active.relic.id,grantId,amount:(previousTarget?.amount??0)+applied}};
 target.state.completedStacks+=applied;
 emitCombatTelemetry({type:"counter",creature:c,key:`completedStacksGenerated:${recipientRelicId}:${stackId}`,amount:applied});
 refreshStackBasedEffects(c);
 const previous=source.outgoingStackGrants.get(grantId);
 source.outgoingStackGrants.set(grantId,{recipientRelicId,stackId,grantId,amount:(previous?.amount??0)+applied});
 return applied;
}
function completedStackState(c:Creature,relicId:string,stackId:string){
 const owner=runtime(c).owners.get(relicId),track=owner?.active.relic.stacking?.find(t=>t.enabled&&t.completedStack?.id===stackId);
 const state=track?owner?.tracks.get(track.stackNameOrID):undefined;
 return owner&&track&&state?{owner,track,state}:undefined;
}
function externalCompletedStacks(state:StackTrackState){return Object.values(state.externalStackGrants??{}).reduce((sum,grant)=>sum+whole(grant.amount),0);}
function intrinsicCompletedStacks(state:StackTrackState){return Math.max(0,state.completedStacks-externalCompletedStacks(state));}
function removeOwnedCompletedStacks(c:Creature,sourceRelicId:string,grant:GrantedStackContribution){
 const target=completedStackState(c,grant.recipientRelicId,grant.stackId);if(!target)return 0;
 const key=`${sourceRelicId}:${grant.grantId}`,owned=target.state.externalStackGrants?.[key];
 const removed=Math.min(whole(owned?.amount ?? 0),whole(grant.amount),target.state.completedStacks);
 if(!removed)return 0;
 const next={...target.state.externalStackGrants};
 if((owned?.amount??0)<=removed)delete next[key];else next[key]={...owned!,amount:owned!.amount-removed};
 target.state.externalStackGrants=next;target.state.completedStacks-=removed;
 emitCombatTelemetry({type:"counter",creature:c,key:`completedStacksRemoved:${grant.recipientRelicId}:${grant.stackId}`,amount:removed});
 refreshStackBasedEffects(c);return removed;
}
/** Rebuild the transient reverse index after runtime registration/restore. The
 * recipient owns the persisted attribution; the source index is only a fast
 * cleanup route and is never trusted as the sole record. */
function rebuildOutgoingStackGrants(c:Creature){
 const r=runtime(c);for(const owner of r.owners.values())owner.outgoingStackGrants.clear();
 for(const [recipientRelicId,recipient] of r.owners)for(const track of recipient.active.relic.stacking??[]){
  const state=recipient.tracks.get(track.stackNameOrID),stackId=track.completedStack?.id;if(!state||!stackId)continue;
  for(const grant of Object.values(state.externalStackGrants??{})){
   const source=r.owners.get(grant.sourceRelicId);if(!source)continue;
   source.outgoingStackGrants.set(grant.grantId,{recipientRelicId,stackId,grantId:grant.grantId,amount:whole(grant.amount)});
  }
 }
}
/** Central contribution mutation; authored objectives only grant. Removal/run reset
 * own lifetime cleanup. Explicit consumption uses consumeCompletedStackBank. Returns delta. */
export function setCompletedStackCount(c: Creature, relicId: string, stackId: string, count: number): number {
 if(!Number.isFinite(count))return 0;
 const target=completedStackState(c,relicId,stackId);if(!target)return 0;
 const {owner,track,state}=target;
 const next=Math.min(whole(stackRank(track.completedStack?.maxStacks,owner.active.level)),whole(count)+externalCompletedStacks(state)),delta=next-state.completedStacks;
 if(!delta)return 0;
 state.completedStacks=next;
 emitCombatTelemetry({type:"counter",creature:c,key:`${delta>0?"completedStacksGenerated":"completedStacksRemoved"}:${relicId}:${stackId}`,amount:Math.abs(delta)});
 refreshStackBasedEffects(c);
 return delta;
}
/** Consumes exactly one owned contribution, before any triggered action can re-enter.
 * Explicit consumption also clears this track's partial progress, never other contributors. */
export function consumeCompletedStackBank(c: Creature, relicId: string, stackId: string): number {
 const owner=runtime(c).owners.get(relicId);
 const tracks=owner?.active.relic.stacking?.filter(t=>t.enabled && t.completedStack?.id===stackId) ?? [];
 if(!owner || tracks.length!==1)return 0;
 const state=owner.tracks.get(tracks[0].stackNameOrID);if(!state)return 0;
 const count=whole(state.completedStacks);
 resetLocalProgress(state);
 state.externalStackGrants={};
 setCompletedStackCount(c,relicId,stackId,0);
 return count;
}
export function calculateStackBasedValue(c: Creature, effect: RelicEffect, relicId: string, level: number, event: StackEvent = {}): number {
 const p = effect.parameters;
 if (effect.act !== "giveStatsBasedOnStack" || p.operation !== "multiply" || !p.stackId || !p.statGiven ||
     !conditionIsMet(c, effect, event.incomingHit, level,{target:event.target,event:event.facts}) || !evaluateCombatRule(effect.rules, {caster:c,target:event.target,event:event.facts,level})) return 0;
 const amount = getCompletedStackCount(c, p.stackId, p.stackRelicId) * stackRank(effect.values, level);
 return Number.isFinite(amount) ? Math.max(-LIMIT, Math.min(LIMIT, amount)) : 0;
}
/** Maintain one reversible contribution per equip effect. Apply only the delta;
 * never remove/re-add maximum-resource bonuses merely to recalculate them. */
export function refreshStackBasedEffects(c: Creature): boolean {
 let changed = false;
 c.withDeferredAbsorptionRecalculation(() => {
  for (const owner of runtime(c).owners.values()) {
   const wanted = new Set<string>();
   owner.active.effects.forEach((entry,index) => {
    const e=entry.effect, stat=e.parameters.statGiven;
    if(e.act!=="giveStatsBasedOnStack" || e.trigger!=="onEquipe" || !stat || !safeStat(c,stat))return;
    const id=`stackEffect:${index}`; wanted.add(`${id}:${stat}`);
    const next=calculateStackBasedValue(c,e,owner.active.relic.id,owner.active.level);
    const previous=owner.derived.grants.find(g=>g.rewardId===id && g.stat===stat)?.amount ?? 0;
    if(next!==previous)changed=true;
    changeGrant(c,owner.derived,id,stat,next);
   });
   for(const g of [...owner.derived.grants])if(!wanted.has(`${g.rewardId}:${g.stat}`)){if(g.amount)changed=true;changeGrant(c,owner.derived,g.rewardId,g.stat,0);}
  }
 });
 return changed;
}
/** Resource effects read completed stacks; they neither consume stacks nor change maxima. */
export function executeStackBasedEffect(c: Creature, effect: RelicEffect, relicId: string, level: number, event: StackEvent = {}) {
 const amount=calculateStackBasedValue(c,effect,relicId,level,event), stat=effect.parameters.statGiven ?? "";
 if(effect.trigger==="onEquipe")return amount; // registration owns application/cleanup
 if(!c.isAlive() || !(STACK_BASED_RESOURCE_TRIGGERS as readonly string[]).includes(effect.trigger) ||
    !(STACK_BASED_RESOURCE_STATS as readonly string[]).includes(stat) || amount<=0 ||
    !canEnterEffectNode(event.lineage,effectNodeId(c.id,relicId,runtime(c).owners.get(relicId)?.active.effects.findIndex(e=>e.effect===effect)??-1)))return undefined;
 const lineage=enterEffectNode(event.lineage,effectNodeId(c.id,relicId,runtime(c).owners.get(relicId)?.active.effects.findIndex(e=>e.effect===effect)??-1),relicId,"stackBasedEffect")!;
 const applied=withHealingContext(c,{source:c,reason:"relic",sourceId:relicId,lineage},()=>
  stat==="currentMana" ? c.gainMana(amount) : stat==="currentHp" ? c.gainHealth(amount) : stat==="currentShield" ? c.gainShield(amount) : c.gainSpellShields(amount));
 return {kind:"stat" as const,stat,amount,applied};
}
/** Completed-event adapter. Auto attacks (including extras) reach this exactly
 * once through recordAutoAttack, not again through legacy Room/TestArea dispatch. */
export function triggerStackResourceEffects(c: Creature, trigger: RelicTrigger, event: StackEvent = {}) {
 if(!c.isAlive() || !(STACK_BASED_RESOURCE_TRIGGERS as readonly string[]).includes(trigger))return;
 const r=runtime(c);
 for(const owner of Array.from(r.owners.values())){
  const id=owner.active.relic.id;
  {for(const entry of owner.active.effects)if(["giveStatsBasedOnStack","grantStacks"].includes(entry.effect.act) && entry.effect.trigger===trigger){
   if(entry.effect.act==="grantStacks"){
    const node=effectNodeId(c.id,id,owner.active.effects.indexOf(entry));
    if(!canEnterEffectNode(event.lineage,node))continue;
    const reservation=reserveEffectInternalCooldown(c,entry,owner.active.level,event.now);
    if(reservation===null)continue;
    const lineage=enterEffectNode(event.lineage,node,id,"grantStacks")!;
    const e=entry.effect, view=objectiveCreature(c,event);
    if(e.parameters.stackId && e.parameters.stackRelicId && conditionIsMet(view,e,event.incomingHit,owner.active.level,{target:event.target,event:event.facts}) && evaluateCombatRule(e.rules,{caster:view,target:event.target,event:event.facts,level:owner.active.level})) {
     const applied=withHealingContext(c,{source:c,reason:"relic",sourceId:id,lineage},()=>grantOwnedCompletedStacks(c,owner,`effect:${owner.active.effects.indexOf(entry)}`,e.parameters.stackRelicId!,e.parameters.stackId!,stackRank(e.values,owner.active.level)));
     if(applied>0)emitRelicProc(c,owner.active.relic);
     else rollbackEffectInternalCooldown(entry,reservation);
    }
    else rollbackEffectInternalCooldown(entry,reservation);
    continue;
   }
   const reservation=reserveEffectInternalCooldown(c,entry,owner.active.level,event.now);
   if(reservation===null)continue;
   const result=executeStackBasedEffect(c,entry.effect,id,owner.active.level,event);
   if(result && typeof result==="object" && result.applied>0)emitRelicProc(c,owner.active.relic);
   else rollbackEffectInternalCooldown(entry,reservation);
  }}
 }
}
function syncContinuous(c: Creature, owner: Owner, t: RelicStackTrack, s: StackTrackState) {
 const needed = Math.max(1, whole(stackRank(t.stacksNeedForObjectiv, owner.active.level)));
 const units = Math.min(cap(t, owner.active.level), Math.floor(s.currentStacks / needed));
 s.rewardCount = units;
 for (const g of [...s.grants]) if (!t.rewardPerObjective.some(reward => reward.kind === "stat" && reward.id === g.rewardId && reward.stat === g.stat)) changeGrant(c, s, g.rewardId, g.stat, 0);
 for (const reward of t.rewardPerObjective) if (reward.kind === "stat") {
   const magnitude = stackRank(reward.values, owner.active.level) * units;
   const maximum = Math.max(0, stackRank(reward.maxGranted, owner.active.level, LIMIT));
   changeGrant(c, s, reward.id, reward.stat, Math.sign(magnitude) * Math.min(maximum, Math.abs(magnitude)));
 }
}
export function registerStackingRelic(c: Creature, active: ActiveRelicState, enqueue: Enqueue) {
 const r = runtime(c), previous = r.owners.get(active.relic.id);
 if (previous?.active === active) return;
 if (previous) unregisterStackingRelic(c, previous.active);
 const tracks = new Map<string, StackTrackState>(), owner: Owner = { active, tracks, derived: {grants:[]}, outgoingStackGrants: new Map(), spellEntries: new Map(), enqueue };
 r.owners.set(active.relic.id, owner);
 for (const t of active.relic.stacking ?? []) {
   if (!t.enabled || tracks.has(t.stackNameOrID)) continue;
   const saved = r.pending?.relics?.[active.relic.id]?.[t.stackNameOrID];
   const s = fresh(t, active.level);
   if (saved) {
     s.currentStacks = Math.min(whole(stackRank(t.maxStacks, active.level)), nonnegative(saved.currentStacks));
     s.rewardCount = whole(saved.rewardCount);
     if(t.objective && saved.objective) s.objective = cleanObjectiveState(saved.objective, t);
     if(t.completedStack){
       // v140/v141 only saved objective activations, not owned stack banks.
       // Convert recorded activations; do not invent pre-tracking attacks.
       const historical=saved.completedStacks === undefined ? s.rewardCount * Math.max(1,whole(stackRank(t.completedStack.stacksPerObjective,active.level,1))) : saved.completedStacks;
       s.completedStacks=Math.min(whole(stackRank(t.completedStack.maxStacks,active.level)),whole(historical));
       s.externalStackGrants=Object.fromEntries(Object.entries(saved.externalStackGrants??{}).flatMap(([key,grant])=>{
        const candidate=grant as Partial<ExternalStackGrant>;
        return typeof candidate.sourceRelicId==="string"&&typeof candidate.grantId==="string"&&typeof candidate.amount==="number"&&Number.isFinite(candidate.amount)&&candidate.amount>0 ? [[key,{sourceRelicId:candidate.sourceRelicId,grantId:candidate.grantId,amount:Math.min(s.completedStacks,whole(candidate.amount))}]] : [];
       }));
       if(saved.completedStacks===undefined)s.rewardCount=Math.min(s.rewardCount,cap(t,active.level));
     }
     s.timerRemainingMs = Math.min(s.timerRemainingMs, remainingTime(saved.timerRemainingMs));
     for(const reward of t.rewardPerObjective)if(reward.kind === "spell")s.spellCooldowns[reward.id]=remainingTime(saved.spellCooldowns?.[reward.id]);
     // Clean snapshots exclude these contributions; rebuild each exactly once.
     for (const g of Array.isArray(saved.grants) ? saved.grants : []) if (typeof g.rewardId === "string" && typeof g.stat === "string" && typeof g.amount === "number" && Number.isFinite(g.amount) && t.rewardPerObjective.some(reward=>reward.kind==="stat" && reward.id===g.rewardId && reward.stat===g.stat)) changeGrant(c, s, g.rewardId, g.stat, Math.max(-LIMIT, Math.min(LIMIT, g.amount)));
   }
   if (t.objective && s.objective) syncProgress(s);
   tracks.set(t.stackNameOrID, s);
   for (const reward of t.rewardPerObjective) if (reward.kind === "spell") {
     const entry: ActiveRelicEffectState = { relicId: active.relic.id, effect: { trigger: "onActivate", act: "castSpell", parameters: {}, values: [0], spell: reward.spell }, stackCooldown: { state:s,rewardId:reward.id } };
     owner.spellEntries.set(`${t.stackNameOrID}:${reward.id}`, entry);
     // Existing aura, cancellation and removal paths own this inert entry.
     active.effects.push(entry);
   }
   if (t.stackRewardMode === "continuous") syncContinuous(c, owner, t, s);
 }
 if (r.pending?.relics) delete r.pending.relics[active.relic.id];
 rebuildOutgoingStackGrants(c);
 refreshStackBasedEffects(c);
}
export function unregisterStackingRelic(c: Creature, active: ActiveRelicState) {
 const r = runtime(c), owner = r.owners.get(active.relic.id);
 if (owner?.active !== active) return;
 for(const grant of owner.outgoingStackGrants.values())removeOwnedCompletedStacks(c,active.relic.id,grant);
 owner.outgoingStackGrants.clear();
 for (const s of owner.tracks.values()) clearGrants(c, s);
 clearGrants(c,owner.derived);
 r.owners.delete(active.relic.id);
 refreshStackBasedEffects(c);
}
function award(c: Creature, owner: Owner, t: RelicStackTrack, s: StackTrackState, reward: StackReward, event: StackEvent, parent: CastLineage) {
 const lineage=enterEffectNode(parent,effectNodeId(c.id,owner.active.relic.id,`stack:${t.stackNameOrID}:reward:${reward.id}`),owner.active.relic.id,"stackReward");
 if(!lineage)return;
 return withHealingContext(c,{source:c,reason:"relic",sourceId:owner.active.relic.id,lineage},()=>{
 const level = owner.active.level, facts = Object.fromEntries(Object.entries(event.facts ?? {}).filter((p): p is [string, number] => typeof p[1] === "number" && Number.isFinite(p[1])));
 if (reward.kind === "stat") {
   const old = s.grants.find(g => g.rewardId === reward.id && g.stat === reward.stat)?.amount ?? 0;
   const amount = old + stackRank(reward.values, level), maximum = Math.max(0, stackRank(reward.maxGranted, level, LIMIT));
   changeGrant(c, s, reward.id, reward.stat, Math.sign(amount) * Math.min(maximum, Math.abs(amount)));
 } else if (reward.kind === "resource") {
   const amount = resolveSpellAmount(c, reward.amount, level, facts);
   if (reward.resource === "mana") c.gainMana(amount, {reason:"nonRegen",sourceId:owner.active.relic.id,lineage});
   else c.gainHealth(amount, { source: c, reason: "relic", sourceId: owner.active.relic.id, lineage });
 } else if (reward.kind === "temporaryShield") {
   const duration = resolveSupportSpellDuration(c, stackRank(reward.durationSeconds, level), true);
   addTemporaryShield(c, resolveSpellEffectPower(c, "gainTemporaryShield", resolveSpellAmount(c, reward.amount, level, facts)), duration, owner.active.relic.id, event.now);
 } else {
   const entry = owner.spellEntries.get(`${t.stackNameOrID}:${reward.id}`);
   if (!entry || (s.spellCooldowns[reward.id] ?? 0) > 0) return;
   s.spellCooldowns[reward.id] = Math.max(.1, resolveCreatureSpellCooldown(c, stackRank(reward.spell.cooldown, level), getSpellScalingProfile(reward.spell))) * 1000;
   owner.enqueue(reward.spell, entry, event, lineage);
 }
 });
}
/** Deterministic generator order; reserve objectives before effects can emit events. */
export function notifyStackingEvent(c: Creature, name: StackEventName, event: StackEvent = {}) {
 if (!c.isAlive()) return;
 // Generators may count their own emitted actions; they never synchronously
 // emit actions themselves. Existing effect-chain guards remain downstream.
 notifyLocalObjectives(c, name, event);
 const r = runtime(c);
 for (const owner of Array.from(r.owners.values())) {
   const relicId = owner.active.relic.id;
   {
     for (const t of owner.active.relic.stacking ?? []) {
       const s = owner.tracks.get(t.stackNameOrID);
       if (t.objective || !t.enabled || !s || (t.completedStack && s.completedStacks >= whole(stackRank(t.completedStack.maxStacks,owner.active.level))) || (t.stackRewardMode === "once" && s.rewardCount > 0) || (t.stackRewardMode !== "continuous" && s.rewardCount >= cap(t, owner.active.level))) continue;
       let objectiveBudget = MAX_OBJECTIVES_PER_EVENT;
       for (const generator of t.generators) {
         if(t.completedStack && s.completedStacks>=whole(stackRank(t.completedStack.maxStacks,owner.active.level)))break;
         if (generator.event !== name || !conditionIsMet(c, generator, event.incomingHit, owner.active.level,{target:event.target,event:event.facts}) || !evaluateCombatRule(generator.rules, { caster: c, target: event.target, event: event.facts, level: owner.active.level })) continue;
         const addition = nonnegative(stackRank(generator.stacksPerTrigger ?? t.stacksPerTrigger, owner.active.level));
         if (addition <= 0) continue;
         const maximum = Math.max(1, whole(stackRank(t.maxStacks, owner.active.level))), needed = Math.max(1, whole(stackRank(t.stacksNeedForObjectiv, owner.active.level)));
         const old = s.currentStacks;
         let pool = Math.min(LIMIT, s.currentStacks + addition);
         if (t.stackOverflowMode === "discard_excess" || t.stackRewardMode === "continuous") pool = Math.min(maximum, pool);
         if (t.stackRewardMode === "continuous") {
           s.currentStacks = pool; syncContinuous(c, owner, t, s);
         } else {
           const available = t.stackRewardMode === "once" ? (s.rewardCount ? 0 : 1) : objectiveBudget;
           const bankCapacity=t.completedStack ? Math.ceil(Math.max(0,whole(stackRank(t.completedStack.maxStacks,owner.active.level))-s.completedStacks)/Math.max(1,whole(stackRank(t.completedStack.stacksPerObjective,owner.active.level,1)))) : MAX_OBJECTIVES_PER_EVENT;
           const count = Math.min(available, bankCapacity, Math.floor(pool / needed), Math.max(0, cap(t, owner.active.level) - s.rewardCount));
           s.rewardCount += count; objectiveBudget -= count;
           if(t.completedStack && count){
             setCompletedStackCount(c,relicId,t.completedStack.id,intrinsicCompletedStacks(s)+count*Math.max(1,whole(stackRank(t.completedStack.stacksPerObjective,owner.active.level,1))));
           }
           pool -= count * needed;
           if (count && (t.stackConsumeMode === "reset" || t.stackOverflowMode === "discard_remainder")) pool = 0;
           s.currentStacks = Math.min(maximum, Math.max(0, pool));
           const lineage=copyLineage(event.lineage);
           for (let i = 0; i < count; i++) for (const reward of t.rewardPerObjective) award(c, owner, t, s, reward, event, lineage);
           if (count) { emitCombatTelemetry({ type: "counter", creature: c, key: `stackRewards:${relicId}:${t.stackNameOrID}`, amount: count }); emitRelicProc(c, owner.active.relic); }
         }
         // Generated, not merely retained, stacks remain available to statistics.
         emitCombatTelemetry({ type: "counter", creature: c, key: `stacksGenerated:${relicId}:${t.stackNameOrID}`, amount: addition });
         if (t.stackRewardMode === "continuous" && s.currentStacks !== old) emitRelicProc(c, owner.active.relic);
       }
     }
   }
 }
 refreshStackBasedEffects(c);
 triggerStackResourceEffects(c,name as RelicTrigger,event);
}
function reset(c: Creature, boundary: "room_start" | "run_start" | "timer") {
 const r = runtime(c);
 for (const owner of r.owners.values()) for (const t of owner.active.relic.stacking ?? []) {
   const s = owner.tracks.get(t.stackNameOrID); if (!s) continue;
   const stacksReset = t.stackResetCondition === boundary || (boundary === "room_start" && t.currentStackScope === "room") || (boundary === "run_start" && t.currentStackScope !== "relic");
   if (boundary === "run_start" || t.rewardResetCondition === boundary) { clearGrants(c, s); s.rewardCount = 0; s.spellCooldowns = {}; }
   if (boundary === "run_start") { s.completedStacks = 0; s.externalStackGrants={}; }
   if (stacksReset || boundary === "run_start") { s.currentStacks = 0; s.objective = undefined; }
   if (stacksReset || boundary === "run_start") s.timerRemainingMs = Math.max(.1, stackRank(t.timerResetSeconds, owner.active.level, 1)) * 1000;
   if (t.stackRewardMode === "continuous") syncContinuous(c, owner, t, s);
 }
 refreshStackBasedEffects(c);
}
/** Same room checkpoint resumes its stacks, timer and completion receipt. */
export function beginStackingRoom(c: Creature, roomId: string) {
 const r = runtime(c); if (r.roomId === roomId) return;
 r.roomId = roomId; r.completedRoomId = undefined; r.roomDamage = 0; r.roomHpDamage = 0; reset(c, "room_start");
}
export function resetStackingRun(c: Creature) { const r = runtime(c); r.roomId = undefined; r.completedRoomId = undefined; r.roomDamage = 0; r.roomHpDamage = 0; reset(c, "run_start"); }
export function recordStackingDamage(c: Creature, total: number, hp: number) { const r = runtime(c); r.roomDamage += nonnegative(total); r.roomHpDamage += nonnegative(hp); }
export function completeStackingRoom(c: Creature, roomId: string) {
 const r = runtime(c); if (!c.isAlive() || r.roomId !== roomId || r.completedRoomId === roomId) return;
 r.completedRoomId = roomId;
 notifyStackingEvent(c, "onRoomCompleted", { facts: { roomDamage: r.roomDamage, roomHpDamage: r.roomHpDamage } });
 notifyStackingEvent(c, "onRoomLeaving", { facts: { roomDamage: r.roomDamage, roomHpDamage: r.roomHpDamage } });
}
/** Time comes from visible active combat deltas, never offline wall-clock time. */
export function advanceStackingTime(c: Creature, seconds: number) {
 if (!c.isAlive() || !Number.isFinite(seconds) || seconds <= 0) return;
 advanceLocalObjectives(c, Math.min(seconds, .25));
 for (const owner of runtime(c).owners.values()) for (const t of owner.active.relic.stacking ?? []) {
   const s = owner.tracks.get(t.stackNameOrID); if (!s) continue;
   for(const id of Object.keys(s.spellCooldowns))s.spellCooldowns[id]=Math.max(0,s.spellCooldowns[id]-Math.min(seconds,.25)*1000);
   if(t.objective || t.stackResetCondition !== "timer") continue;
   s.timerRemainingMs -= Math.min(seconds, .25) * 1000;
   if (s.timerRemainingMs <= 0) { s.currentStacks = 0; s.timerRemainingMs = Math.max(.1, stackRank(t.timerResetSeconds, owner.active.level, 1)) * 1000; if (t.stackRewardMode === "continuous") syncContinuous(c, owner, t, s); }
 }
}
export function snapshotStacking(c: Creature): StackingSnapshot {
 const r = runtime(c);
 return { version: 3, derivedGrants:Object.fromEntries(Array.from(r.owners,([id,owner])=>[id,structuredClone(owner.derived.grants)])), resources: { hp:c.stats.currentHp,mana:c.stats.currentMana,shield:c.stats.currentShield,spellShields:c.stats.currentSpellShields,absorbed:Object.fromEntries(Object.entries(c.stats.elements).map(([key,value])=>[key,value.currentAbsorbedPower])) }, roomId: r.roomId, completedRoomId: r.completedRoomId, roomDamage: r.roomDamage, roomHpDamage: r.roomHpDamage, relics: Object.fromEntries(Array.from(r.owners, ([id, owner]) => [id, Object.fromEntries(Array.from(owner.tracks, ([key, s]) => [key, structuredClone(s)]))])) };
}
/** Called before restoring stat buckets. Unknown legacy snapshots start empty. */
export function restoreStackingSnapshot(c: Creature, saved?: StackingSnapshot) {
 const r = runtime(c);
 for (const owner of r.owners.values()) {for (const s of owner.tracks.values()) clearGrants(c, s);clearGrants(c,owner.derived);}
 r.owners.clear(); r.busy.clear();
 r.pending = saved && (saved.version === 1 || saved.version === 2 || saved.version === 3) ? structuredClone(saved) : undefined;
 r.roomId = r.pending?.roomId; r.completedRoomId = r.pending?.completedRoomId;
 r.roomDamage = nonnegative(r.pending?.roomDamage); r.roomHpDamage = nonnegative(r.pending?.roomHpDamage);
}
/** After ALL relics are registered, restore pools against the final capacities.
 * Stripping maximum-HP/mana/control grants from a COPY must not consume resources. */
export function finalizeStackingRestore(c: Creature) { return c.withResourceReconstruction(()=>finalizeStackingRestoreInternal(c)); }
function finalizeStackingRestoreInternal(c: Creature) {
 const r=runtime(c),resources=r.pending?.resources;
 if(!resources){refreshStackBasedEffects(c);return;}
 const finite=(value:unknown)=>typeof value==="number" && Number.isFinite(value)?Math.max(0,value):0;
 // Let conditional formulas see the original saved pools, not clean-copy clamp loss.
 // No resource event is emitted; clamp only after owned capacities are finalized.
 c.stats.currentHp=finite(resources.hp);c.stats.currentMana=finite(resources.mana);
 c.stats.currentShield=finite(resources.shield);c.stats.currentSpellShields=finite(resources.spellShields);
 for(const [element,value] of Object.entries(c.stats.elements))value.currentAbsorbedPower=finite(resources.absorbed?.[element]);
 refreshStackBasedEffects(c);
 c.stats.currentHp=Math.min(finite(resources.hp),Math.max(0,c.stats.maxHp));
 c.stats.currentMana=Math.min(finite(resources.mana),Math.max(0,c.stats.maxMana));
 c.stats.currentShield=Math.min(finite(resources.shield),Math.max(0,c.stats.maxShield));
 c.stats.currentSpellShields=Math.min(finite(resources.spellShields),Math.max(0,c.stats.maxSpellShields));
 for(const [element,value] of Object.entries(c.stats.elements))value.currentAbsorbedPower=Math.min(finite(resources.absorbed?.[element]),Math.max(0,value.maxAbsorbedPower));
 delete r.pending!.resources;
}
/** A copy is stripped for saving; the live creature is never changed. */
export function stripStackingGrants(original: Creature, copy: Creature) { return copy.withResourceReconstruction(()=>stripStackingGrantsInternal(original,copy)); }
function stripStackingGrantsInternal(original: Creature, copy: Creature) {
 for (const owner of runtime(original).owners.values()) {
  for (const s of [...owner.tracks.values(),owner.derived]) for (const g of s.grants) if (safeStat(copy, g.stat)) copy.changeStat(g.stat, -g.amount);
 }
}
/** Preserve historical earned amounts across upgrades; continuous rewards rebase. */
export function preserveStackingForUpgrade(c: Creature, relicId: string): () => void {
 const saved = snapshotStacking(c).relics[relicId];
 return () => { if (saved) { const r = runtime(c); r.pending ??= { version: 2, roomDamage: r.roomDamage, roomHpDamage: r.roomHpDamage, relics: {} }; r.pending.relics[relicId] = saved; } };
}
export function getStackingProgress(c: Creature, relicId: string) {
 const owner = runtime(c).owners.get(relicId);
 return (owner?.active.relic.stacking ?? []).filter(t => t.enabled).map(t => ({ track: t, state: owner?.tracks.get(t.stackNameOrID), derivedGrants:owner?.derived.grants ?? [], level: owner?.active.level ?? 1 }));
}


// v152 objective accounting. Shared creature counters are never consumed/reset.
function localState(s: StackTrackState) {
 return s.objective ??= { targets: {}, idle: {} };
}
function cleanObjectiveState(input: NonNullable<StackTrackState["objective"]>, t: RelicStackTrack) {
 const result: NonNullable<StackTrackState["objective"]> = { targets: {}, idle: {} };
 for (const [key, value] of Object.entries(input.targets ?? {}).slice(0, 256)) {
  if (["__proto__", "constructor", "prototype"].includes(key)) continue;
  const samples = (value.samples ?? []).filter(x => Number.isFinite(x.amount) && x.amount > 0 && Number.isFinite(x.age) && x.age >= 0)
   .filter(x => !t.objective?.windowSeconds || x.age < t.objective.windowSeconds).slice(-4096)
   .map(x => ({ amount: nonnegative(x.amount), age: nonnegative(x.age) }));
  result.targets[key] = { samples, value: t.objective?.windowSeconds ? samples.reduce((a,x)=>a+x.amount,0) : nonnegative(value.value) };
 }
 for (const [key, value] of Object.entries(input.idle ?? {})) if (!["__proto__","prototype","constructor"].includes(key)) result.idle[key] = nonnegative(value);
 return result;
}
/** Conditions use committed event snapshots, never mutate the real resource pool. */
function objectiveCreature(c: Creature, event: StackEvent): Creature {
 const before = event.facts?.hpBeforeHeal;
 if (typeof before !== "number") return c;
 const view = Object.create(c) as Creature;
 view.stats = { ...c.stats, currentHp: before, maxHp: Number(event.facts?.maxHpAtHeal ?? c.stats.maxHp) };
 runtimes.set(view,runtime(c)); // snapshot conditions still read this creature's shared stack pool
 return view;
}
function eligible(c: Creature, owner: Owner, generator: RelicStackTrack["generators"][number], event: StackEvent) {
 const view = objectiveCreature(c, event);
 return conditionIsMet(view, generator, event.incomingHit, owner.active.level,{target:event.target,event:event.facts}) &&
  evaluateCombatRule(generator.rules, { caster: view, target: event.target, event: event.facts, level: owner.active.level });
}
function resetRuleMet(rule: StackResetRule | undefined, c: Creature, owner: Owner, s: StackTrackState, name?: StackEventName, event: StackEvent = {}): boolean {
 if (!rule) return false;
 if ("all" in rule) return rule.all.length > 0 && rule.all.every(x=>resetRuleMet(x,c,owner,s,name,event));
 if ("any" in rule) return rule.any.some(x=>resetRuleMet(x,c,owner,s,name,event));
 if ("idle" in rule) return (localState(s).idle[idleKey(rule.idle)] ?? 0) >= rule.idle.seconds;
 if ("event" in rule && rule.event !== name) return false;
 return evaluateCombatRule(rule.rules, { caster: objectiveCreature(c,event), target: event.target, event: event.facts, level: owner.active.level });
}
function resetLocalProgress(s: StackTrackState) { localState(s).targets = {}; s.currentStacks = 0; }
function targetProgress(s: StackTrackState, key: string): StackLocalProgress | undefined {
 const state = localState(s);
 if (["__proto__","constructor","prototype"].includes(key)) return undefined;
 if (!Object.hasOwn(state.targets, key)) {
  // A bounded number of live target histories, with visible diagnostics in docs.
  if (Object.keys(state.targets).length >= 256) return undefined;
  state.targets[key] = { value: 0, samples: [] };
 }
 return state.targets[key];
}
function syncProgress(s: StackTrackState) {
 // Display largest target's progress, not an invalid sum across targets.
 s.currentStacks = Math.max(0, ...Object.values(localState(s).targets).map(x=>x.value));
}
function consumeProgress(progress: StackLocalProgress, amount: number) {
 let remaining = amount;
 while (remaining > 0 && progress.samples.length) {
  const sample = progress.samples[0], used = Math.min(sample.amount, remaining);
  sample.amount -= used; remaining -= used;
  if (sample.amount <= 1e-9) progress.samples.shift();
 }
 progress.value = Math.max(0, progress.value - amount);
}
function finishLocalObjective(c: Creature, owner: Owner, t: RelicStackTrack, s: StackTrackState, progress: StackLocalProgress, budget: number): number {
 if (!t.objective || !t.completedStack) return 0;
 const level = owner.active.level, needed = Math.max(.001, stackRank(t.stacksNeedForObjectiv, level, 1));
 const payout = Math.max(1, whole(stackRank(t.completedStack.stacksPerObjective, level, 1)));
 const room = Math.max(0, whole(stackRank(t.completedStack.maxStacks, level)) - s.completedStacks);
 const configured = t.objective.progressBarLimit === -1 ? LIMIT : Math.max(1, whole(t.objective.progressBarLimit));
 const count = Math.min(Math.floor((progress.value + 1e-9) / needed), Math.ceil(room / payout), configured, budget);
 if (count <= 0) return 0;
 // Reserve/consume BEFORE refresh can cause another event. No direct stat grant.
 consumeProgress(progress, count * needed);
 if (!t.objective.retainExtraProgress) { progress.value = 0; progress.samples = []; }
 s.rewardCount += count;
 grantCompletedStacks(c, owner.active.relic.id, t.completedStack.id, count * payout);
 emitCombatTelemetry({ type: "counter", creature: c, key: `stackRewards:${owner.active.relic.id}:${t.stackNameOrID}`, amount: count });
 emitRelicProc(c, owner.active.relic);
 return count;
}
function notifyLocalObjectives(c: Creature, name: StackEventName, event: StackEvent) {
 for (const owner of Array.from(runtime(c).owners.values())) for (const t of owner.active.relic.stacking ?? []) {
  if (!t.enabled || !t.objective || !t.completedStack) continue;
  const s = owner.tracks.get(t.stackNameOrID); if (!s) continue;
  const local = localState(s);
  local.idle[name] = 0;
  for (const idle of idleResetClauses(t.objective.resetWhen)) if (idle.event===name && evaluateCombatRule(idle.rules,{caster:objectiveCreature(c,event),target:event.target,event:event.facts,level:owner.active.level})) local.idle[idleKey(idle)]=0;
  if (resetRuleMet(t.objective.resetWhen, c, owner, s, name, event)) resetLocalProgress(s);
  // Reset handlers still run at cap; no objective work is banked for later.
  if (s.completedStacks >= stackRank(t.completedStack.maxStacks, owner.active.level) || t.objective.metric === "elapsed") continue;
  const key = t.objective.perTarget ? event.target?.id : "self"; if (!key) continue;
  let budget = t.objective.progressBarLimit === -1 ? LIMIT : Math.max(1, whole(t.objective.progressBarLimit));
  for (const generator of t.generators) {
   if (generator.event !== name || !eligible(c, owner, generator, event) || budget <= 0) continue;
   const amount = t.objective.metric === "amount" ? Number(readRuleValue(t.objective.amount ?? 0, { caster: objectiveCreature(c,event), target: event.target, event: event.facts, level: owner.active.level })) : stackRank(generator.stacksPerTrigger ?? t.stacksPerTrigger, owner.active.level, 1);
   if (!Number.isFinite(amount) || amount <= 0) continue;
   const progress = targetProgress(s,key); if (!progress) continue;
   // A single-instance objective never combines two smaller events. The pair
   // retainExtraProgress:false / progressBarLimit:1 defines this authored mode.
   const singleInstance = !t.objective.retainExtraProgress && t.objective.progressBarLimit === 1;
   if (singleInstance) { progress.value = 0; progress.samples = []; }
   const addition = Math.min(nonnegative(amount), LIMIT - progress.value);
   if (t.objective.windowSeconds) {
    // Never drop unexpired unspent samples and then recount global history.
    if (progress.samples.length >= 4096) continue;
    progress.samples.push({ amount: addition, age: 0 });
   }
   progress.value += addition;
   budget -= finishLocalObjective(c,owner,t,s,progress,budget);
   if (singleInstance) { progress.value = 0; progress.samples = []; }
   syncProgress(s);
  }
 }
}
type IdleClause = {event:StackEventName;seconds:number;rules?:CombatRule};
function idleKey(idle:IdleClause) { return idle.rules ? `${idle.event}:${JSON.stringify(idle.rules)}` : idle.event; }
function idleResetClauses(rule:StackResetRule|undefined):IdleClause[] {
 if(!rule)return [];
 if("idle" in rule)return [rule.idle];
 if("all" in rule)return rule.all.flatMap(idleResetClauses);
 if("any" in rule)return rule.any.flatMap(idleResetClauses);
 return [];
}
function advanceLocalObjectives(c: Creature, seconds: number) {
 for (const owner of runtime(c).owners.values()) for (const t of owner.active.relic.stacking ?? []) {
  if (!t.enabled || !t.objective || !t.completedStack) continue;
  const s = owner.tracks.get(t.stackNameOrID); if (!s) continue;
  const local = localState(s);
  for (const name of new Set(idleResetClauses(t.objective.resetWhen).map(idleKey))) local.idle[name] = (local.idle[name] ?? 0) + seconds;
  for (const [key, progress] of Object.entries(local.targets)) {
   if (t.objective.windowSeconds) {
    progress.samples.forEach(x=>x.age += seconds);
    progress.samples = progress.samples.filter(x=>x.age < t.objective!.windowSeconds!);
    progress.value = progress.samples.reduce((sum,x)=>sum+x.amount,0);
    if (progress.value <= 0) delete local.targets[key];
   }
  }
  if (resetRuleMet(t.objective.resetWhen,c,owner,s)) resetLocalProgress(s);
  if (t.objective.metric === "elapsed" && s.completedStacks < stackRank(t.completedStack.maxStacks,owner.active.level) && t.generators.some(g=>eligible(c,owner,g,{}))) {
   const progress = targetProgress(s,"self"); if (progress) {
    progress.value = nonnegative(progress.value + seconds);
    finishLocalObjective(c,owner,t,s,progress,LIMIT);
   }
  }
  syncProgress(s);
 }
}
/** A killed target's unfinished local history cannot be used for a replacement. */
export function forgetStackingTarget(c: Creature, targetId: string) {
 for (const owner of runtime(c).owners.values()) for (const [key,s] of owner.tracks) {
  const t=owner.active.relic.stacking?.find(x=>x.stackNameOrID===key);
  if(t?.objective?.perTarget && s.objective){delete s.objective.targets[targetId];syncProgress(s);}
 }
}
/** Final pre-restoration healing modifiers. Reading stacks never consumes them. */
export function modifyHealingByStacks(c: Creature, amount: number, phase?: "increase" | "absorb"): number {
 let result = amount;
 for (const owner of runtime(c).owners.values()) for (const entry of owner.active.effects) {
  const e=entry.effect;
  if(phase && e.parameters.healingMode !== phase) continue;
  if(e.act !== "modifyHealingBasedOnStack" || !e.parameters.stackId || !conditionIsMet(c,e,undefined,owner.active.level,{event:{effectiveHealing:result}}) || !evaluateCombatRule(e.rules,{caster:c,level:owner.active.level,event:{effectiveHealing:result}})) continue;
  const percent=getCompletedStackCount(c,e.parameters.stackId) * stackRank(e.values,owner.active.level);
  if(!Number.isFinite(percent))continue;
  result = e.parameters.healingMode === "absorb" ? result * (1-Math.min(100,Math.max(0,percent))/100) : result * (1+percent/100);
 }
 // Stack-count safety bounds must not cap unrelated ordinary healing offers.
 return Number.isFinite(result) ? Math.max(0,result) : 0;
}
