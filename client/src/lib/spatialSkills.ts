import {nativeSpellBusy,nativeSpellMovementMultiplier,nativeSpellMovementLocked,clearNativeSpellAction,rebindNativeSpellAction,advanceNativeSpellAction,firstSequenceTarget,type NativeSpellProgram} from "@/lib/spellActionRuntime";
/** Ordinary spatial skill programs. Adapters supply the live roster/geometry;
 * no DOM, rendering callback, native timer, hardcoded spell ID or damage resolver. */
import {bindDashCombat,advanceDash,dashMotion,stopDash,canStartDash} from "@/lib/dashSystem";
import {bindCombatRoster} from "@/lib/combatRoster";
import type {Creature} from "@/lib/creature";
import {createSpellProjectile,type AutoAttackProjectile} from "@/lib/autoAttackProjectile";
import {isFrozen} from "@/lib/coldEffects";
import {gameClock} from "@/lib/gameClock";
import {getSpellScalingProfile,getTotalSpellHaste,resolveSpellEffectPower} from "@/lib/spellCategories";
import {resolveSpellAmount,resolveSpellDamage} from "@/lib/spellSystem";
import {resolveSpellDistance} from "@/lib/spellScaling";
import {withHealingContext} from "@/lib/healingEvents";
import {emitSpellAnimation} from "@/lib/spellAnimations";
import {segmentPortraitHit,type Point,type PortraitBounds} from "@/lib/creatureHitbox";
import {CURSES} from "@/lib/relics";
import {equipRelic,upgradeRelic,type ActiveRelicState} from "@/lib/relicEffects/runtime";
import {getRelicMaxLevel} from "@/lib/relicTypes";
import type {SpellAmount} from "@/lib/relicSpellTypes";
import type {SummonSkillDefinition,MinionMode,SummonedCreature} from "@/lib/summonSystem";
import type {TargetedStrikeProgram} from "@/lib/spellActionRuntime";
export type SpatialProgram = NativeSpellProgram
 | {type:"dash"}
 | {type:"charge";channelSeconds:number;distanceMeters:number;moveSpeedMultiplier:number;recoverySeconds:number}
 | {type:"targetRelic";rangeMeters:number[];attachmentRangeMeters:number[];pool:{type:"curse";tier:"common"};applicationsPerCast:number[];curseLevelPerApplication:number[];applicationMode:"upgrade"|"setMinimumLevel";selection:"uniformUpgradeable";castAnimation?:{id:string;durationMs:number};animation:{id:string;durationMs:number}}
 | {type:"allyHeal";amount:SpellAmount;targetCount:number[];rangeMeters:number[];includeSelf:true;selection:"lowestHealthPercent";repeatAfterUnique:true}
 | {type:"summon";skill:SummonSkillDefinition;spawnWarningMs:number;spawnOffsetMeters:number;mode?:MinionMode};
export type SummonProgram=Extract<SpatialProgram,{type:"summon"}>;
export type SpatialCombat={creatures:()=>readonly Creature[];position:(c:Creature)=>Point|undefined;bounds:(c:Creature)=>PortraitBounds|undefined;
 equipment?:{get:(c:Creature)=>Record<string,ActiveRelicState>;replace:(c:Creature,next:Record<string,ActiveRelicState>)=>void};
 spawnMinions?:(caster:Creature,point:Point,program:SummonProgram,rank:number)=>SummonedCreature[];
 unitsPerMeter:number;relocate?:(c:Creature,to:Point)=>Point;started?:(c:Creature)=>void;movementSpeed:(c:Creature)=>number;move:(c:Creature,to:Point)=>Point;clipLine?:(from:Point,to:Point)=>Point;dashClipLine?:(from:Point,to:Point)=>Point;interrupted?:(c:Creature,spellId:string)=>void};
const contexts=new WeakMap<Creature,SpatialCombat>();
export function bindSpatialCombat(c:Creature,context:SpatialCombat){contexts.set(c,context);rebindNativeSpellAction(c,context);const unbindRoster=bindCombatRoster(c,context);const unbindDash=bindDashCombat(c,{...context,clipLine:context.dashClipLine??context.clipLine,blocked:owner=>charges.has(owner)||nativeSpellBusy(owner)});return()=>{unbindRoster();unbindDash();if(contexts.get(c)===context)contexts.delete(c);};}
type Charge={phase:"channel"|"charging"|"recovery";startAt:number;readyAt:number;lastAt:number;direction:Point;end:Point;remaining:number;
 spec:Extract<SpatialProgram,{type:"charge"}>;template:AutoAttackProjectile;seen:Set<string>;halfWidth:number};
const charges=new WeakMap<Creature,Charge>();
export function isSpatialBusy(c:Creature){return charges.has(c)||!!dashMotion(c)||nativeSpellBusy(c);}
export function spatialMovementMultiplier(c:Creature){return nativeSpellMovementMultiplier(c);}
export function isSpatialMovementLocked(c:Creature){return charges.has(c)||!!dashMotion(c)||nativeSpellMovementLocked(c);}
export function clearSpatialSkill(c:Creature){charges.delete(c);stopDash(c);clearNativeSpellAction(c);}
export function chargeView(c:Creature){return charges.get(c);}
export function spatialContext(c:Creature){return contexts.get(c);}
export function spatialAim(c:Creature,target:Creature){return contexts.get(c)?.position(target);}
function allies(c:Creature,p:Extract<SpatialProgram,{type:"allyHeal"}>,rank:number){
 const ctx=contexts.get(c),from=ctx?.position(c);if(!ctx||!from)return [];
 const range=resolveSpellDistance(c,p.rangeMeters,rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile({type:"instant",spatialProgram:p}));
 return ctx.creatures().filter(t=>t.team===c.team&&t.isAlive()&&(p.includeSelf||t!==c)).filter(t=>{const at=ctx.position(t);return at&&Math.hypot(at.x-from.x,at.y-from.y)<=range;});
}
export function hasWoundedSpatialAlly(c:Creature,definition:any,rank:number){const p=definition.spatialProgram as SpatialProgram|undefined;return p?.type!=="allyHeal"||allies(c,p,rank).some(t=>t.stats.currentHp<t.stats.maxHp);}
export function canStartSpatialSpell(c:Creature,definition:any,rank:number,target:Creature,aim?:Point){
 if(isSpatialBusy(c))return false;
 const p=definition.spatialProgram as SpatialProgram|undefined;if(!p)return true;
 const ctx=contexts.get(c),from=ctx?.position(c);if(!ctx||!from)return false;
 if(p.type==="strikeSequence")return !!firstSequenceTarget(c,target,aim,definition,rank,ctx);
 if(p.type==="targetedStrikes"){
  const range=resolveSpellDistance(c,(p as TargetedStrikeProgram).rangeMeters,rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile(definition));
  return ctx.creatures().some(candidate=>candidate!==c&&candidate.team!==c.team&&candidate.isAlive()&&!!ctx.position(candidate)&&Math.hypot(ctx.position(candidate)!.x-from.x,ctx.position(candidate)!.y-from.y)<=range);
 }
 if(p.type==="timedStats"||p.type==="healingChannel")return true;
 if(p.type==="dash")return canStartDash(c,aim??ctx.position(target)??from);
 if(p.type==="allyHeal")return allies(c,p,rank).length>0;
 if(p.type==="summon")return !!ctx.spawnMinions;
 if(p.type==="targetRelic")return !!targetRelicAim(c,target,definition,rank,aim);
 if(p.type!=="charge")return false;
 const to=aim??ctx.position(target);return !!to&&[from.x,from.y,to.x,to.y].every(Number.isFinite)&&Math.hypot(to.x-from.x,to.y-from.y)>1e-6;
}
export function executeSummon(c:Creature,definition:any,rank:number,aim?:Point){
 const ctx=contexts.get(c),p=definition.spatialProgram as SummonProgram|undefined;
 if(!ctx?.spawnMinions||!p||p.type!=="summon")return [];
 const from=ctx.position(c);if(!from)return [];
 const point=aim??{x:from.x+ctx.unitsPerMeter*p.spawnOffsetMeters,y:from.y};
 return ctx.spawnMinions(c,point,p,rank);
}
/** Eligible curse catalog is read on each cast so live definition/rank caps apply.
 * Uses the adapter's real equipment ledger, never an invisible parallel curse. */
function targetRelicAim(c:Creature,target:Creature,definition:any,rank:number,aim?:Point){
 const p=definition.spatialProgram as Extract<SpatialProgram,{type:"targetRelic"}>,ctx=contexts.get(c),from=ctx?.position(c),at=aim??ctx?.position(target);
 if(!ctx||!from||!at||![from.x,from.y,at.x,at.y].every(Number.isFinite))return undefined;
 const range=resolveSpellDistance(c,p.rangeMeters,rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile(definition));
 return Math.hypot(at.x-from.x,at.y-from.y)<=range?at:undefined;
}
function targetRelicTarget(c:Creature,target:Creature,definition:any,rank:number,aim?:Point){
 const p=definition.spatialProgram as Extract<SpatialProgram,{type:"targetRelic"}>,ctx=contexts.get(c),at=targetRelicAim(c,target,definition,rank,aim);
 if(!ctx||!at)return undefined;
 const attachment=resolveSpellDistance(c,p.attachmentRangeMeters,rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile(definition));
 return ctx.creatures().filter(candidate=>candidate.team!==c.team&&candidate.isAlive()).map(candidate=>({candidate,at:ctx.position(candidate)})).filter((entry):entry is {candidate:Creature;at:Point}=>!!entry.at)
  .filter(entry=>Math.hypot(entry.at.x-at.x,entry.at.y-at.y)<=attachment)
  .sort((a,b)=>Math.hypot(a.at.x-at.x,a.at.y-at.y)-Math.hypot(b.at.x-at.x,b.at.y-at.y)||a.candidate.id.localeCompare(b.candidate.id))[0]?.candidate;
}
function targetRelicCandidates(c:Creature,target:Creature,definition:any,rank:number,aim?:Point){
 const p=definition.spatialProgram as Extract<SpatialProgram,{type:"targetRelic"}>,ctx=contexts.get(c),recipient=targetRelicTarget(c,target,definition,rank,aim);
 if(!ctx?.equipment||!recipient)return {recipient:undefined,relics:[]};
 const owned=ctx.equipment.get(recipient);
 return {recipient,relics:CURSES.filter(r=>r.type===p.pool.type&&r.tier===p.pool.tier&&(owned[r.id]?.level??0)<getRelicMaxLevel(r))};
}
export function executeTargetRelic(c:Creature,target:Creature,definition:any,rank:number,aim?:Point){
 const ctx=contexts.get(c);if(!ctx?.equipment)return [];
 const spec=definition.spatialProgram as Extract<SpatialProgram,{type:"targetRelic"}>;
 const applications=Math.max(0,Math.floor(spec.applicationsPerCast[Math.max(0,Math.min(spec.applicationsPerCast.length-1,rank-1))]??0));
 const requestedLevel=Math.max(1,Math.floor(spec.curseLevelPerApplication[Math.max(0,Math.min(spec.curseLevelPerApplication.length-1,rank-1))]??1));
 const results=[];
 const origin=ctx.position(c);if(origin&&spec.castAnimation)emitSpellAnimation({caster:c,center:{...origin},radius:46,element:"curse",animation:spec.castAnimation});
 // Re-read eligibility after each application: capped curses are skipped and a
 // completely capped curse collection simply ends the remaining applications.
 for(let index=0;index<applications;index++){
  const candidates=targetRelicCandidates(c,target,definition,rank,aim);if(!candidates.recipient||!candidates.relics.length)break;
  const recipient=candidates.recipient,relic=candidates.relics[Math.floor(Math.random()*candidates.relics.length)],current=ctx.equipment.get(recipient),old=current[relic.id];
  const level=Math.min(getRelicMaxLevel(relic),spec.applicationMode==="setMinimumLevel"?Math.max(old?.level??0,requestedLevel):(old?.level??0)+requestedLevel);
  const active=old?upgradeRelic(recipient,old,level):equipRelic(recipient,relic,level);
  ctx.equipment.replace(recipient,{...current,[relic.id]:active});
  results.push({effect:{act:"attachRelic"},applied:level-(old?.level??0),target:recipient,relicId:relic.id,level});
 }
 if(results.length){
  const recipient=results[0].target,point=ctx.position(recipient);
  if(point)emitSpellAnimation({caster:c,center:{...point},radius:60,element:"curse",animation:spec.animation});
 }
 return results;
}

/** Prepare once; caller sends the template through ordinary cast mutations and
 * assigns its cast receipt before body collisions ever produce fresh hit IDs. */
export function prepareCharge(c:Creature,target:Creature,definition:any,rank:number,aim:Point|undefined,values:Record<string,number>){
 const ctx=contexts.get(c)!,from=ctx.position(c)!,to=aim??ctx.position(target)!;
 const length=Math.hypot(to.x-from.x,to.y-from.y),direction={x:(to.x-from.x)/length,y:(to.y-from.y)/length};
 const profile=getSpellScalingProfile(definition),spec=definition.spatialProgram as Extract<SpatialProgram,{type:"charge"}>;
 const range=resolveSpellDistance(c,spec.distanceMeters,rank,"meters",ctx.unitsPerMeter,profile);
 const intended={x:from.x+direction.x*range,y:from.y+direction.y*range},end=ctx.clipLine?.(from,intended)??intended;
 const now=gameClock.now(),channel=Math.max(.18,spec.channelSeconds/Math.max(.1,1+getTotalSpellHaste(c,profile)/100))*1000;
 const template=createSpellProjectile(c,target,{spellId:definition.id,spellName:definition.name,element:definition.element,damage:resolveSpellDamage(c,definition,rank,values),spellScalingProfile:profile});
 template.delivery={direct:true};template.hitPolicy={canDodge:true,canBlock:false,canCounterSpell:false};template.spellRank=rank;
 template.ailmentChanceBonus=Object.fromEntries(Object.entries(definition.ailmentChanceBonus??{}).map(([id,v])=>[id,resolveSpellAmount(c,v,rank)]));
 const bounds=ctx.bounds(c);ctx.started?.(c);
 charges.set(c,{phase:"channel",startAt:now,readyAt:now+channel,lastAt:now,direction,end,remaining:Math.hypot(end.x-from.x,end.y-from.y),spec,template,seen:new Set(),halfWidth:bounds?(bounds.right-bounds.left)/2:32});
 return template;
}
export function executeAllyHeal(c:Creature,definition:any,rank:number,values:Record<string,number>){
 const p=definition.spatialProgram as Extract<SpatialProgram,{type:"allyHeal"}>,ctx=contexts.get(c)!;
 const count=Math.max(0,Math.min(64,Math.floor(resolveSpellAmount(c,p.targetCount,rank))));
 const amount=resolveSpellEffectPower(c,"gainHealth",resolveSpellAmount(c,p.amount,rank,values)),seen=new Set<string>(),results=[];
 if(!Number.isFinite(amount)||amount<0)return results;
 for(let i=0;i<count&&c.isAlive();i++){
  const eligible=allies(c,p,rank);if(!eligible.length)break;
  let candidates=eligible.filter(t=>!seen.has(t.id));if(!candidates.length){seen.clear();candidates=eligible;}
  candidates.sort((a,b)=>a.stats.currentHp/Math.max(1,a.stats.maxHp)-b.stats.currentHp/Math.max(1,b.stats.maxHp)||a.id.localeCompare(b.id));
  const target=candidates[0];seen.add(target.id);
  const receipt=withHealingContext(target,{source:c,reason:"spell",sourceId:definition.id},()=>target.gainHealthDetailed(amount));
  const point=ctx.position(target);if(point)emitSpellAnimation({caster:c,center:{...point},radius:42,element:"physical",animation:{id:"targeted-heal",durationMs:650}});
  results.push({effect:{act:"gainHealth"},applied:receipt.healing,healingReceipt:receipt,target});
 }
 return results;
}
/** Step authoritative body movement, then return direct contact packets to the
 * adapter's existing defenses/on-hit/death/reward/feedback path. */
export function advanceSpatialSkill(c:Creature,now=gameClock.now()):AutoAttackProjectile[]{
 advanceDash(c,now);
 const nativeHits=advanceNativeSpellAction(c,now);if(nativeHits.length||nativeSpellBusy(c))return nativeHits;
 const s=charges.get(c),ctx=contexts.get(c);if(!s)return [];
 if(!ctx||!c.isAlive()||isFrozen(c)||s.template.spellLifetime?.cancelled){charges.delete(c);if(ctx&&c.isAlive()&&isFrozen(c)&&s.phase==="channel")ctx.interrupted?.(c,s.template.spellId!);return [];}
 if(s.phase==="channel"){
  s.lastAt=now;if(now<s.readyAt)return [];
  s.phase="charging";s.startAt=now;return [];
 }
 if(s.phase==="recovery"){if(now>=s.readyAt)charges.delete(c);return [];}
 const from=ctx.position(c),body=ctx.bounds(c);if(!from||!body){charges.delete(c);return [];}
 const dt=Math.max(0,Math.min(.05,(now-s.lastAt)/1000));s.lastAt=now;
 const step=Math.min(s.remaining,Math.max(0,ctx.movementSpeed(c))*s.spec.moveSpeedMultiplier*dt);
 const desired={x:from.x+s.direction.x*step,y:from.y+s.direction.y*step},to=ctx.move(c,desired);
 const moved=Math.hypot(to.x-from.x,to.y-from.y);s.remaining=Math.max(0,s.remaining-moved);
 const offset={x:(body.left+body.right)/2-from.x,y:(body.top+body.bottom)/2-from.y};
 const a={x:from.x+offset.x,y:from.y+offset.y},b={x:to.x+offset.x,y:to.y+offset.y};
 const halfW=(body.right-body.left)/2,halfH=(body.bottom-body.top)/2,hits:AutoAttackProjectile[]=[];
 for(const target of ctx.creatures()){
  if(target.team===c.team||!target.isAlive()||s.seen.has(target.id))continue;
  const bounds=ctx.bounds(target);if(!bounds)continue;
  const contact=segmentPortraitHit(a,b,{left:bounds.left-halfW,right:bounds.right+halfW,top:bounds.top-halfH,bottom:bounds.bottom+halfH},0);
  if(!contact)continue;
  s.seen.add(target.id);const position=ctx.position(target);if(!position)continue;
  hits.push({...s.template,id:crypto.randomUUID(),target,targetTeam:target.team,damages:s.template.damages.map(d=>({...d})),returnBehavior:undefined,
   aimPoint:{...position},castOrigin:{...position},launchDelayMs:0,delivery:{direct:true},hitPolicy:{canDodge:true,canBlock:false,canCounterSpell:false}});
 }
 if(s.remaining<=.1||(step>0&&moved<step*.8)||ctx.movementSpeed(c)<=0){s.phase="recovery";s.startAt=now;s.readyAt=now+s.spec.recoverySeconds*1000;}
 return hits;
}
