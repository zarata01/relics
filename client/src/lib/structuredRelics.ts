import { getCombatRoster } from "@/lib/combatRoster";
import { emitSpellAnimation } from "@/lib/spellAnimations";
import { effectNodeId, enterEffectNode, canEnterEffectNode } from "@/lib/effectLineage";
import { clearSecondaryDamage } from "@/lib/secondaryDamage";
import { subscribeShieldEnd, takeDamageShieldEnds } from "@/lib/shieldEvents";
import { applyTimedRelicBuff, refreshTransientRelicEffects, clearTransientRelicEffects, clearTransientRelicEffectsFromSource, transientBuffIndicators } from "@/lib/relicTransientEffects";
import { gainAutoChainCharge, clearAutoChain, autoChainIndicators } from "@/lib/autoChain";
import { gainRelicRoomReward, relicRoomType } from "@/lib/relicRoomRewards";
import { cloneSpellProgramForEcho } from "@/lib/spellPrograms";
import { conductivityBonus, rollConductivity } from "@/lib/conductivity";
import { applyDamageStatus, snapshotDamageStatus, type DamageStatusSnapshot } from "@/lib/damageStatusSystem";
import { FIRE_SPREAD, spreadBurn } from "@/lib/ailmentSystem";
import { readRuleValue } from "@/lib/combatRules";
import { grantInvulnerability, removeInvulnerabilitySource, clearInvulnerability } from "@/lib/battleProtection";
import { subscribeManaGain, subscribeHpLoss, subscribeShieldPointsLost } from "@/lib/resourceEvents";
import { DEFENDER_BATTLE_TRIGGERS, isCompletedResourceGain, type CompletedBattleTrigger } from "@shared/relicBattleCapabilities";
import { applyRelicResourceGain, executeFormulaResourceGain } from "@/lib/relicEffects/formulaResources";
import { executeCompletedResourceGain } from "@/lib/relicEffects/completedResources";
import { gameClock } from "@/lib/gameClock";
import { spellCastFacts, type SpellCastReceipt } from "@/lib/spellCastReceipt";
import { refundManaCost } from "@/lib/relicEffects/refundManaCost";
import { consumeCompletedStackBank, forgetStackingTarget, registerStackingRelic, unregisterStackingRelic, notifyStackingEvent, triggerStackResourceEffects, recordStackingDamage } from "@/lib/relicStacking";
import { STACK_EVENTS, type StackEventName } from "@/lib/relicStackingTypes";
import { getSpellScalingProfile } from "@/lib/spellCategories";
import { clearColdEffects, getColdStatusFacts, pruneColdEffects, subscribeColdApplied } from "@/lib/coldEffects";
import { clearCreatureDamageStatuses, getDamageStatusFacts, getDamageStatusIndicators, pruneOutgoingDamageStatuses, subscribeDamageStatusApplied } from "@/lib/damageStatusSystem";
import { addElementalShield, expireElementalShields } from "@/lib/elementalShields";
import { clearOutgoingAilments, getAilmentIndicators, getAilmentFacts, subscribeBurnApplied } from "@/lib/ailmentSystem";
import { resetHitDamageCombat } from "@/lib/hitDamageMarks";
import type { RelicSpellState } from "@/lib/relicSpellSystem";
import { subscribeManaSpent } from "@/lib/manaSpending";
import { subscribeHealing, withHealingContext } from "@/lib/healingEvents";
import type { Creature } from "@/lib/creature";
import type { ActiveRelicState, ActiveRelicEffectState } from "@/lib/relicEffects/runtime";
import type { RelicTrigger } from "@/lib/relicTypes";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import type { CastLineage, StructuredRelicMechanic } from "@/lib/structuredRelicTypes";
import { conditionIsMet } from "@/lib/relicEffects/conditions";
import { evaluateCombatRule } from "@/lib/combatRules";
import { getSpellLevelValue, resolveSpellAmount } from "@/lib/spellSystem";
import { resolveCreatureSpellCooldown } from "@/lib/spellScaling";
import { emitRelicProc } from "@/lib/relicProcEvents";
import { emitRelicActionResult } from "@/lib/relicEffects/actionEvents";
import { reserveEffectInternalCooldown, rollbackEffectInternalCooldown } from "@/lib/relicEffects/internalCooldown";
import { executeEventAct } from "@/lib/relicEffects/acts";
import { clearPeriodicAuras } from "@/lib/periodicAuras";
import { addTemporaryShield, expireTemporaryShields } from "@/lib/temporaryShields";
export type QueuedRelicCast = {kind:"spreadStatus";snapshot:DamageStatusSnapshot;target:Creature;rangeMeters:number;targets:number;source:ActiveRelicState;entry:ActiveRelicEffectState;lineage:CastLineage} |
 {kind:"chain";projectile:AutoAttackProjectile;from:Creature;source:ActiveRelicState;entry:ActiveRelicEffectState} |
 { kind: "spell"; spell: RelicSpellDefinition; target?: Creature; values?: Record<string, number | string>; level: number; source: ActiveRelicState; entry: ActiveRelicEffectState; lineage: CastLineage } |
  { kind: "echo"; projectiles: AutoAttackProjectile[]; dueAt: number; source: ActiveRelicState; entry: ActiveRelicEffectState };
type Status = { id: string; name: string; element: string; stacks: number; expiresAt: number; source: ActiveRelicState };
type Runtime = { active: Map<string, ActiveRelicState>; queue: QueuedRelicCast[]; statuses: Map<Creature, Map<string, Status>> };
const runtimes = new WeakMap<Creature, Runtime>();
function runtime(c: Creature): Runtime { let r = runtimes.get(c); if (!r) { r = {active:new Map(),queue:[],statuses:new Map()}; runtimes.set(c,r); } return r; }
/** These direct acts can consume any committed receipt. Spell/stack/structured
 * acts retain their own schedulers and interception actions retain their hit owner. */
const GENERIC_RECEIPT_ACTS = new Set(["addFlatStat", "gainFlatAmountStat", "reduceCooldown"]);
const DIRECT_ADAPTER_TRIGGERS = new Set<RelicTrigger>(["onAutoAttack", "onDodge", "onDash"]);
export function registerStructuredRelic(c: Creature, active: ActiveRelicState) {
  const previous=runtime(c).active.get(active.relic.id);
  if (previous && previous!==active) unregisterStructuredRelic(c,previous);
  runtime(c).active.set(active.relic.id, active);
  registerStackingRelic(c,active,(spell,entry,event,lineage)=>{
    const values=Object.fromEntries(Object.entries(event.facts ?? {}).filter((p):p is [string,number|string]=>typeof p[1]==="string" || (typeof p[1]==="number" && Number.isFinite(p[1]))));
    runtime(c).queue.push({kind:"spell",spell,entry,source:active,level:active.level,target:event.target,values,lineage});
  });
}
export function unregisterStructuredRelic(c: Creature, active: ActiveRelicState) {
  const r = runtime(c); if (r.active.get(active.relic.id) !== active) return;
  clearPeriodicAuras(c,active.relic.id);
  clearTransientRelicEffectsFromSource(active); clearAutoChain(c,active);
  removeInvulnerabilitySource(c,active);
  unregisterStackingRelic(c,active); r.active.delete(active.relic.id);
  r.queue = r.queue.filter(q => q.source !== active);
  for (const [target, statuses] of r.statuses) { for (const [key,s] of statuses) if (s.source === active) statuses.delete(key); if (!statuses.size) r.statuses.delete(target); }
  expireTemporaryShields(c, gameClock.wallNow(), active.relic.id);
  expireElementalShields(c, gameClock.wallNow(), active.relic.id);
}
export function resetStructuredCombat(c: Creature) { clearPeriodicAuras(c); clearSecondaryDamage(c); clearColdEffects(c); clearTransientRelicEffects(c); clearAutoChain(c); clearInvulnerability(c); clearCreatureDamageStatuses(c); clearOutgoingAilments(c); resetHitDamageCombat(c); const r = runtime(c); r.queue = []; r.statuses.clear(); for (const a of r.active.values()) for (const e of a.effects) {e.mechanicReadyAt = undefined;e.mechanicCooldownMs=undefined;e.mechanicState=undefined;e.spellState=undefined;} }
function isActive(c: Creature, active: ActiveRelicState) { return runtime(c).active.get(active.relic.id) === active; }
export function childLineage(parent: CastLineage | undefined, source: string, tag: string): CastLineage {
  return {nodeVisits:{...(parent?.nodeVisits??{})},depth:(parent?.depth ?? 0)+1,ancestors:[...(parent?.ancestors ?? []),source],tags:[...(parent?.tags ?? []),tag]};
}
type Event = { castReceipt?: SpellCastReceipt; caster: Creature; target?: Creature; projectiles?: AutoAttackProjectile[]; projectile?: AutoAttackProjectile; result?: HitResolution; lineage?: CastLineage; values?: Record<string,number|string>; now: number };
type ActionContext = Event & { active: ActiveRelicState; entry: ActiveRelicEffectState; mechanic: StructuredRelicMechanic };
export type StructuredActionHandler = (context: ActionContext) => boolean;
const MAX_STRUCTURED_SEQUENCE_DEPTH = 4;
function eventAmount(ctx: Event, key: string): number {
  const value = Number(ctx.values?.[key] ?? (ctx.result as unknown as Record<string, unknown> | undefined)?.[key] ?? ctx.result?.context.data[key] ?? 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}
const actions: Record<string, StructuredActionHandler> = {
  grantAlliesResource: ctx => {
    const m=ctx.mechanic;if(m.kind!=="grantAlliesResource")return false;
    const roster=getCombatRoster(ctx.caster),origin=roster?.position(ctx.caster);
    if(!roster || !origin || !Number.isFinite(roster.unitsPerMeter) || roster.unitsPerMeter<=0)return false;
    const amount=resolveSpellAmount(ctx.caster,m.amount,ctx.active.level,Object.fromEntries(Object.entries(ctx.values??{}).filter((pair):pair is [string,number]=>typeof pair[1]==="number" && Number.isFinite(pair[1]))));
    if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(m.rangeMeters)||m.rangeMeters<0)return false;
    const range=m.rangeMeters*roster.unitsPerMeter;let applied=false;
    for(const ally of new Set(roster.creatures())) {
      if(!ally.isAlive() || ally.team!==ctx.caster.team || (!m.includeSelf && ally===ctx.caster))continue;
      const position=roster.position(ally);if(!position || Math.hypot(position.x-origin.x,position.y-origin.y)>range)continue;
      const gained=withHealingContext(ally,{source:ctx.caster,reason:"relic",sourceId:ctx.active.relic.id,lineage:ctx.lineage},
        ()=>applyRelicResourceGain(ally,m.resource,amount));
      if(gained>0){applied=true;if(m.animation)emitSpellAnimation({caster:ally,animation:m.animation,center:{...position},radius:roster.unitsPerMeter*.65,element:"physical"});}
    }
    return applied;
  },
  grantAlliesTimedBuff: ctx => {
    const m=ctx.mechanic;if(m.kind!=="grantAlliesTimedBuff")return false;
    const roster=getCombatRoster(ctx.caster),origin=roster?.position(ctx.caster);
    if(!roster || !origin || !Number.isFinite(roster.unitsPerMeter) || roster.unitsPerMeter<=0)return false;
    const range=m.rangeMeters*roster.unitsPerMeter;let applied=false;
    for(const ally of new Set(roster.creatures())) {
      if(!ally.isAlive() || ally.team!==ctx.caster.team || (!m.includeSelf && ally===ctx.caster))continue;
      const position=roster.position(ally);if(!position || Math.hypot(position.x-origin.x,position.y-origin.y)>range)continue;
      applied=applyTimedRelicBuff(ally,ctx.active,ctx.entry,ctx.now,m)||applied;
    }
    return applied;
  },
  curseKiller: ctx => {
    const m=ctx.mechanic,target=ctx.target;
    return m.kind==="curseKiller" && !!target && applyDamageStatus(ctx.caster,target,m.statusId,{effectPercent:m.effectPercent?getSpellLevelValue(m.effectPercent,ctx.active.level):undefined,durationSeconds:m.durationSeconds?getSpellLevelValue(m.durationSeconds,ctx.active.level):undefined,lineage:childLineage(ctx.lineage,ctx.active.relic.id,"deathCurse"),allowDeadSource:true},ctx.now);
  },
  consumeStacksAndCast: ctx => {
    const m=ctx.mechanic;if(m.kind!=="consumeStacksAndCast" || m.spell.type!=="projectile" || m.spell.damageClass==="secondary")return false;
    const count=consumeCompletedStackBank(ctx.caster,ctx.active.relic.id,m.stackId);
    if(count<=0)return false;
    runtime(ctx.caster).queue.push({kind:"spell",spell:{...m.spell,damage:count,damages:undefined},
      target:ctx.target,values:{...ctx.values,consumedStacks:count},level:ctx.active.level,source:ctx.active,entry:ctx.entry,
      lineage:childLineage(ctx.lineage,ctx.active.relic.id,"consumedStackSpell")});
    return true;
  },
  grantTimedBuff:ctx=>applyTimedRelicBuff(ctx.caster,ctx.active,ctx.entry,ctx.now),
  armAutoChain:ctx=>gainAutoChainCharge(ctx.caster,ctx.active,ctx.entry),
  gainRoomReward:ctx=>{const m=ctx.mechanic;if(m.kind!=="gainRoomReward")return false;const v=readRuleValue(m.amount,{caster:ctx.caster,target:ctx.target,event:eventFacts(ctx),level:ctx.active.level});return typeof v==="number"&&gainRelicRoomReward(ctx.caster,m.currency,v);},
  castFormulaSpell:ctx=>{const m=ctx.mechanic;if(m.kind!=="castFormulaSpell")return false;const v=readRuleValue(m.amount,{caster:ctx.caster,target:ctx.target,event:eventFacts(ctx),level:ctx.active.level});if(typeof v!=="number"||!Number.isFinite(v)||v<=0)return false;runtime(ctx.caster).queue.push({kind:"spell",spell:{...m.spell,damage:v,damages:undefined},target:ctx.target,level:ctx.active.level,source:ctx.active,entry:ctx.entry,lineage:childLineage(ctx.lineage,ctx.active.relic.id,"formulaSpell")});return true;},
  applyDamageStatus:ctx=>{const m=ctx.mechanic;if(m.kind!=="applyDamageStatus")return false;const target=ctx.target;if(!target)return false;return applyDamageStatus(ctx.caster,target,m.statusId,{effectPercent:m.effectPercent?getSpellLevelValue(m.effectPercent,ctx.active.level):undefined,durationSeconds:m.durationSeconds?getSpellLevelValue(m.durationSeconds,ctx.active.level):undefined,lineage:childLineage(ctx.lineage,ctx.active.relic.id,"applyStatus")},ctx.now);},
  spreadDamageStatus:ctx=>{const m=ctx.mechanic;if(m.kind!=="spreadDamageStatus"||!ctx.target)return false;const snapshot=snapshotDamageStatus(ctx.target,m.statusId,ctx.now);if(!snapshot)return false;runtime(ctx.caster).queue.push({kind:"spreadStatus",snapshot,target:ctx.target,rangeMeters:m.rangeMeters,targets:m.targets,source:ctx.active,entry:ctx.entry,lineage:childLineage(ctx.lineage,ctx.active.relic.id,"statusSpread")});return true;},
  grantInvulnerability: ctx => ctx.mechanic.kind === "grantInvulnerability" && grantInvulnerability(ctx.caster,ctx.active,getSpellLevelValue(ctx.mechanic.durationSeconds,ctx.active.level),ctx.now),
  refundManaCost: ctx => ctx.mechanic.kind === "refundManaCost"
    && refundManaCost(ctx.caster, ctx.castReceipt, getSpellLevelValue(ctx.mechanic.percentages, ctx.active.level)) > 0,
  absorbHitDamage: ctx => {
    const m = ctx.mechanic;
    if (m.kind !== "absorbHitDamage" || !ctx.result || ctx.result.context.data.spellCountered) return false;
    const percent = getSpellLevelValue(m.percentages, ctx.active.level);
    if (!Number.isFinite(percent) || percent <= 0) return false;
    // These are the calculated pre-avoidance components, not the zero blocked
    // resource loss. Aggregate repeated element components before storage.
    const byElement = new Map<string, number>();
    for (const damage of ctx.result.context.originalDamages) {
      if (damage.damageType === "true" || !Number.isFinite(damage.amount) || damage.amount <= 0) continue;
      byElement.set(damage.element, (byElement.get(damage.element) ?? 0) + damage.amount);
    }
    let gained = 0;
    for (const [element, amount] of byElement) {
      // Unlike ordinary damage mitigation, conversion may exceed 100%.
      // Never read/write the creature's absorbPercent/absorbFlat modifiers.
      const power = amount * percent / 100;
      if (Number.isFinite(power)) gained += ctx.caster.absorb(power, element);
    }
    return gained > 0;
  },
  gainResource: ctx => {
    const m = ctx.mechanic; if (m.kind !== "gainResource") return false;
    const values = Object.fromEntries(Object.entries(ctx.values ?? {})
      .filter((pair): pair is [string, number] => typeof pair[1] === "number" && Number.isFinite(pair[1])));
    const amount = resolveSpellAmount(ctx.caster, m.amount, ctx.active.level, values);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    return applyRelicResourceGain(ctx.caster, m.resource, amount) > 0;
  },
  accumulateEvent: ctx => {
    const m = ctx.mechanic;
    if (m.kind !== "accumulateEvent") return false;
    const values = Object.fromEntries(Object.entries(ctx.values ?? {})
      .filter((pair): pair is [string, number] => typeof pair[1] === "number" && Number.isFinite(pair[1])));
    const threshold = resolveSpellAmount(ctx.caster, m.threshold, ctx.active.level, values);
    const amount = eventAmount(ctx, m.event);
    if (!Number.isFinite(threshold) || threshold <= 0 || amount <= 0) return false;
    const state = ctx.entry.mechanicState ??= { accumulated: 0 };
    // One threshold per event, capped bank, no catch-up avalanche or overflow farming.
    state.accumulated = Math.min(threshold, state.accumulated + amount);
    if (state.accumulated < threshold) return false;
    state.accumulated = 0;
    runtime(ctx.caster).queue.push({ kind: "spell", spell: m.onThreshold, target: ctx.target,
      values: { ...ctx.values, accumulatedEventAmount: threshold }, level: ctx.active.level,
      source: ctx.active, entry: ctx.entry, lineage: childLineage(ctx.lineage, ctx.active.relic.id, "eventThreshold") });
    return true;
  },
  echoSpell: ctx => {
    const m = ctx.mechanic; if (m.kind !== "echoSpell" || !ctx.projectiles?.length || ctx.projectiles.some(p=>p.damageClass==="secondary") || ctx.lineage?.tags.includes("echo")) return false;
    const factor = getSpellLevelValue(m.percentages,ctx.active.level)/100;
    // Clone an already resolved volley: never spend costs, reroll count or apply
    // outgoing damage modifiers a second time. Event ancestry is preserved.
    const copies = ctx.projectiles.filter(p => !p.delivery?.direct || p.spellProgram?.type === "areaWindow" || (p.spellProgram?.type === "chainBeam" && p.spellProgram.phase === "seed")).map(p => {
      const damages = p.damages.map(d => ({...d,amount:d.amount*factor}));
      return {...p,id:crypto.randomUUID(),spellProgram:cloneSpellProgramForEcho(p.spellProgram,factor),spellLifetime:{cancelled:false},createdAt:ctx.now,damages,totalDamage:damages.reduce((s,d)=>s+d.amount,0),
        delivery:p.delivery ? {...p.delivery,relicId:ctx.active.relic.id} : {origin:"caster" as const,flight:"directional" as const,relicId:ctx.active.relic.id},
        lineage:childLineage(ctx.lineage,ctx.active.relic.id,"echo"),launchOrigin:p.launchOrigin ? {...p.launchOrigin}:undefined,
        castOrigin:undefined,aimPoint:p.aimPoint ? {...p.aimPoint}:undefined,
        returnBehavior:p.returnBehavior ? {...p.returnBehavior}:undefined};
    });
    if (!copies.length) return false;
    runtime(ctx.caster).queue.push({kind:"echo",projectiles:copies,dueAt:ctx.now+m.delaySeconds*1000,source:ctx.active,entry:ctx.entry}); return true;
  },
  addStatus: ctx => {
    const m = ctx.mechanic, target = ctx.target; if (m.kind !== "addStatus" || !target) return false;
    const r = runtime(ctx.caster), key = `${ctx.active.relic.id}:${m.status.id}`;
    let statuses = r.statuses.get(target); if (!statuses) { statuses=new Map();r.statuses.set(target,statuses); }
    const previous = statuses.get(key);
    const stacks = (previous && previous.expiresAt > ctx.now ? previous.stacks : 0)+Math.max(0,m.status.stacksPerHit);
    const status: Status = {...m.status,stacks,expiresAt:ctx.now+m.status.durationSeconds*1000,source:ctx.active};
    if (m.status.threshold > 0 && stacks >= m.status.threshold) {
      status.stacks = Math.max(0,stacks-Math.max(1,m.status.consume));
      r.queue.push({kind:"spell",spell:m.onThreshold,target,level:ctx.active.level,source:ctx.active,entry:ctx.entry,lineage:childLineage(ctx.lineage,ctx.active.relic.id,"statusBurst")});
    }
    if (status.stacks > 0 && target.isAlive()) statuses.set(key,status); else statuses.delete(key);
    return true;
  },
  grantTemporaryShield: ctx => {
    const m = ctx.mechanic; if (m.kind !== "grantTemporaryShield") return false;
    const value = eventAmount(ctx, m.amount.event);
    const amount = value*getSpellLevelValue(m.amount.percentages,ctx.active.level)/100;
    return addTemporaryShield(ctx.caster,amount,m.durationSeconds,ctx.active.relic.id,ctx.now)>0;
  },
  grantElementalShield: ctx => {
    const m = ctx.mechanic; if (m.kind !== "grantElementalShield") return false;
    const value = eventAmount(ctx, m.amount.event);
    const amount = value * getSpellLevelValue(m.amount.percentages, ctx.active.level) / 100;
    return addElementalShield(ctx.caster, m.element, amount, m.durationSeconds, ctx.active.relic.id, ctx.now) > 0;
  },
  gainResourceFromEvent: ctx => {
    const m=ctx.mechanic;if(m.kind!=="gainResourceFromEvent")return false;
    const value = eventAmount(ctx, m.amount.event);
    const amount=value*getSpellLevelValue(m.amount.percentages,ctx.active.level)/100;if(!Number.isFinite(amount)||amount<=0)return false;
    if(m.resource==="mana" || m.resource==="health" || m.resource==="shield" || m.resource==="spellShields")return applyRelicResourceGain(ctx.caster,m.resource,amount)>0;
    if(m.resource.startsWith("absorbedPower:"))return applyRelicResourceGain(ctx.caster,"absorbedPower",amount,m.resource.slice("absorbedPower:".length))>0;
    return false;
  },
  modifyProjectiles: ctx => {
    const m=ctx.mechanic; if (m.kind !== "modifyProjectiles" || !ctx.projectiles?.length) return false;
    let applied=false;
    for (const p of ctx.projectiles) if (!p.delivery?.direct && !p.returnBehavior) {
      p.returnBehavior={damagePercent:getSpellLevelValue(m.returning.percentages,ctx.active.level),maxTravelSeconds:m.returning.maxTravelSeconds,sourceRelicId:ctx.active.relic.id}; applied=true;
    }
    // This is a passive modification. Its proc silhouette appears on the turn.
    return applied;
  },
};
/** Execute typed composition, never arbitrary nested acts. Steps share the
 * parent event context, execute in declaration order, and are bounded to
 * prevent recursive data from creating unbounded synchronous work. */
function executeStructuredAction(context: ActionContext, depth = 1): boolean {
  const mechanic = context.mechanic;
  if (mechanic.kind !== "sequence") return actions[mechanic.kind]?.(context) ?? false;
  if (depth > MAX_STRUCTURED_SEQUENCE_DEPTH) return false;
  let applied = false;
  for (const step of mechanic.steps) {
    if (!evaluateCombatRule(step.rules, { caster: context.caster, target: context.target, event: eventFacts(context), level: context.active.level })) continue;
    applied = executeStructuredAction({ ...context, mechanic: step.mechanic }, depth + 1) || applied;
  }
  return applied;
}
export function registerStructuredRelicAction(kind: string, handler: StructuredActionHandler) { actions[kind]=handler; }
function eventFacts(event: Event): Record<string,unknown> {
  return {roomType:relicRoomType(event.caster),...event.values,...(event.castReceipt ? spellCastFacts(event.castReceipt) : {}),damage:event.result?.context.data.damageFacts,
      hitElements:event.projectile?.hitCategory === "damageOverTime" ? [] : event.projectile?.kind==="spell" ? event.projectile.spellElements ?? [] : [...new Set(event.result?.context.originalDamages.filter(d=>d.amount>=1).map(d=>d.element) ?? [])],
      spellElements:event.projectile?.spellElements ?? event.projectiles?.flatMap(p=>p.spellElements ?? []) ?? [],
      actualResourceDamage:event.result?.context.data.actualResourceDamageByElement ?? {},
      dotFullDamage:event.projectile?.dotFullDamage,targetStatuses:event.target?getTargetStatusFacts(event.caster,event.target,event.now):{},kind:event.projectile?.kind ?? (event.castReceipt || event.projectiles?.length ? "spell" : "none"),
      projectile:event.projectile ? !event.projectile.delivery?.direct : !!event.projectiles?.some(p=>!p.delivery?.direct),
      universalShieldDamage:Number(event.result?.context.data.universalShieldDamage ?? 0),
      shieldBeforeHit:Number(event.result?.context.data.shieldBeforeHit ?? 0),shieldAfterHit:Number(event.result?.context.data.shieldAfterHit ?? 0),
      manaDamage:event.result?.manaDamage ?? 0,manaSpent:event.castReceipt ? event.castReceipt.paid.mana ?? 0 : event.values?.manaSpent ?? event.result?.manaSpent ?? 0,
      absorbedDamage:event.result?.absorbedDamage ?? 0,
      storedAbsorbedPower:Number(event.result?.context.data.storedAbsorbedPower ?? 0),
      absorbedByElement:event.result?.context.data.absorbedByElement ?? {},
      storedAbsorbedPowerByElement:event.result?.context.data.storedAbsorbedPowerByElement ?? {},
      hpDamage:event.result?.hpDamage ?? 0,shieldDamage:event.result?.shieldDamage ?? 0,totalDamage:event.result?.totalDamage ?? 0,
      landed:event.result ? event.result.status !== "dodged" : false,
      damageClass:(event.projectile??event.projectiles?.[0])?.damageClass??"primary", secondaryDamage:(event.projectile??event.projectiles?.[0])?.damageClass==="secondary",
      hitDamage: !!event.projectile && event.projectile.hitCategory !== "damageOverTime",
      // Read the resolver snapshot, not ailments newly applied by this very hit.
      targetWasFrozen: event.result?.context.data.frozenAtHitStart === true,
      hitPowerBeforeMitigation: event.projectile?.hitCategory === "damageOverTime" ? 0 : event.result?.context.totalOriginalDamage ?? 0,
      originalSpellHit: event.projectile?.kind === "spell" && event.projectile.hitCategory !== "damageOverTime" && event.projectile.damageClass !== "secondary"
        && !(event.lineage?.tags ?? []).some(tag => ["echo","relicTrigger","structuredAction","formulaSpell","statusBurst","stackReward","periodicSpell","relicSpell","eventThreshold"].includes(tag)),
      damageByElement:event.result?.context.data.damageByElement ?? {},
      hpDamageByElement:event.result?.context.data.hpDamageByElement ?? {},
      damageTaken:Number(event.result?.context.data.damageTaken ?? event.values?.damageTaken ?? 0),
      damageAmount:(event.result?.hpDamage ?? 0)+(event.result?.shieldDamage ?? 0),
      trueDamage:event.result?.damages.filter(d=>d.damageType==="true").reduce((sum,d)=>sum+d.amount,0) ?? 0,
      elements:event.result?.context.originalDamages.filter(d=>d.amount>0 && d.damageType!=="true").map(d=>d.element) ?? event.projectile?.damages.filter(d=>d.amount>0 && d.damageType!=="true").map(d=>d.element) ?? event.projectiles?.flatMap(p=>p.damages.filter(d=>d.amount>0 && d.damageType!=="true").map(d=>d.element)) ?? [],
      castId:event.castReceipt?.id ?? event.projectile?.castId ?? event.projectiles?.[0]?.castId,
      spellId:event.castReceipt?.spellId ?? event.projectile?.spellId ?? event.projectiles?.[0]?.spellId,phase:event.projectile?.phase ?? "outward",tags:event.lineage?.tags ?? [],depth:event.lineage?.depth ?? 0};
}
function dispatch(trigger: RelicTrigger, event: Event) {
  if (!event.caster.isAlive() && trigger!=="onDeath") return;
  const facts=eventFacts(event);
  const incomingHit=event.projectile && (DEFENDER_BATTLE_TRIGGERS as readonly string[]).includes(trigger) ? {
    projectile:event.projectile,
    projectileSpeed:Number(event.result?.context.data.incomingProjectileSpeed ?? event.projectile.speed),
    ownerMoveSpeed:Number(event.result?.context.data.ownerMoveSpeed ?? event.caster.stats.moveSpeed),
  } : undefined;
  if ((STACK_EVENTS as readonly string[]).includes(trigger)) notifyStackingEvent(event.caster,trigger as StackEventName,{target:event.target,lineage:event.lineage,facts,now:event.now,incomingHit});
  if(trigger==="onSpellCast")triggerStackResourceEffects(event.caster,trigger,{target:event.target,lineage:event.lineage,facts,now:event.now});
  for (const active of Array.from(runtime(event.caster).active.values())) for (const entry of active.effects) {
    if (!isActive(event.caster,active)) break;
    // A finalized corpse cannot enqueue normal casts, revive itself or earn resources.
    // Only immediate living-recipient effects have a real posthumous executor.
    // A sequence is schema-limited to those same leaf mechanics.
    if(trigger==="onDeath" && (entry.effect.act!=="structured" || !["grantAlliesResource","grantAlliesTimedBuff","curseKiller","sequence"].includes(entry.effect.mechanic?.kind??"")))continue;
    if (entry.effect.trigger === trigger && entry.effect.mechanic?.kind === "gainResourceByFormula") {
      executeFormulaResourceGain(active,entry,{creature:event.caster,target:event.target,facts,incomingHit,lineage:event.lineage,now:event.now});
      continue;
    }
    if (entry.effect.trigger === trigger && isCompletedResourceGain(entry.effect)) {
      executeCompletedResourceGain(active,entry,{creature:event.caster,target:event.target,trigger:trigger as CompletedBattleTrigger,facts,incomingHit,lineage:event.lineage,now:event.now});
      continue;
    }
    if (entry.effect.trigger === trigger && GENERIC_RECEIPT_ACTS.has(entry.effect.act) && !DIRECT_ADAPTER_TRIGGERS.has(trigger)) {
      const node = effectNodeId(event.caster.id, active.relic.id, active.effects.indexOf(entry));
      if (!canEnterEffectNode(event.lineage, node)) continue;
      const reservation=reserveEffectInternalCooldown(event.caster,entry,active.level,event.now);
      if(reservation===null)continue;
      const lineage = enterEffectNode(event.lineage, node, active.relic.id, "genericDirectAction")!;
      const result = executeEventAct({ creature: event.caster, target: event.target, event: facts, incomingHit, lineage, effect: entry.effect, level: active.level, relicId: active.relic.id, trigger });
      if (result && typeof result === "object" && "kind" in result && result.kind === "reduceCooldown") emitRelicActionResult(event.caster, active.relic, result);
      if (result && typeof result === "object" && "applied" in result && result.applied > 0) emitRelicProc(event.caster, active.relic);
      if (!result || (typeof result === "object" && "applied" in result && result.applied <= 0)) rollbackEffectInternalCooldown(entry,reservation);
      continue;
    }
    if (entry.effect.trigger === trigger && entry.effect.act === "castSpell" && entry.effect.spell &&
      canEnterEffectNode(event.lineage,effectNodeId(event.caster.id,active.relic.id,active.effects.indexOf(entry))) &&
      conditionIsMet(event.caster,entry.effect,incomingHit,active.level,{target:event.target,event:facts}) && evaluateCombatRule(entry.effect.rules,{caster:event.caster,target:event.target,event:facts,level:active.level})) {
      const state:RelicSpellState=entry.spellState ??= {readyAt:0,auras:[]};
      if(event.now>=state.readyAt && !state.pending){state.pending=true;state.pendingTarget=event.target;state.pendingValues=Object.fromEntries(Object.entries(facts).filter((pair): pair is [string, number|string] => typeof pair[1] === "string" || (typeof pair[1] === "number" && Number.isFinite(pair[1]))));state.pendingLineage=enterEffectNode(event.lineage,effectNodeId(event.caster.id,active.relic.id,active.effects.indexOf(entry)),active.relic.id,"relicTrigger");}
      continue;
    }
    const m=entry.effect.mechanic;
    if((event.projectile??event.projectiles?.[0])?.damageClass==="secondary"&&(m?.kind==="applyDamageStatus"||m?.kind==="spreadDamageStatus"))continue;
    if (entry.effect.trigger !== trigger || !m || (event.now < (entry.mechanicReadyAt ?? 0))) continue;
    const node=effectNodeId(event.caster.id,active.relic.id,active.effects.indexOf(entry));
    if (!canEnterEffectNode(event.lineage,node)) continue;
    if (!conditionIsMet(event.caster,entry.effect,incomingHit,active.level,{target:event.target,event:facts})) continue;
    if (!evaluateCombatRule(entry.effect.rules,{caster:event.caster,target:event.target,event:facts,level:active.level})) continue;
    // Reserve before actions: a resource gain can synchronously emit another event.
    // Branch-local node counters bound replay without a global depth cutoff.
    const previousReadyAt = entry.mechanicReadyAt, previousCooldown = entry.mechanicCooldownMs;
    if ("cooldown" in m) {
      entry.mechanicCooldownMs=Math.max(0,resolveCreatureSpellCooldown(event.caster,getSpellLevelValue(m.cooldown,active.level),"onThreshold" in m ? getSpellScalingProfile(m.onThreshold) : m.kind==="castFormulaSpell" ? getSpellScalingProfile(m.spell) : undefined))*1000;
      entry.mechanicReadyAt=event.now+entry.mechanicCooldownMs;
    }
    const actionLineage = enterEffectNode(event.lineage,node,active.relic.id,"structuredAction")!;
    const actionValues = event.castReceipt ? Object.fromEntries(Object.entries(facts).filter((pair): pair is [string, number|string] =>
      typeof pair[1] === "string" || (typeof pair[1] === "number" && Number.isFinite(pair[1])))) : event.values;
    const applied = withHealingContext(event.caster, { source: event.caster, reason: "relic",
      sourceId: active.relic.id, lineage: actionLineage },
      () => executeStructuredAction({...event,lineage:actionLineage,values:actionValues,active,entry,mechanic:m}));
    if (!applied) {
      entry.mechanicReadyAt = previousReadyAt; entry.mechanicCooldownMs = previousCooldown;
      continue;
    }
    if (m.kind === "grantAlliesResource" || m.kind === "grantInvulnerability" || m.kind === "refundManaCost" || m.kind === "grantTemporaryShield" || m.kind === "grantElementalShield" || m.kind === "gainResourceFromEvent" || m.kind === "gainResource" || m.kind === "absorbHitDamage") emitRelicProc(event.caster,active.relic);
  }
}
/**
 * Publishes a committed trigger that has no hit/cast receipt of its own.
 * Event producers use this for facts such as a successful dash; the regular
 * effect runtime still owns ordinary action results such as cooldown changes.
 */
export function notifyRelicTrigger(caster: Creature, trigger: RelicTrigger, target?: Creature) {
  dispatch(trigger, { caster, target, now: gameClock.wallNow() });
}
/** Only the new formula resource mechanic uses these extra routes. Existing
 * structured kinds and stack event notifications are not replayed here. */
export function notifyFormulaResourcePulse(caster: Creature, trigger: "onAutoAttack" | "periodically", target?: Creature) {
  if (!caster.isAlive()) return;
  const now = gameClock.wallNow();
  if (trigger === "periodically") dispatchPeriodicProtection(caster,now);
  for (const active of Array.from(runtime(caster).active.values())) for (const entry of active.effects) {
    if (!isActive(caster,active)) break;
    if (entry.effect.trigger === trigger && entry.effect.mechanic?.kind === "gainResourceByFormula")
      executeFormulaResourceGain(active,entry,{creature:caster,target,now});
  }
}
/** Only the dedicated protection mechanic opts into periodic condition polling.
 * Per-entry reservation prevents a true condition firing again before cooldown. */
function dispatchPeriodicProtection(caster: Creature, now: number) {
  for (const active of Array.from(runtime(caster).active.values())) for (const entry of active.effects) {
    const m=entry.effect.mechanic;
    if(!isActive(caster,active) || entry.effect.trigger!=="periodically" || m?.kind!=="grantInvulnerability" || now<(entry.mechanicReadyAt??0))continue;
    if(!conditionIsMet(caster,entry.effect,undefined,active.level) || !evaluateCombatRule(entry.effect.rules,{caster,level:active.level}))continue;
    const seconds=getSpellLevelValue(m.durationSeconds,active.level),cooldown=Math.max(0,resolveCreatureSpellCooldown(caster,getSpellLevelValue(m.cooldown,active.level)))*1000;
    if(!Number.isFinite(cooldown) || !grantInvulnerability(caster,active,seconds,now))continue;
    entry.mechanicReadyAt=now+cooldown;entry.mechanicCooldownMs=cooldown;emitRelicProc(caster,active.relic);
  }
}
/** First ready eligible source in stable active-map/effect order wins the group.
 * No healing, arbitrary actions, shared cooldown or consumption of later sources. */
export function tryPreventCreatureDeath(caster: Creature, target?: Creature, lineage?: CastLineage) {
  if(caster.stats.currentHp>0)return undefined;
  const now=gameClock.wallNow(),facts={hpAtFatalEvent:caster.stats.currentHp,maxHpAtFatalEvent:caster.stats.maxHp};
  for(const active of Array.from(runtime(caster).active.values()))for(const entry of active.effects){
    const m=entry.effect.mechanic;
    if(!isActive(caster,active) || entry.effect.trigger!=="onBeforeDeath" || m?.kind!=="preventDeath" || m.group!=="deathPrevention" || now<(entry.mechanicReadyAt??0))continue;
    if(!canEnterEffectNode(lineage,effectNodeId(caster.id,active.relic.id,active.effects.indexOf(entry))) || !conditionIsMet(caster,entry.effect,undefined,active.level,{target,event:facts}) || !evaluateCombatRule(entry.effect.rules,{caster,target,event:facts,level:active.level}))continue;
    const seconds=getSpellLevelValue(m.invulnerabilitySeconds,active.level),cooldown=Math.max(0,resolveCreatureSpellCooldown(caster,getSpellLevelValue(m.cooldown,active.level)))*1000;
    if(!Number.isFinite(seconds) || seconds<0 || !Number.isFinite(cooldown))continue;
    entry.mechanicCooldownMs=cooldown;entry.mechanicReadyAt=now+cooldown;
    const hpPercent=m.healthPercent ? getSpellLevelValue(m.healthPercent,active.level) : undefined;
    caster.stats.currentHp=hpPercent === undefined ? 1 : Math.max(1,Math.min(caster.stats.maxHp,caster.stats.maxHp*hpPercent/100));
    if(m.manaPercent!==undefined){const manaPercent=getSpellLevelValue(m.manaPercent,active.level);if(Number.isFinite(manaPercent))caster.stats.currentMana=Math.max(caster.stats.currentMana,Math.min(caster.stats.maxMana,caster.stats.maxMana*manaPercent/100));}
    if(seconds>0)grantInvulnerability(caster,active,seconds,now);
    emitRelicProc(caster,active.relic);return active.relic.name;
  }
  return undefined;
}

/** Successful action route: instant/support casts and echoes count once;
 * pulses/return legs/misses never create another cast receipt. */
const deliveredCastReceipts = new WeakSet<SpellCastReceipt>();
export function notifySuccessfulSpellCast(caster: Creature, receipt: SpellCastReceipt,
  target?: Creature, lineage?: CastLineage) {
  if (deliveredCastReceipts.has(receipt)) return;
  deliveredCastReceipts.add(receipt);
  dispatch("onSuccessfulSpellCast", { caster, target, lineage, castReceipt: receipt, now: receipt.now });
}
export function notifySpellCast(caster: Creature, projectiles: AutoAttackProjectile[], target?: Creature, now=gameClock.wallNow()) {
  if (!projectiles.length) return;
  // Apply passive delivery mutations before echo snapshots are taken, independent
  // of equip order. Existing lineage prevents copies from echoing recursively.
  const active=Array.from(runtime(caster).active.values());
  const modifiers=active.flatMap(a=>a.effects.filter(e=>e.effect.trigger==="onSpellCast" && e.effect.mechanic?.kind==="modifyProjectiles").map(e=>({a,e})));
  for (const {a,e} of modifiers) {
    const facts=eventFacts({caster,target,projectiles,lineage:projectiles[0].lineage,now});
    if (conditionIsMet(caster,e.effect,undefined,a.level,{target,event:facts}) && projectiles.every(p=>p.damageClass!=="secondary") && canEnterEffectNode(projectiles[0].lineage,effectNodeId(caster.id,a.relic.id,a.effects.indexOf(e))) && evaluateCombatRule(e.effect.rules,{caster,target,event:facts,level:a.level})) actions.modifyProjectiles({caster,target,projectiles,now,active:a,entry:e,mechanic:e.effect.mechanic!});
  }
  dispatch("onSpellCast",{caster,target,projectiles,lineage:projectiles[0].lineage,now});
}
/** Avoidance events are real completed rolls, never incoming-hit guesses.
 * Countered spells are NOT ordinary blocks and must not trigger block rewards. */
export function notifyAvoidedHit(projectile: AutoAttackProjectile, target: Creature, result: HitResolution, now=gameClock.wallNow()) {
  if (result.context.data.spellCountered || projectile.hitCategory === "damageOverTime") return;
  const trigger = result.status === "dodged" ? "onDodge" : result.status === "blocked" ? "onBlock" : undefined;
  if (trigger) dispatch(trigger, { caster: target, target: projectile.attacker, projectile, result,
    lineage: projectile.lineage, now, values: { incomingDamage: result.context.totalOriginalDamage } });
  if (trigger === "onBlock") {notifyStackHitFacts(projectile,target,result,now);queueAutoChain(projectile,target);}
}
/** Called once by processCreatureDeath, after rescue decisions and before cleanup. */
export function notifyCreatureDied(creature: Creature, killer?: Creature, lineage?: CastLineage, now=gameClock.wallNow()) {
  if(creature.isAlive())return;
  dispatch("onDeath",{caster:creature,target:killer,lineage,now});
}
export function notifyCreatureKilled(killer: Creature, victim: Creature, lineage?: CastLineage, now=gameClock.wallNow(), hit?: {projectile:AutoAttackProjectile;result:HitResolution}) {
  if (killer === victim || killer.team === victim.team || !killer.isAlive()) return;
  dispatch("onKill", { caster: killer, target: victim, lineage:lineage ?? hit?.projectile.lineage, now, projectile:hit?.projectile,result:hit?.result,
    values: { targetMaxHp: victim.stats.maxHp, ...(hit ? {killingHitDamage:hit.result.context.totalOriginalDamage} : {}), ...(hit?.projectile.dotFullDamage !== undefined ? {killingDotFullDamage:hit.projectile.dotFullDamage} : {}) } });
  forgetStackingTarget(killer,victim.id);
}
/** One envelope per committed resolution; components do not multiply event count. */
function notifyStackHitFacts(projectile: AutoAttackProjectile, target: Creature, result: HitResolution, now: number) {
 const dot=projectile.hitCategory === "damageOverTime", facts=eventFacts({caster:projectile.attacker,target,projectile,result,now});
 const outgoing={target,lineage:projectile.lineage,now,facts}, self=projectile.attacker===target;
 if (!dot && result.status !== "dodged") {
  if(!self)notifyStackingEvent(projectile.attacker,"onHitLanded",outgoing);
  if(!self && projectile.kind !== "spell")notifyStackingEvent(projectile.attacker,"onAutoAttackHit",outgoing);
  notifyStackingEvent(target,"onHitTaken",{target:projectile.attacker,lineage:projectile.lineage,now,facts});
 }
 if(!self && result.hpDamage + result.shieldDamage > 0){
  notifyStackingEvent(projectile.attacker,"onDamageInstance",outgoing);
  if(!dot)notifyStackingEvent(projectile.attacker,"onHitDamage",outgoing);
 }
 if(!self && result.hpDamage > 0)notifyStackingEvent(projectile.attacker,"onHpDamageDealt",outgoing);
 if(!target.isAlive())forgetStackingTarget(projectile.attacker,target.id);
}
export function notifyResolvedHit(projectile: AutoAttackProjectile,target: Creature,result: HitResolution,now=gameClock.wallNow()) {
  const damageTaken=Number(result.context.data.damageTaken ?? result.hpDamage+result.manaSpent);
  recordStackingDamage(target,damageTaken,result.hpDamage);
  notifyStackHitFacts(projectile,target,result,now);
  queueAutoChain(projectile,target);
  tryFireSpread(projectile,target,result,now);
  if (projectile.attacker!==target && projectile.kind==="spell" && projectile.hitCategory !== "damageOverTime") dispatch("onSpellHit",{caster:projectile.attacker,target,projectile,result,lineage:projectile.lineage,now});
  // Use committed resource-loss scalars, not later live pool values. Lethal
  // target events are suppressed by dispatch; the living attacker may still react.
  if (projectile.attacker!==target && result.totalDamage > 0) dispatch("onDamageDealt", {caster:projectile.attacker,target,projectile,result,lineage:projectile.lineage,now});
  // Completed mitigation receipt, not a power-storage or healing-absorption event.
  if (result.absorbedDamage > 0) dispatch("onDamageAbsorbed", {caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now});
  if (result.reducedDamage > 0) dispatch("onDamageReduced", {caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now});
  const shieldValues = {
    universalShieldDamage: Number(result.context.data.universalShieldDamage ?? 0),
    shieldBeforeHit: Number(result.context.data.shieldBeforeHit ?? 0),
    shieldAfterHit: Number(result.context.data.shieldAfterHit ?? 0),
  };
  if (result.shieldDamage > 0) dispatch("onShieldDamageTaken", {caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now,values:shieldValues});
  notifyDamageShieldEnds(projectile,target,result,now);
  if (damageTaken>0) dispatch("onDamageTaken",{caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now});
  if (result.hpDamage>0) dispatch("onHpDamageTaken",{caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now});
}
function tryFireSpread(projectile:AutoAttackProjectile,target:Creature,result:HitResolution,now:number){
 const chance=Math.min(100,Math.max(0,Number(projectile.attacker.stats.burnSpreadChance??0)+(projectile.burnModifiers?.spreadChance??0)));
 if(result.context.data.fireSpreadEligible!==true||projectile.damageClass==="secondary"||!Number.isFinite(chance)||Math.random()*100>=chance)return;
 const roster=getCombatRoster(projectile.attacker),origin=roster?.position(target);if(!roster||!origin)return;
 const range=FIRE_SPREAD.rangeMeters*roster.unitsPerMeter;
 const targets=roster.creatures().filter(other=>other.isAlive()&&other.team===target.team&&other!==target).filter(other=>{const point=roster.position(other);return !!point&&Math.hypot(point.x-origin.x,point.y-origin.y)<=range;});
 if(spreadBurn(projectile.attacker,target,targets,now)>0)emitSpellAnimation({caster:projectile.attacker,center:{...origin},radius:range,element:"fire",animation:{id:"furnace-bloom",durationMs:650}});
}
function queueAutoChain(projectile:AutoAttackProjectile,from:Creature){
 const chain=projectile.autoChain;if(!chain||projectile.kind!=="auto-attack"||projectile.phase==="returning")return;
 const conductivityReady=(chain.conductivityBounces??0)<conductivityBonus(projectile).maximumBonusBounces&&rollConductivity(projectile,from);chain.conductivityReady=conductivityReady;
 if(chain.remaining<=0&&!conductivityReady)return;
 const source=runtime(projectile.attacker).active.get(chain.sourceRelicId);const entry=source?.effects.find(e=>e.effect.mechanic?.kind==="armAutoChain");if(source&&entry)runtime(projectile.attacker).queue.push({kind:"chain",projectile,from,source,entry});
}
export function getEnemyRewardBonus(owners:Creature[],victim:Creature,currency:"soulShards"|"bloodShards",facts?:Record<string,unknown>){
 let total=0;for(const caster of owners)if(caster.isAlive()&&caster.team!==victim.team)for(const active of runtime(caster).active.values())for(const entry of active.effects){const m=entry.effect.mechanic;if(m?.kind!=="modifyEnemyReward"||m.currency!==currency)continue;const event={targetStatuses:facts??getTargetStatusFacts(caster,victim)};if(conditionIsMet(caster,entry.effect,undefined,active.level,{target:victim,event})&&evaluateCombatRule(entry.effect.rules,{caster,target:victim,event,level:active.level}))total+=getSpellLevelValue(m.percentages,active.level);}
 return Math.max(0,total);
}
export function drainStructuredRelicQueue(caster: Creature, now=gameClock.wallNow()) {
  const r=runtime(caster); refreshTransientRelicEffects(caster,r.active.values(),now); pruneColdEffects(caster,now); pruneOutgoingDamageStatuses(caster,now); expireTemporaryShields(caster,now); expireElementalShields(caster,now);
  for (const a of r.active.values()) for (const e of a.effects) {
    const m=e.effect.mechanic;if(!m || !("cooldown" in m))continue;
    const next=Math.max(0,resolveCreatureSpellCooldown(caster,getSpellLevelValue(m.cooldown,a.level),"onThreshold" in m ? getSpellScalingProfile(m.onThreshold) : m.kind==="castFormulaSpell" ? getSpellScalingProfile(m.spell) : undefined))*1000;
    if(e.mechanicCooldownMs && e.mechanicCooldownMs!==next && (e.mechanicReadyAt??0)>now) e.mechanicReadyAt=now+((e.mechanicReadyAt??now)-now)*next/e.mechanicCooldownMs;
    e.mechanicCooldownMs=next;
  }
  for (const [target,list] of r.statuses) {
    for (const [key,s] of list) if (!target.isAlive() || s.expiresAt<=now || !isActive(caster,s.source)) list.delete(key);
    if (!list.size) r.statuses.delete(target);
  }
  if (!caster.isAlive()) {r.queue=[];return [];} // Finalized death, not a pending fatal hit, owns cooldown cleanup.
  const due: QueuedRelicCast[]=[]; const later: QueuedRelicCast[]=[];
  for (const q of r.queue) if (isActive(caster,q.source)) { if (q.kind==="echo" && q.dueAt>now) later.push(q); else due.push(q); }
  r.queue=later;return due;
}
export function announceStructuredProc(caster: Creature, active: ActiveRelicState) { if (isActive(caster,active)) emitRelicProc(caster,active.relic); }
export function announceProjectileReturn(p: AutoAttackProjectile) { const id=p.returnBehavior?.sourceRelicId; const a=id?runtime(p.attacker).active.get(id):undefined; if (a) emitRelicProc(p.attacker,a.relic); }
export function getCasterStatusIndicators(caster: Creature,now=gameClock.wallNow()) {
  const ailmentIndicators=getAilmentIndicators(caster,now).filter(status=>status.id!=="bleed");
  return [...autoChainIndicators(caster),...transientBuffIndicators(caster,now), ...getDamageStatusIndicators(caster,now), ...ailmentIndicators, ...Array.from(runtime(caster).statuses.entries()).flatMap(([target,list])=>Array.from(list.values()).filter(s=>s.expiresAt>now && target.isAlive()).map(s=>({target,name:s.name,element:s.element,stacks:s.stacks})))];
}

export function notifyDamageShieldEnds(projectile:AutoAttackProjectile,target:Creature,result:HitResolution,now=gameClock.wallNow()){
 for(const shield of takeDamageShieldEnds(target))dispatch("onShieldBroken",{caster:target,target:projectile.attacker,projectile,result,lineage:projectile.lineage,now,values:{shieldId:shield.id,shieldType:shield.type,shieldEndReason:shield.reason,shieldSourceId:shield.sourceId??"",shieldElement:shield.element??"",shieldAmount:shield.amount}});
}
subscribeShieldEnd(shield=>dispatch("onShieldBroken",{caster:shield.creature,now:gameClock.wallNow(),values:{shieldId:shield.id,shieldType:shield.type,shieldEndReason:shield.reason,shieldSourceId:shield.sourceId??"",shieldElement:shield.element??"",shieldAmount:shield.amount}}));

subscribeBurnApplied(event=>dispatch("onAilmentApplied",{caster:event.source,target:event.target,lineage:event.lineage,now:event.now,
  values:{ailmentId:event.id,newApplication:event.newApplication?1:0,burnDamage:event.damage,burnDamagePerTick:event.damagePerTick,burnDurationSeconds:event.durationSeconds,burnTickIntervalSeconds:event.intervalSeconds}}));

subscribeColdApplied(event=>{
 const values={ailmentId:event.id,ailmentEffectPercent:event.strength,freezePower:event.power,ailmentDurationSeconds:event.durationSeconds,newApplication:event.newApplication?1:0};
 dispatch("onAilmentApplied",{caster:event.source,target:event.target,lineage:event.lineage,values,now:event.now});
 dispatch("onAilmentReceived",{caster:event.target,target:event.source,lineage:event.lineage,values,now:event.now});
});

subscribeDamageStatusApplied(event=>{
 const values={ailmentId:event.id,ailmentEffectPercent:event.effectiveEffectPercent,ailmentDurationSeconds:event.durationSeconds,newApplication:event.newApplication?1:0,effectIncreased:event.effectIncreased?1:0};
 dispatch("onAilmentApplied",{caster:event.source,target:event.target,lineage:event.lineage,values,now:event.now});
 dispatch("onAilmentReceived",{caster:event.target,target:event.source,lineage:event.lineage,values,now:event.now});
});

subscribeManaSpent(event=>dispatch("onManaSpent",{caster:event.creature,lineage:event.lineage,values:{manaSpent:event.amount,manaSpendReason:event.reason},now:gameClock.wallNow()}));

subscribeManaGain(receipt => {
  const event:Event={caster:receipt.creature,lineage:receipt.lineage,now:gameClock.wallNow(),values:{manaOffered:receipt.offered,manaGained:receipt.gained,manaOverflow:receipt.overflow,manaBeforeGain:receipt.before,manaAfterGain:receipt.after,maxManaAtGain:receipt.maximum,manaGainReason:receipt.reason,manaGainSourceId:receipt.sourceId??""}};
  dispatch("onManaOffered",event);
  if(receipt.gained>0){dispatch("onManaGained",event);dispatch(receipt.reason==="regen"?"onManaRegenerated":"onManaGainedNonRegen",event);}
});
subscribeShieldPointsLost(receipt => dispatch("onShieldPointsLost",{caster:receipt.creature,lineage:receipt.lineage,now:gameClock.wallNow(),
 values:{shieldPointsLost:receipt.amount,shieldPointsBeforeLoss:receipt.before,shieldPointsAfterLoss:receipt.after,
 shieldPointsLossReason:receipt.reason,shieldPointsLossSourceId:receipt.sourceId??""}}));
subscribeHpLoss(receipt => dispatch("onHpLost",{caster:receipt.creature,lineage:receipt.lineage,now:gameClock.wallNow(),values:{hpLost:receipt.amount,hpBeforeLoss:receipt.before,hpAfterLoss:receipt.after,maxHpAtLoss:receipt.maximum,hpLossReason:receipt.reason,hpLossSourceId:receipt.sourceId??""}}));

subscribeHealing(receipt => {
  const event: Event = { caster: receipt.creature, target: receipt.source, lineage: receipt.lineage, now: receipt.now,
    values: { healing: receipt.healing, overheal: receipt.overheal, requestedHealing: receipt.requested,
      receivedHealing: receipt.received, effectiveHealing: receipt.effective, suppressedHealing: receipt.suppressedHealing, potentialOverheal: receipt.potentialOverheal, healingAllowed: receipt.healingAllowed ? 1 : 0, hpBeforeHeal: receipt.hpBefore, hpAfterHeal: receipt.hpAfter,
      maxHpAtHeal: receipt.maxHp, healReason: receipt.reason, healSourceId: receipt.sourceId ?? "" } };
  // Attempt processing survives HP suppression; source/ancestry rules still apply.
  dispatch("onHealingAttempt", event);
  // Actual/overheal triggers use the same immutable offer snapshot.
  if (receipt.healing > 0) dispatch("onHeal", event);
  if (receipt.overheal > 0) dispatch("onOverheal", event);
});

/** Live target ailments from any source; ownAilments is explicit source ownership. */
export function getTargetStatusFacts(caster: Creature, target: Creature, now=gameClock.wallNow()) {
  return {...getColdStatusFacts(target,now), ...getDamageStatusFacts(target,now), ...getAilmentFacts(undefined,target,now), ownAilments:getAilmentFacts(caster,target,now), ...Object.fromEntries(Array.from(runtime(caster).statuses.get(target)?.values() ?? []).filter(status=>status.expiresAt>now)
    .map(status=>[status.id,{name:status.name,element:status.element,stacks:status.stacks,expiresAt:status.expiresAt}]))};
}
