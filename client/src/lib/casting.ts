import {requestActionInterruption} from "@/lib/actionControl";
import {startStrikeSequence,startTargetedStrikes,startHealingChannel,startTimedStatProgram} from "@/lib/spellActionRuntime";
import {tryStartDash} from "@/lib/dashSystem";
import {canStartSpatialSpell,spatialContext,spatialAim,prepareCharge,executeAllyHeal,executeTargetRelic,executeSummon} from "@/lib/spatialSkills";
import { startPeriodicAura } from "@/lib/periodicAuras";
import { getCreatureSpellRank, recordSuccessfulSpellUse } from "@/lib/spellRanks";
import { configureSpellProgram } from "@/lib/spellPrograms";
import { canPerformDeliberateAction } from "@/lib/coldEffects";
import { emitResolvedSpellAnimation } from "@/lib/spellAnimations";
import { gameClock } from "@/lib/gameClock";
import { createSpellCastReceipt, snapshotCastMana } from "@/lib/spellCastReceipt";
import {emitCombatTelemetry} from "@/lib/combatTelemetry";
import { getSpellScalingProfile } from "@/lib/spellCategories";
import { evaluateCombatRule } from "@/lib/combatRules";
import { notifySpellCast, notifySuccessfulSpellCast } from "@/lib/structuredRelics";
import { resolveCreatureSpellCooldown, resolveSpellProjectileSpeed } from "@/lib/spellScaling";
import { buildSpellCostFacts, consumeSpellCostsDetailed } from "@/lib/spellCosts";
import spellDefinitions from "@/config/spells/index";
import type { Creature, CreatureElement } from "@/lib/creature";
import { consumeMana, type ConsumptionResult } from "@/lib/consume";
import { createSpellVolley } from "@/lib/spellVolley";
import { type SpellProjectile } from "@/lib/autoAttackProjectile";
import { playSendSpellSound } from "@/lib/sounds";
import { requestSkillParticles } from "@/lib/combatParticleRequests";
import { executeSpellEffects, checkSpellCondition, resolveSpellDamage, resolveSpellAmount } from "@/lib/spellSystem";

export type SpellId = keyof typeof spellDefinitions;
export type CastSpellResult = { success:boolean; spellId:SpellId; spellName:string; consumption:ConsumptionResult; projectile?:SpellProjectile; projectiles?:SpellProjectile[]; effectResults?:unknown[]; reason?:"insufficient-mana"|"condition-not-met"|"frozen"|"spatial-unavailable" };
const ELEMENTAL_HIT_PROJECTILE_VISUALS: Record<string,string> = {
  fire: "/projectiles/elemental-hit-fireball.svg",
  cold: "/projectiles/elemental-hit-ice-shard.svg",
  physical: "/projectiles/elemental-hit-sharp-rock.svg",
  light: "/projectiles/elemental-light.svg",
};
const playableElements: CreatureElement[] = ["physical","fire","cold","light"];
const randomElement=()=>playableElements[Math.floor(Math.random()*playableElements.length)];
export function getBaseSpellCooldown(creature:Creature,spellId:SpellId){return resolveSpellAmount(creature,spellDefinitions[spellId].cooldown??0,getCreatureSpellRank(creature,spellId));}
export function getSpellCooldown(creature: Creature, spellId: SpellId) { return resolveCreatureSpellCooldown(creature, getBaseSpellCooldown(creature,spellId), getSpellScalingProfile(spellDefinitions[spellId])); }
export function castSpell(creature: Creature, spellId: SpellId, target: Creature, aimPoint?: {x:number;y:number}, visualOrigin?: {x:number;y:number}, homingTargetMode: SpellProjectile["homingTargetMode"] = "locked"): CastSpellResult {
  const definition:any=spellDefinitions[spellId];
  if(!gameClock.isPaused())requestActionInterruption(creature,"cast");
  if(definition.targeting?.mode === "self")target=creature;
  const profile = getSpellScalingProfile(definition);
  const level = getCreatureSpellRank(creature,spellId);
  if(!canPerformDeliberateAction(creature))return {success:false,spellId,spellName:definition.name,consumption:{success:false,resource:"mana",requested:0,consumed:0,remaining:creature.stats.currentMana},reason:"frozen"};
  // Spell conditions are optional cast gates. If absent, the spell is always castable.
  if (!evaluateCombatRule(definition.rules, {caster:creature,target,level}) || (definition.castCondition && !checkSpellCondition(creature, definition.castCondition))) {
    const noCost = consumeMana(creature, 0);
    return {success:false,spellId,spellName:definition.name,consumption:noCost,reason:'condition-not-met'};
  }
  if(!canStartSpatialSpell(creature,definition,level,target,aimPoint))return {success:false,spellId,spellName:definition.name,consumption:{success:false,resource:"mana",requested:0,consumed:0,remaining:creature.stats.currentMana},reason:"spatial-unavailable"};
  const beforePayment = snapshotCastMana(creature);
  const beforeMana = beforePayment.mana;
  const manaCost=(definition.costs ?? []).filter((c:any)=>c.resource==='mana').reduce((sum:number,c:any)=>sum + (c.mode==='all' ? beforeMana : resolveSpellAmount(creature,c.amount,level)),0);
  const receipt = consumeSpellCostsDetailed(creature, definition.costs ?? [], level);
  const paid = receipt !== undefined;
  // The receipt records actual spending even if onManaSpent restores mana.
  const consumption: ConsumptionResult = { success: paid, resource: "mana", requested: manaCost, consumed: receipt?.mana ?? 0, remaining: creature.stats.currentMana };
  if(!consumption.success) return {success:false,spellId,spellName:definition.name,consumption,reason:'insufficient-mana'};
  // Spending hooks may Freeze the caster before release. Keep paid resources; callers set no cooldown on failure.
  if(!canPerformDeliberateAction(creature))return {success:false,spellId,spellName:definition.name,consumption,reason:"frozen"};
  emitCombatTelemetry({type:"cast",creature,spellId,relic:false,element:definition.element,target});
  const castReceipt = createSpellCastReceipt(String(spellId), "ordinary", beforePayment, receipt ?? {}, gameClock.wallNow());
  const costFacts = buildSpellCostFacts(receipt ?? {});
  if(definition.spatialProgram){
    const program=definition.spatialProgram,spatial=spatialContext(creature);
    if(program.type==="strikeSequence"||program.type==="targetedStrikes"||program.type==="healingChannel"||program.type==="timedStats"){
      let success=false;
      if(program.type==="strikeSequence"&&spatial){
        const template=startStrikeSequence(creature,target,aimPoint,definition,level,costFacts,spatial);
        if(template){template.castId=castReceipt.id;notifySpellCast(creature,[template],target);success=true;}
      }else if(program.type==="targetedStrikes"&&spatial){
        const template=startTargetedStrikes(creature,definition,level,costFacts,spatial);
        if(template){template.castId=castReceipt.id;notifySpellCast(creature,[template],target);success=true;}
      }else if(program.type==="healingChannel"&&spatial)success=startHealingChannel(creature,definition,level,costFacts,spatial);
      else if(program.type==="timedStats")success=startTimedStatProgram(creature,definition,level,costFacts);
      if(!success)return {success:false,spellId,spellName:definition.name,consumption,reason:"spatial-unavailable"};
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);playSendSpellSound();
      return {success:true,spellId,spellName:definition.name,consumption,projectiles:[]};
    }
    if(definition.spatialProgram.type==="dash"){
      const dashAim=aimPoint??spatialAim(creature,target);
      if(!dashAim || !tryStartDash(creature,dashAim))return {success:false,spellId,spellName:definition.name,consumption,reason:"spatial-unavailable"};
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);
      return {success:true,spellId,spellName:definition.name,consumption,projectiles:[]};
    }
    if(definition.spatialProgram.type==="targetRelic"){
      const effectResults=executeTargetRelic(creature,target,definition,level,aimPoint);
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);playSendSpellSound();
      return {success:true,spellId,spellName:definition.name,consumption,effectResults,projectiles:[]};
    }
    if(definition.spatialProgram.type==="charge"){
      const template=prepareCharge(creature,target,definition,level,aimPoint,costFacts);template.castId=castReceipt.id;
      notifySpellCast(creature,[template],target);
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);playSendSpellSound();
      return {success:true,spellId,spellName:definition.name,consumption,projectiles:[]};
    }
    if(definition.spatialProgram.type==="allyHeal"){
      const effectResults=executeAllyHeal(creature,definition,level,costFacts);
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);playSendSpellSound();
      return {success:true,spellId,spellName:definition.name,consumption,effectResults,projectiles:[]};
    }
    if(definition.spatialProgram.type==="summon"){
      const effectResults=executeSummon(creature,definition,level,aimPoint);
      notifySuccessfulSpellCast(creature,castReceipt,target);recordSuccessfulSpellUse(creature,castReceipt);playSendSpellSound();
      return {success:true,spellId,spellName:definition.name,consumption,effectResults,projectiles:[]};
    }
  }
  if(definition.type==='aura' && definition.aura?.periodicDamage) {
    startPeriodicAura(creature,definition,level,undefined,gameClock.wallNow(),undefined,undefined,costFacts);
    notifySuccessfulSpellCast(creature,castReceipt,creature);
    recordSuccessfulSpellUse(creature,castReceipt);
    playSendSpellSound();
    return {success:true,spellId,spellName:definition.name,consumption,projectiles:[]};
  }
  if(definition.type==='instant') {
    const effectResults=executeSpellEffects(creature,definition.effects ?? [], level, {source: spellId, values: costFacts});
    notifySuccessfulSpellCast(creature,castReceipt,target);
    recordSuccessfulSpellUse(creature,castReceipt);
    emitResolvedSpellAnimation(creature, definition, visualOrigin, 56);
    playSendSpellSound();
    if (spellId === "dragon-scale" || spellId === "yeti-glacial-refuge") requestSkillParticles({owner:creature,kind:spellId});
    return {success:true,spellId,spellName:definition.name,consumption,effectResults};
  }
  const element=definition.element==='random'?randomElement():definition.element;
  const elementalHit=spellId === "elemental-hit" ? definition.elementalHit : undefined;
  const elementalDamageMultiplier=element === "physical" ? resolveSpellAmount(creature,elementalHit?.physicalDamageMultiplier ?? 1,level,costFacts) : element === "cold" ? resolveSpellAmount(creature,elementalHit?.coldDamageMultiplier ?? 1,level,costFacts) : 1;
  const variantDefinition=elementalHit ? {...definition,
    ailmentChanceBonus: element === "fire" ? {ignite:elementalHit.ailmentChance} : element === "light" ? {shock:elementalHit.ailmentChance} : element === "cold" ? {freeze:elementalHit.ailmentChance,chill:elementalHit.ailmentChance} : {bleed:elementalHit.ailmentChance},
    projectileVisual:ELEMENTAL_HIT_PROJECTILE_VISUALS[element] ?? `/projectiles/elemental-${element}.svg`,
    onImpact:element === "fire" ? {type:"area",element:"fire",damage:definition.damage.map((value:number)=>Math.max(1,Math.round(value*.42))),radiusMeters:[1.4,1.6,1.8,2,2.2],animation:{id:"furnace-bloom",durationMs:360}} : undefined,
    deliveryProgram:element === "light" ? {type:"chainBeam",extraBounces:[3,3,3,3,3],chainRangeMeters:[4,4,4,4,4],initialRangeMeters:18,bounceDelaySeconds:.05,preventImmediateBacktracking:true} : undefined
  } : definition;
  const projectileWaves = variantDefinition.projectileWaves;
  const waveCount = Math.max(1, Math.floor(resolveSpellAmount(creature, projectileWaves?.count ?? 1, level, costFacts)));
  const waveIntervalMs = Math.max(0, resolveSpellAmount(creature, projectileWaves?.intervalMs ?? 0, level, costFacts));
  const projectileSpread=variantDefinition.projectileSpread ? {...variantDefinition.projectileSpread,stepDegrees:resolveSpellAmount(creature,variantDefinition.projectileSpread.stepDegrees,level,costFacts)} : undefined;
  const volleyOptions={damageClass:variantDefinition.damageClass ?? "primary",spellId,spellName:definition.name,spellScalingProfile:profile,damage:resolveSpellDamage(creature, definition, level, costFacts)*Math.max(0,elementalDamageMultiplier),element,speed:resolveSpellProjectileSpeed(creature,variantDefinition.projectileSpeed,variantDefinition.speedScaling,level),launchPattern:variantDefinition.launchPattern,automaticOrigins:variantDefinition.automaticProjectileOrigins!==false,projectileCount:variantDefinition.projectileCount,scatterAngleDegrees:resolveSpellAmount(creature,variantDefinition.scatterAngleDegrees ?? 0,level,costFacts),projectileSpread,randomScatter:variantDefinition.randomScatter===true,level,fixedProjectileCount:!!variantDefinition.deliveryProgram};
  const projectiles=Array.from({length:waveCount},(_,wave)=>createSpellVolley(creature,target,{...volleyOptions,randomScatterSeed:wave}).map(projectile=>({...projectile,launchDelayMs:(projectile.launchDelayMs??0)+wave*waveIntervalMs}))).flat();
  const chanceBonus = Object.fromEntries(Object.entries(variantDefinition.ailmentChanceBonus ?? {}).map(([id,values])=>[id,resolveSpellAmount(creature,values,level)]));
  const burnDefinition=variantDefinition.burnModifiers;
  const burnModifiers=burnDefinition ? {
    increasedDamagePercent:resolveSpellAmount(creature,burnDefinition.increasedDamagePercent ?? 0,level,costFacts),
    increasedDurationPercent:resolveSpellAmount(creature,burnDefinition.increasedDurationPercent ?? 0,level,costFacts),
    spreadChance:resolveSpellAmount(creature,burnDefinition.spreadChance ?? 0,level,costFacts),
    spreadOnApply:burnDefinition.spreadOnApply===true,
  } : undefined;
  const returningDefinition=variantDefinition.returning;
  const returnBehavior=returningDefinition ? {
    damagePercent:resolveSpellAmount(creature,returningDefinition.damagePercent ?? 100,level,costFacts),
    maxTravelSeconds:resolveSpellAmount(creature,returningDefinition.maxTravelSeconds ?? 1.2,level,costFacts),
    returnOnPierceExhausted:returningDefinition.returnOnPierceExhausted===true,
    returnOnWall:returningDefinition.returnOnWall===true,
    returnAfterViewportPadding:returningDefinition.returnAfterViewportPadding === undefined ? undefined : resolveSpellAmount(creature,returningDefinition.returnAfterViewportPadding,level,costFacts),
  } : undefined;
  for(const p of projectiles) {
    p.castId=castReceipt.id; p.spellCastOrigin=castReceipt.origin; p.spellRank=level; p.ailmentChanceBonus={...chanceBonus};
    if(burnModifiers)p.burnModifiers={...burnModifiers};
    if(returnBehavior)p.returnBehavior={...returnBehavior};
    if(variantDefinition.ailmentEffectBonus) p.damageStatusEffectBonus=Object.fromEntries(Object.entries(variantDefinition.ailmentEffectBonus).map(([id,value])=>[id,resolveSpellAmount(creature,value as number|number[],level,costFacts)]));
    if(variantDefinition.targetStatusDamageBonus) p.targetStatusDamageBonus=Object.fromEntries(Object.entries(variantDefinition.targetStatusDamageBonus).map(([id,value])=>[id,resolveSpellAmount(creature,value as number|number[],level,costFacts)]));
    const acceleration=resolveSpellAmount(creature,variantDefinition.projectileAcceleration ?? 0,level,costFacts);
    const randomTurn=variantDefinition.randomProjectileDirectionChangeDegreesPerSecond;
    const minimumTurn=resolveSpellAmount(creature,randomTurn?.min ?? 0,level,costFacts);
    const maximumTurn=resolveSpellAmount(creature,randomTurn?.max ?? 0,level,costFacts);
    const randomValue=Math.sin(((p.scatterOffsetDegrees ?? 0)+181)*12.9898+(p.launchDelayMs??0)*.017)*43758.5453;
    const turnRate=randomTurn ? Math.min(minimumTurn,maximumTurn)+(randomValue-Math.floor(randomValue))*Math.abs(maximumTurn-minimumTurn) : resolveSpellAmount(creature,variantDefinition.projectileDirectionChangeDegreesPerSecond ?? 0,level,costFacts);
    const scale=resolveSpellAmount(creature,variantDefinition.projectileScale ?? 1,level,costFacts);
    if (Number.isFinite(acceleration)) p.acceleration=acceleration;
    if (Number.isFinite(turnRate)) p.directionChangeDegreesPerSecond=turnRate;
    if(variantDefinition.turnTowardTargetDegreesPerSecond !== undefined)p.turnTowardTargetDegreesPerSecond=Math.max(0,resolveSpellAmount(creature,variantDefinition.turnTowardTargetDegreesPerSecond,level,costFacts));
    if (Number.isFinite(scale)) p.projectileScale=Math.max(.4,Math.min(3,scale));
    if(variantDefinition.frozenShatterChance !== undefined)p.frozenShatterChance=Math.max(0,Math.min(100,resolveSpellAmount(creature,variantDefinition.frozenShatterChance,level,costFacts)));
    if(variantDefinition.pierce !== undefined)p.piercesRemaining=Math.max(0,Math.floor(resolveSpellAmount(creature,variantDefinition.pierce,level,costFacts)));
    else if(elementalHit && (element === "physical" || element === "cold"))p.piercesRemaining=Math.max(0,Math.floor(resolveSpellAmount(creature,elementalHit.pierce ?? 0,level,costFacts)));
    if(variantDefinition.delivery)p.delivery={...p.delivery,...variantDefinition.delivery};
    if(variantDefinition.projectileVisual)p.delivery={origin:p.delivery?.origin??"caster",flight:p.delivery?.flight??"directional",...p.delivery,visual:variantDefinition.projectileVisual};
    configureSpellProgram(p,variantDefinition,level,costFacts);
  }
  if(aimPoint) projectiles.forEach(projectile => { projectile.aimPoint=aimPoint; });
  for (const projectile of projectiles) { if(visualOrigin) projectile.castOrigin={...visualOrigin}; }
  for (const projectile of projectiles) projectile.homingTargetMode = target.kind === "aim-target" ? "nearest" : homingTargetMode;
  notifySpellCast(creature, projectiles, target);
  notifySuccessfulSpellCast(creature,castReceipt,target);
  recordSuccessfulSpellUse(creature,castReceipt);
  const projectile=projectiles[0];
  playSendSpellSound();
  if (["dragon-breath","yeti-ice-hurl","yeti-avalanche","yeti-frostquake","yeti-permafrost-roar","yeti-skyfall-spears"].includes(spellId)) requestSkillParticles({owner:creature,kind:spellId as "dragon-breath"|"yeti-ice-hurl"|"yeti-avalanche"|"yeti-frostquake"|"yeti-permafrost-roar"|"yeti-skyfall-spears"});
  return {success:true,spellId,spellName:definition.name,consumption,projectile,projectiles};
}
