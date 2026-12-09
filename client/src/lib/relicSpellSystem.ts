import { collectPeriodicAuraTicks, startPeriodicAura } from "@/lib/periodicAuras";
import { effectNodeId, enterEffectNode } from "@/lib/effectLineage";
import { takeThermalShatters, takeFrozenShatters, createSecondaryHit, createFrozenShatterShard, SHATTER_DEFINITION, FROZEN_SHATTER_DEFINITION } from "@/lib/secondaryDamage";
import { gameClock } from "@/lib/gameClock";
import { getSpellScalingProfile, resolveAreaSpellHits, resolveSupportSpellDuration } from "@/lib/spellCategories";
import { collectAilmentTicks } from "@/lib/ailmentSystem";
import { withManaSpendLineage } from "@/lib/manaSpending";
import { evaluateCombatRule } from "@/lib/combatRules";
import {emitCombatTelemetry} from "@/lib/combatTelemetry";
import { applyDamageStatus } from "@/lib/damageStatusSystem";
import { childLineage, getTargetStatusFacts, notifySpellCast, notifySuccessfulSpellCast, drainStructuredRelicQueue, announceStructuredProc } from "@/lib/structuredRelics";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { Creature, CreatureElement } from "@/lib/creature";
import { emitResolvedSpellAnimation, emitSpellAnimation } from "@/lib/spellAnimations";
import { resolveSpellDistance, resolveRelicSpellCooldown, resolveSpellProjectileSpeed } from "@/lib/spellScaling";
import { createSpellVolley } from "@/lib/spellVolley";
import { createSpellProjectile, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { ActiveRelicState } from "@/lib/relicEffects/runtime";
import { conditionIsMet } from "@/lib/relicEffects/conditions";
import { cooldownReductionAmount, type ReduceCooldownResult } from "@/lib/relicEffects/reduceCooldown";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import { checkSpellCondition, executeSpellEffects, getSpellLevelValue, resolveSpellAmount, resolveSpellDamage } from "@/lib/spellSystem";
import { createSpellCastReceipt, snapshotCastMana } from "@/lib/spellCastReceipt";
import { buildSpellCostFacts, consumeSpellCostsDetailed, selectSpellResource } from "@/lib/spellCosts";
import { emitRelicProc } from "@/lib/relicProcEvents";
import { playSendSpellSound } from "@/lib/sounds";
import { conductivityBonus } from "@/lib/conductivity";

type Point = { x: number; y: number };
export type SpellCombatContext = { creatures: Creature[]; position: (creature: Creature) => Point | undefined; unitsPerMeter?: number };
type AuraState = { spellLifetime: { cancelled: boolean }; spell: RelicSpellDefinition; level: number; relicId: string; anchor?: Point; endAt: number; nextPulseAt: number; lineage?: CastLineage; values?: Record<string, number> };
export type RelicSpellState = { readyAt: number; lastCastAt?: number; effectiveCooldownMs?: number; pending?: boolean; pendingLineage?:CastLineage; pendingTarget?:Creature; pendingValues?:Record<string, number | string>; auras: AuraState[] };
const elements: CreatureElement[] = ["physical", "cold", "fire", "light"];
function distance(a?: Point, b?: Point) { return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity; }
function spellDistance(caster:Creature,spell:RelicSpellDefinition,base:number|number[],level:number,combat:SpellCombatContext){
 if(spell.damageClass!=="secondary")return resolveSpellDistance(caster,base,level,spell.distanceUnit,combat.unitsPerMeter,getSpellScalingProfile(spell));
 return Math.max(0,Array.isArray(base)?getSpellLevelValue(base,level):base)*(spell.distanceUnit==="meters"?(combat.unitsPerMeter??76):1);
}
function targetMatches(caster:Creature,target:Creature,spell:RelicSpellDefinition,level:number){
  return evaluateCombatRule(spell.targeting.rules,{caster,target,level,event:{targetStatuses:getTargetStatusFacts(caster,target)}});
}
function selectTargets(caster: Creature, spell: RelicSpellDefinition, combat: SpellCombatContext, level = 1): Creature[] {
  if (spell.targeting.mode === "self") return caster.isAlive() ? [caster] : [];
  const candidates = combat.creatures.filter(c => c !== caster && c.isAlive() && c.team !== caster.team && targetMatches(caster,c,spell,level) &&
    (spell.targeting.range === undefined || distance(combat.position(caster), combat.position(c)) <= spellDistance(caster,spell,spell.targeting.range,level,combat)));
  if (!candidates.length) return [];
  if (spell.targeting.mode === "allEnemies") return candidates;
  if (spell.targeting.mode === "nearestEnemy") return [candidates.reduce((best, c) => distance(combat.position(caster), combat.position(c)) < distance(combat.position(caster), combat.position(best)) ? c : best)];
  return [candidates[Math.floor(Math.random() * candidates.length)]];
}
function areaTargets(caster: Creature, spell: RelicSpellDefinition, combat: SpellCombatContext, center?: Point, level = 1) {
  const radius = spellDistance(caster,spell,spell.radius??150,level,combat);
  return combat.creatures.filter(c => c.isAlive() && c.team !== caster.team && targetMatches(caster,c,spell,level) && distance(center, combat.position(c)) <= radius);
}
function resolveDamageComponents(caster: Creature, spell: RelicSpellDefinition, level: number, values: Record<string, number> = {}) {
  const randomElement = spell.element === "random" ? elements[Math.floor(Math.random() * elements.length)] : spell.element ?? "light";
  const damages = spell.damages?.map(d => ({ element: d.element, amount: resolveSpellAmount(caster, d.amount, level, values) })) ?? [{ element: randomElement, amount: resolveSpellDamage(caster, spell, level, values) }];
  return damages;
}
function deliveries(caster: Creature, targets: Creature[], spell: RelicSpellDefinition, level: number, relicId: string, combat: SpellCombatContext,
  damages = resolveDamageComponents(caster, spell, level), spellLifetime = { cancelled: false }) {
  const result: AutoAttackProjectile[] = [];
  const randomElement = damages[0]?.element ?? "light";
  const profile = getSpellScalingProfile(spell);
  const hits = spell.damageClass==="secondary"?Math.max(1,Math.floor(getSpellLevelValue(spell.hits??[1],level))):resolveAreaSpellHits(caster,getSpellLevelValue(spell.hits ?? [1], level),profile);
  for (const target of new Set(targets)) {
    if (target.team === caster.team) continue;
    for (let hit = 0; hit < hits; hit++) {
      const volley = spell.type === "projectile"
        ? createSpellVolley(caster, target, { damageClass:spell.damageClass, spellId: spell.id, spellName: spell.name, spellScalingProfile:profile, element: randomElement,
            damage: 0, damages, speed: spell.damageClass==="secondary" ? Math.max(1,spell.delivery?.speed??720) : resolveSpellProjectileSpeed(caster, spell.delivery?.speed, spell.delivery?.speedScaling, level), projectileCount: spell.projectileCount,
            fixedProjectileCount: spell.damageClass === "secondary" || spell.modifierPolicy?.projectileCount === "fixed",
            launchPattern: spell.launchPattern,
            scatterAngleDegrees: spell.scatterAngleDegrees, projectileSpread:spell.projectileSpread, level })
        : [createSpellProjectile(caster, target, { damageClass:spell.damageClass, spellId: spell.id, spellName: spell.name, spellScalingProfile:profile, element: randomElement, damage: 0, damages: damages.map(d => ({ ...d })) })];
      // Area/aura hit counts are not multiplied by additional PROJECTILES.
      for (const projectile of volley) {
        if (spell.type !== "projectile") projectile.spellLifetime = spellLifetime;
        projectile.aimPoint = combat.position(target);
        projectile.castOrigin = combat.position(caster);
        projectile.delivery = { ...projectile.delivery, ...spell.delivery, flight: spell.delivery?.origin === "aboveTarget" ? "targeted" : spell.delivery?.flight ?? projectile.delivery?.flight, direct: spell.type !== "projectile", delayMs: hit * Math.max(0, spell.hitIntervalSeconds ?? 0.1) * 1000, relicId };
        result.push(projectile);
      }
    }
  }
  return result;
}
/** Casting is separated from delivery: every emitted hit is a creature-owned spell
 * and goes through createSpellProjectile's outgoing hooks and resolveCreatureHit. */
export function castRelicSpell(caster: Creature, originalSpell: RelicSpellDefinition, level: number, relicId: string, combat: SpellCombatContext, now = gameClock.wallNow(), event?: { target?: Creature; lineage?: CastLineage; values?: Record<string, number | string> }) {
  let spell = originalSpell;
  const lineage = event?.lineage?.ancestors.includes(relicId) ? event.lineage : childLineage(event?.lineage, relicId, "relicSpell");
  const eventValues: Record<string, number> = Object.fromEntries(Object.entries(event?.values ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1])));
  if(spell.damageClass==="secondary"&&spell.secondaryScaling){
    const scale=spell.secondaryScaling;
    spell={...spell,radius:scale.radius===undefined?spell.radius:resolveSpellAmount(caster,scale.radius,level,eventValues),
      targeting:{...spell.targeting,range:scale.range===undefined?spell.targeting.range:resolveSpellAmount(caster,scale.range,level,eventValues)},
      projectileCount:scale.projectileCount===undefined?spell.projectileCount:[resolveSpellAmount(caster,scale.projectileCount,level,eventValues)],
      delivery:{...spell.delivery,speed:scale.speed===undefined?spell.delivery?.speed:resolveSpellAmount(caster,scale.speed,level,eventValues)}};
  }
  if (!evaluateCombatRule(spell.rules, {caster,target:event?.target,level,event:event?.values})) return undefined;
  let selectedResource: string | undefined;
  if (spell.resourceSelection) {
    selectedResource=selectSpellResource(caster,spell.resourceSelection.prefix,spell.resourceSelection.minimum,now);
    if (!selectedResource) return undefined;
    spell={...spell,element:spell.element === "selectedElement" ? selectedResource.split(":").at(-1) : spell.element,
      costs:spell.costs?.map(c=>({...c,resource:c.resource === "selectedResource" ? selectedResource! : c.resource}))};
  }
  if (!caster.isAlive() || !checkSpellCondition(caster, spell.castCondition)) return undefined;
  const selected = spell.targeting.mode === "eventTarget" ? (event?.target && event.target.isAlive() && event.target.team !== caster.team && targetMatches(caster,event.target,spell,level) ? [event.target] : []) : selectTargets(caster, spell, combat, level);
  if (!selected.length) return undefined;
  const center = spell.center === "caster" || spell.targeting.mode === "self" ? combat.position(caster) : combat.position(selected[0]);
  if (!center && (spell.type === "aoe" || spell.animation)) return undefined;
  const radiusAtCast = spellDistance(caster,spell,spell.radius??150,level,combat);
  const targets = spell.type === "aoe" ? areaTargets(caster, spell, combat, center, level) : selected;
  // Snapshot resource-based damage before spending; no outgoing modifier hook,
  // hit, visual, or cooldown runs when the cost cannot be paid.
  let damageSnapshot = resolveDamageComponents(caster, spell, level, eventValues);
  let castValues = eventValues;
  const contextual = (amount: unknown) => !!amount && typeof amount === "object" && "context" in amount;
  const beforePayment = snapshotCastMana(caster);
  const receipt=withManaSpendLineage(caster,lineage,()=>consumeSpellCostsDetailed(caster,spell.costs,level,now,totals=> {
    // Resource preflight produces the exact proposed receipt. Validate all bound
    // damage BEFORE spending, while preserving pre-cost stat-based snapshots.
    const values={...eventValues,...buildSpellCostFacts(totals, selectedResource)};
    castValues = values;
    if (contextual(spell.damage)) damageSnapshot=[{element:damageSnapshot[0]?.element ?? "light",amount:resolveSpellDamage(caster,spell,level,values)}];
    if (spell.damages?.some(d=>contextual(d.amount))) damageSnapshot=spell.damages.map(d=>({element:d.element,amount:resolveSpellAmount(caster,d.amount,level,values)}));
    return damageSnapshot.every(d=>Number.isFinite(d.amount) && d.amount>=0)
      && [...(spell.effects ?? []), ...(spell.aura?.pulseEffects ?? [])].every(e =>
        e.amount === undefined || Number.isFinite(resolveSpellAmount(caster,e.amount,level,values)));
  }));
  if (!receipt) return undefined;
  const castReceipt = createSpellCastReceipt(spell.id, "relic", beforePayment, receipt, now);
  emitCombatTelemetry({type:"cast",creature:caster,spellId:spell.id,relic:true,element:damageSnapshot[0]?.element ?? spell.element,target:selected[0]});
  // One sampled element per successful cast, shared by its volley/area/aura,
  // elemental modifiers, animations and echoes; never emit "random" as a key.
  if (spell.element === "random" && !spell.damages?.length) spell = { ...spell, element: damageSnapshot[0]?.element ?? "light" };
  if(spell.aura?.periodicDamage) {
    startPeriodicAura(caster,spell,level,relicId,now,lineage,undefined,castValues);
    notifySuccessfulSpellCast(caster,castReceipt,caster,lineage);
    return {projectiles:[] as AutoAttackProjectile[],aura:undefined,effectResults:executeSpellEffects(caster,spell.effects??[],level,{source:relicId,now,lineage,values:castValues})};
  }
  const spellLifetime = { cancelled: false };
  const projectiles = spell.type === "aura" || spell.type === "instant" ? [] : deliveries(caster, targets, spell, level, relicId, combat, damageSnapshot, spellLifetime);
  const effectResults = executeSpellEffects(caster, spell.effects ?? [], level, {source: relicId, now, lineage, values: castValues});
  const aura: AuraState | undefined = spell.type === "aura" ? { spellLifetime, spell, level, relicId,
    anchor: spell.center === "target" ? center : undefined,
    endAt: now + (spell.damageClass==="secondary"?getSpellLevelValue(spell.aura?.durationSeconds??[1],level):resolveSupportSpellDuration(caster,getSpellLevelValue(spell.aura?.durationSeconds ?? [1], level),getSpellScalingProfile(spell).support)) * 1000, nextPulseAt: now, lineage, values: castValues } : undefined;
  if (spell.type === "instant" && (spell.damage !== undefined || spell.damages?.length)) projectiles.push(...deliveries(caster, selected, spell, level, relicId, combat, damageSnapshot, spellLifetime));
  emitResolvedSpellAnimation(caster, spell, center,
    spell.type === "instant" && !spell.animation && spell.radius === undefined ? 56 : radiusAtCast);
  for (const p of projectiles) { p.lineage = lineage; p.spellCastOrigin = castReceipt.origin; }
  notifySpellCast(caster,projectiles,selected[0],now);
  notifySuccessfulSpellCast(caster,castReceipt,selected[0],lineage);
  playSendSpellSound();
  return { projectiles, aura, effectResults };
}
/** Refresh can extend duration without accelerating the existing pulse clock.
 * Legacy auras retain stacking by default; support auras opt into refresh. */
function retainAura(state: RelicSpellState, aura: AuraState, now: number) {
  if (aura.spell.aura?.stacking === "refresh") {
    const same = state.auras.filter(a => a.relicId === aura.relicId && a.spell.id === aura.spell.id && a.endAt > now);
    if (same.length) aura.nextPulseAt = Math.max(now, Math.min(...same.map(a => a.nextPulseAt)));
    state.auras = state.auras.filter(a => a.relicId !== aura.relicId || a.spell.id !== aura.spell.id);
  }
  state.auras.push(aura);
}
/** Call from combat's 100ms loop. Runtime clocks are always gameClock.wallNow(), regardless
 * of each canvas's animation clock. No paused-time catch-up or off-screen background timer. Burn retains bounded active-time overdue ticks. */
export function updateRelicSpells(caster: Creature, activeRelics: Record<string, ActiveRelicState>, combat: SpellCombatContext,
  onCast?: (key: string) => void, now = gameClock.wallNow()): AutoAttackProjectile[] {
  const projectiles: AutoAttackProjectile[] = [...collectAilmentTicks(caster, now),...collectPeriodicAuraTicks(caster,activeRelics,combat,now)];
  // Reactions are geometry-independent until the shared combat adapter supplies positions.
  for(const reaction of takeThermalShatters(caster)){
    const center=reaction.center??combat.position(reaction.target);if(!center)continue;
    const radius=SHATTER_DEFINITION.radiusMeters*(combat.unitsPerMeter??76);
    emitResolvedSpellAnimation(caster,{type:"aoe",element:"fire",animation:{id:"furnace-bloom",durationMs:650}},center,radius);
    emitResolvedSpellAnimation(caster,{type:"aoe",element:"cold",animation:{id:"frost-nova",durationMs:650}},center,radius*.7);
    const explosionLifetime={cancelled:false};
    for(const victim of combat.creatures){
      if(!victim.isAlive()||victim.team===caster.team||distance(center,combat.position(victim))>radius)continue;
      const p=createSecondaryHit(caster,victim,"fire",reaction.amount*SHATTER_DEFINITION.explosionPercent/100,now,reaction.lineage);
      p.spellLifetime=explosionLifetime;p.castOrigin={...center};p.aimPoint=combat.position(victim);p.delivery={direct:true,flight:"targeted"};projectiles.push(p);
    }
    for(let i=0;i<SHATTER_DEFINITION.projectileCount;i++){
      const angle=i*Math.PI/2,p=createSecondaryHit(caster,reaction.target,"cold",reaction.amount*SHATTER_DEFINITION.projectilePercent/100,now,reaction.lineage);
      p.spellLifetime={cancelled:false};const offset=.75*(combat.unitsPerMeter??76);p.castOrigin={x:center.x+Math.cos(angle)*offset,y:center.y+Math.sin(angle)*offset};p.aimPoint={x:p.castOrigin.x+Math.cos(angle)*1000,y:p.castOrigin.y+Math.sin(angle)*1000};
      p.delivery={flight:"directional",visual:"/projectiles/cold-projectile.svg"};projectiles.push(p);
    }
  }
  for(const reaction of takeFrozenShatters(caster)){
    const center=reaction.center??combat.position(reaction.target);if(!center)continue;
    emitResolvedSpellAnimation(caster,{type:"aoe",element:"cold",animation:{id:"frost-nova",durationMs:420}},center,(combat.unitsPerMeter??76)*1.15);
    for(let i=0;i<FROZEN_SHATTER_DEFINITION.projectileCount;i++){
      const angle=-Math.PI/2+i*(Math.PI*2/FROZEN_SHATTER_DEFINITION.projectileCount),p=createFrozenShatterShard(caster,reaction.target,reaction.physicalDamage,reaction.coldDamage,now,reaction.lineage),offset=.32*(combat.unitsPerMeter??76);
      p.castOrigin={x:center.x+Math.cos(angle)*offset,y:center.y+Math.sin(angle)*offset};p.aimPoint={x:p.castOrigin.x+Math.cos(angle)*1100,y:p.castOrigin.y+Math.sin(angle)*1100};p.delivery={flight:"directional",visual:"/projectiles/ice-shard.svg"};projectiles.push(p);
    }
  }
  // Drain a snapshot of the queue: effects produced while draining run on the
  // next combat tick, never recursively inside the same executor stack.
  for (const queued of drainStructuredRelicQueue(caster,now)) {
    if(queued.kind === "spreadStatus"){
      const origin=combat.position(queued.target);if(!origin)continue;
      const range=queued.rangeMeters*(combat.unitsPerMeter??76);
      const nearest=combat.creatures.filter(c=>c.isAlive()&&c.team!==caster.team&&c!==queued.target).flatMap(c=>{const p=combat.position(c);return p?[{c,d:Math.hypot(p.x-origin.x,p.y-origin.y)}]:[];}).filter(x=>x.d<=range).sort((a,b)=>a.d-b.d).slice(0,queued.targets);
      for(const {c} of nearest)applyDamageStatus(caster,c,queued.snapshot.id,{effectPercent:queued.snapshot.effectPercent,durationSeconds:queued.snapshot.durationSeconds,lineage:queued.lineage},now);
      continue;
    }
    if(queued.kind === "chain"){
      const p=queued.projectile,chain=p.autoChain,origin=combat.position(queued.from);if(!chain||!origin)continue;
      const conductivityBounces=chain.conductivityBounces??0,conductivity=conductivityBonus(p),conductivityAvailable=chain.conductivityReady===true&&conductivityBounces<conductivity.maximumBonusBounces;
      const conductivityAdded=conductivityAvailable?Math.min(conductivity.bounces,conductivity.maximumBonusBounces-conductivityBounces):0;
      const range=(chain.rangeMeters+(conductivityAvailable?conductivity.rangeMeters:0))*(combat.unitsPerMeter??76);
      if(conductivityAvailable)emitSpellAnimation({caster,center:{...origin},radius:(combat.unitsPerMeter??76)*.7,element:"light",animation:{id:"light-burst",durationMs:220}});
      const nearest=combat.creatures.filter(c=>c.isAlive()&&c.team!==caster.team&&c!==queued.from&&c.id!==chain.previousTargetId).flatMap(c=>{const pos=combat.position(c);return pos?[{c,pos,d:Math.hypot(pos.x-origin.x,pos.y-origin.y)}]:[];}).filter(x=>x.d<=range).sort((a,b)=>a.d-b.d)[0];
      if(nearest)projectiles.push({...p,id:crypto.randomUUID(),target:nearest.c,targetTeam:nearest.c.team,homingTargetMode:"locked",createdAt:now,aimPoint:nearest.pos,castOrigin:{...origin},launchOrigin:undefined,launchDelayMs:undefined,phase:"outward",returnBehavior:undefined,
        damages:p.damages.map(d=>({...d})),autoChain:{...chain,remaining:chain.remaining-1+conductivityAdded,conductivityBounces:conductivityBounces+conductivityAdded,conductivityReady:undefined,previousTargetId:queued.from.id},delivery:{flight:"targeted",visual:"/projectiles/light-projectile.svg",relicId:chain.sourceRelicId}});
      continue;
    }
    if (queued.kind === "echo") {
      const copies=queued.projectiles.filter(p=>!p.spellLifetime?.cancelled && p.target.isAlive() && p.target.team!==caster.team);
      for (const p of copies) { p.castOrigin=combat.position(caster); p.aimPoint=p.spellProgram ? p.aimPoint ?? combat.position(p.target) : combat.position(p.target) ?? p.aimPoint; }
      if (copies.length) {
        const castReceipt = createSpellCastReceipt(copies[0].spellId ?? "", copies[0].spellCastOrigin ?? "ordinary", snapshotCastMana(caster), {}, now, true);
        for(const p of copies)if(p.castId)p.castId=castReceipt.id;
        notifySuccessfulSpellCast(caster,castReceipt,copies[0].target,copies[0].lineage);
        notifySpellCast(caster,copies,copies[0].target,now);
        projectiles.push(...copies);
        announceStructuredProc(caster,queued.source);
      }
    } else {
      const cast=castRelicSpell(caster,queued.spell,queued.level,queued.source.relic.id,combat,now,{target:queued.target,lineage:queued.lineage,values:queued.values});
      if (cast) {
        projectiles.push(...cast.projectiles);
        if (cast.aura) {
          const state:RelicSpellState = queued.entry.spellState ??= {readyAt:0,auras:[]};
          retainAura(state,cast.aura,now);
        }
        if(queued.entry.stackCooldown)onCast?.(`relic:${queued.source.relic.id}:${queued.source.effects.indexOf(queued.entry)}`);
        announceStructuredProc(caster,queued.source);
      }
    }
  }
  if (!caster.isAlive()) { Object.values(activeRelics).forEach(a => a.effects.forEach(e => { e.spellState = undefined; })); return projectiles; }
  for (const active of Object.values(activeRelics)) active.effects.forEach((entry, index) => {
    const spell = entry.effect.spell;
    if (entry.effect.act !== "castSpell" || !spell || spell.aura?.persistent) return;
    const cooldown = Math.max(0.1, resolveRelicSpellCooldown(caster, spell, active.level, getSpellScalingProfile(spell))) * 1000;
    const state:RelicSpellState = entry.spellState ??= { readyAt: entry.effect.trigger === "periodically" ? now + cooldown : now, effectiveCooldownMs: cooldown, auras: [] };
    if (state.effectiveCooldownMs && state.effectiveCooldownMs !== cooldown && state.readyAt > now) {
      state.readyAt = now + (state.readyAt - now) * cooldown / state.effectiveCooldownMs;
    }
    state.effectiveCooldownMs = cooldown;
    if (state.pending && spell.targeting.mode === "eventTarget" &&
      (!state.pendingTarget?.isAlive() || state.pendingTarget.team === caster.team)) {
      state.pending = false; state.pendingTarget = undefined; state.pendingLineage = undefined; state.pendingValues = undefined;
    }
    const due = entry.effect.trigger === "periodically" || state.pending;
    if (due && now >= state.readyAt && (entry.effect.trigger === "periodically" ? conditionIsMet(caster, entry.effect, undefined, active.level) && evaluateCombatRule(entry.effect.rules,{caster,level:active.level}) : state.pending)) {
      const cast = castRelicSpell(caster, spell, active.level, active.relic.id, combat, now, {target:state.pendingTarget,lineage:state.pendingLineage ?? enterEffectNode(undefined,effectNodeId(caster.id,active.relic.id,index),active.relic.id,"periodicSpell"),values:state.pendingValues});
      if (cast) {
        projectiles.push(...cast.projectiles);
        if (cast.aura) retainAura(state,cast.aura,now);
        state.readyAt = now + cooldown; state.lastCastAt = now; state.pending = false; state.pendingLineage=undefined; state.pendingTarget=undefined; state.pendingValues=undefined;
        onCast?.(`relic:${active.relic.id}:${index}`);
        emitRelicProc(caster, active.relic);
      }
    }
  });
  // Process aura state on ALL effect entries, including structured queued casts.
  // Pure support definitions never create zero-base hits that outgoing flat
  // damage modifiers could accidentally turn into offensive spells.
  for (const active of Object.values(activeRelics)) for (const entry of active.effects) {
    const state = entry.spellState; if (!state) continue;
    state.auras = state.auras.filter(aura => {
      if (aura.spellLifetime.cancelled || now >= aura.endAt) return false;
      if (now >= aura.nextPulseAt) {
        const center = aura.anchor ?? combat.position(caster);
        const pulse = aura.spell.damage !== undefined || aura.spell.damages?.length
          ? deliveries(caster, areaTargets(caster, aura.spell, combat, center, aura.level), aura.spell, aura.level, aura.relicId, combat,
              resolveDamageComponents(caster,aura.spell,aura.level,aura.values), aura.spellLifetime)
          : [];
        for (const p of pulse) p.lineage = aura.lineage ?? {depth:0,ancestors:[],tags:[]};
        notifySpellCast(caster,pulse,pulse[0]?.target,now); projectiles.push(...pulse);
        // Mana spent by a pulse keeps the same ancestry if more acts are added.
        withManaSpendLineage(caster,aura.lineage,()=>executeSpellEffects(caster,
          aura.spell.aura?.pulseEffects ?? [],aura.level,{source:aura.relicId,now,lineage:aura.lineage,values:aura.values}));
        emitResolvedSpellAnimation(caster, aura.spell, center,
          spellDistance(caster,aura.spell,aura.spell.radius??150,aura.level,combat), true);
        aura.nextPulseAt = now + Math.max(0.1, aura.spell.aura?.tickIntervalSeconds ?? 1) * 1000;
      }
      return true;
    });
  }
  return projectiles;
}
export function reduceRelicSpellCooldowns(activeRelics: Record<string, ActiveRelicState>, result: ReduceCooldownResult, lastUsedKey: string | null, now = gameClock.wallNow()) {
  if (result.spellTarget === "spellSlot") return; // Slot numbers refer to ordinary creature skills, not relic spells.
  for (const active of Object.values(activeRelics)) active.effects.forEach((entry, index) => {
    const spell = entry.effect.spell, state = entry.spellState;
    if (!spell) return;
    if (result.spellTarget === "lastSpellUsed" && lastUsedKey !== `relic:${active.relic.id}:${index}`) return;
    if (result.spellTarget === "specificSpell" && result.spell !== spell.id) return;
    if(entry.stackCooldown){const ref=entry.stackCooldown;ref.state.spellCooldowns[ref.rewardId]=Math.max(0,(ref.state.spellCooldowns[ref.rewardId]??0)-cooldownReductionAmount(result,getSpellLevelValue(spell.cooldown,active.level)));return;}
    if (!state || state.readyAt <= now) return;
    state.readyAt = Math.max(now, state.readyAt - cooldownReductionAmount(result, getSpellLevelValue(spell.cooldown, active.level)));
  });
}
