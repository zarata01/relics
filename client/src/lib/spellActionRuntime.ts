/** Generic ordinary-spell programs. Existing spatial pulses own advancement.
 * Templates snapshot outgoing spell damage once; each strike is a fresh hit. */
import type {Creature} from "@/lib/creature";
import type {SpatialCombat} from "@/lib/spatialSkills";
import type {SpellAmount} from "@/lib/relicSpellTypes";
import type {AutoAttackProjectile} from "@/lib/autoAttackProjectile";
import {createSpellProjectile} from "@/lib/autoAttackProjectile";
import {gameClock} from "@/lib/gameClock";
import {isFrozen} from "@/lib/coldEffects";
import {ownActionDefense,ownActionInterruption,type ActionInterruption,type ActionDefense} from "@/lib/actionControl";
import {grantSpellStatBuff,removeSpellStatBuff} from "@/lib/spellStatBuffs";
import {resolveSpellAmount,resolveSpellDamage} from "@/lib/spellSystem";
import {getSpellScalingProfile,getTotalSpellHaste,resolveSpellEffectPower,resolveSupportSpellDuration} from "@/lib/spellCategories";
import {resolveSpellDistance} from "@/lib/spellScaling";
import {withHealingContext} from "@/lib/healingEvents";
import {conductivityBonus,rollConductivity} from "@/lib/conductivity";
import {emitSpellAnimation} from "@/lib/spellAnimations";
type Point={x:number;y:number};
export type StatProgram={type:"timedStats";durationSeconds:number[];stats:{stat:string;amount:SpellAmount}[]};
export type SequenceProgram={type:"strikeSequence";strikes:number[];castRangeMeters:number[];bounceRangeMeters:number[];intervalSeconds:number;
 hasteScalesInterval:boolean;selection:"uniqueBeforeRepeats";repeatDamageMultiplier:number;returnToOrigin:boolean;defense:ActionDefense};
export type TargetedStrikeProgram={type:"targetedStrikes";targetCount:number[];rangeMeters:number[];channelMs:number;movementSpeedMultiplier:number;targetLockMs:number;selection:"uniqueBeforeRepeats";targetAnimation?:{id:string;durationMs?:number};animation:{id:string;durationMs?:number}};
export type ChannelProgram={type:"healingChannel";durationSeconds:number[];tickIntervalSeconds:number;healingPerSecond:SpellAmount;
 stats:{stat:string;amount:SpellAmount}[];cancelOn:ActionInterruption[]};
export type NativeSpellProgram=StatProgram|SequenceProgram|TargetedStrikeProgram|ChannelProgram;
type Common={definition:any;rank:number;context:SpatialCombat;origin:Point;startedAt:number;release:()=>void};
type Sequence=Common&{kind:"sequence";spec:SequenceProgram;template:AutoAttackProjectile;first?:Creature;lastTarget?:Creature;lastPoint:Point;
 count:number;done:number;conductivityBounces:number;nextAt:number;intervalMs:number;seen:Set<string>;everHit:Set<string>;visual?:{from:Point;to:Point;ordinal:number;at:number;same:boolean}};
type TargetedStrike=Common&{kind:"targeted";spec:TargetedStrikeProgram;phase:"channel"|"targeting"|"striking";template:AutoAttackProjectile;targets:Creature[];count:number;nextAt:number};
type Channel=Common&{kind:"channel";spec:ChannelProgram;until:number;nextAt:number;lastTickAt:number;values:Record<string,number>;buffId:string};
type Action=Sequence|TargetedStrike|Channel;
const actions=new WeakMap<Creature,Action>();
export function nativeSpellAction(c:Creature){return actions.get(c);}
export function nativeSpellOrigin(c:Creature){const a=actions.get(c);return a?.kind==="sequence"?a.origin:undefined;}
export function nativeSpellBusy(c:Creature){return actions.has(c);}
/** Targeted strike channels reserve attacks/casts, but movement is slowed rather
 * than locked. Other native actions retain their existing movement behavior. */
export function nativeSpellMovementMultiplier(c:Creature,now=gameClock.now()){
 const a=actions.get(c);return a?.kind==="targeted"&&now<a.startedAt+Math.max(0,a.spec.channelMs)?Math.max(0,Math.min(1,a.spec.movementSpeedMultiplier)):1;
}
export function nativeSpellMovementLocked(c:Creature){const a=actions.get(c);return !!a&&a.kind!=="targeted";}
export function nativeSpellHidesBody(c:Creature){return actions.get(c)?.kind==="sequence";}
function pointDistance(a:Point,b:Point){return Math.hypot(a.x-b.x,a.y-b.y);}
function livingTargets(c:Creature,ctx:SpatialCombat){return ctx.creatures().filter(t=>t!==c&&t.team!==c.team&&t.isAlive()&&!!ctx.position(t));}
export function firstSequenceTarget(c:Creature,target:Creature,aim:Point|undefined,definition:any,rank:number,ctx:SpatialCombat){
 const p=definition.spatialProgram as SequenceProgram,origin=ctx.position(c);if(!origin)return;
 const range=resolveSpellDistance(c,p.castRangeMeters,rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile(definition));
 const eligible=livingTargets(c,ctx).filter(t=>pointDistance(origin,ctx.position(t)!)<=range);
 if(!aim)return eligible.includes(target)?target:undefined;
 return eligible.sort((a,b)=>pointDistance(ctx.position(a)!,aim)-pointDistance(ctx.position(b)!,aim)||a.id.localeCompare(b.id))[0];
}
export function clearNativeSpellAction(c:Creature,returnToOrigin=true){
 const a=actions.get(c);if(!a)return;actions.delete(c);a.release();
 if(a.kind==="channel")removeSpellStatBuff(c,a.buffId);
 else if(a.kind==="sequence"&&returnToOrigin&&a.spec.returnToOrigin&&c.isAlive())(a.context.relocate??a.context.move)(c,a.origin);
}
export function startTimedStatProgram(c:Creature,definition:any,rank:number,values:Record<string,number>){
 const p=definition.spatialProgram as StatProgram;
 return grantSpellStatBuff(c,{id:`spell:${definition.id}`,name:definition.name,icon:`/spells/${definition.id}.svg`,element:definition.element??"light",
  grants:p.stats.map(g=>({stat:g.stat,amount:resolveSpellAmount(c,g.amount,rank,values)}))},resolveSpellAmount(c,p.durationSeconds,rank));
}
export function startStrikeSequence(c:Creature,target:Creature,aim:Point|undefined,definition:any,rank:number,values:Record<string,number>,ctx:SpatialCombat){
 const first=firstSequenceTarget(c,target,aim,definition,rank,ctx),origin=ctx.position(c);if(!first||!origin)return;
 const p=definition.spatialProgram as SequenceProgram,profile=getSpellScalingProfile(definition),now=gameClock.now();
 const count=Math.max(1,Math.min(64,Math.floor(resolveSpellAmount(c,p.strikes,rank))));
 const intervalMs=Math.max(50,p.intervalSeconds*1000/(p.hasteScalesInterval?Math.max(.1,1+getTotalSpellHaste(c,profile)/100):1));
 const template=createSpellProjectile(c,first,{spellId:definition.id,spellName:definition.name,element:definition.element,
  damage:resolveSpellDamage(c,definition,rank,values),spellScalingProfile:profile,damageClass:definition.damageClass??"primary"});
 template.delivery={direct:true};template.spellRank=rank;
 template.ailmentChanceBonus=Object.fromEntries(Object.entries(definition.ailmentChanceBonus??{}).map(([id,v])=>[id,resolveSpellAmount(c,v,rank)]));
 ctx.started?.(c);
 actions.set(c,{kind:"sequence",definition,rank,context:ctx,origin:{...origin},startedAt:now,spec:p,template,first,lastPoint:{...origin},
  count,done:0,conductivityBounces:0,nextAt:now,intervalMs,seen:new Set(),everHit:new Set(),release:ownActionDefense(c,p.defense)});
 return template;
}
/** Auto-targeted direct strikes are a reusable high-tier delivery: no projectile
 * collision, but each selected target still receives a normal dodgeable hit. */
export function startTargetedStrikes(c:Creature,definition:any,rank:number,values:Record<string,number>,ctx:SpatialCombat){
 const origin=ctx.position(c);if(!origin)return;
 const p=definition.spatialProgram as TargetedStrikeProgram,profile=getSpellScalingProfile(definition);
 const range=resolveSpellDistance(c,p.rangeMeters,rank,"meters",ctx.unitsPerMeter,profile);
 const eligible=livingTargets(c,ctx).filter(target=>pointDistance(origin,ctx.position(target)!)<=range).sort((left,right)=>pointDistance(origin,ctx.position(left)!)-pointDistance(origin,ctx.position(right)!)||left.id.localeCompare(right.id));
 if(!eligible.length)return;
 const count=Math.max(1,Math.min(64,Math.floor(resolveSpellAmount(c,p.targetCount,rank,values))));
 const template=createSpellProjectile(c,eligible[0],{spellId:definition.id,spellName:definition.name,element:definition.element,damage:resolveSpellDamage(c,definition,rank,values),spellScalingProfile:profile,damageClass:definition.damageClass??"primary"});
 template.delivery={direct:true};template.spellRank=rank;template.hitPolicy={canDodge:true,canBlock:true,canCounterSpell:true};
 template.ailmentChanceBonus=Object.fromEntries(Object.entries(definition.ailmentChanceBonus??{}).map(([id,v])=>[id,resolveSpellAmount(c,v,rank,values)]));
 if(definition.ailmentEffectBonus)template.damageStatusEffectBonus=Object.fromEntries(Object.entries(definition.ailmentEffectBonus).map(([id,v])=>[id,resolveSpellAmount(c,v as number|number[],rank,values)]));
 if(definition.targetStatusDamageBonus)template.targetStatusDamageBonus=Object.fromEntries(Object.entries(definition.targetStatusDamageBonus).map(([id,v])=>[id,resolveSpellAmount(c,v as number|number[],rank,values)]));
 const now=gameClock.now();
 actions.set(c,{kind:"targeted",definition,rank,context:ctx,origin:{...origin},startedAt:now,spec:p,phase:"channel",template,targets:[],count, nextAt:now+Math.max(0,p.channelMs),release:()=>{}});
 return template;
}
export function startHealingChannel(c:Creature,definition:any,rank:number,values:Record<string,number>,ctx:SpatialCombat){
 const origin=ctx.position(c);if(!origin)return false;
 const p=definition.spatialProgram as ChannelProgram,now=gameClock.now();
 const seconds=resolveSupportSpellDuration(c,resolveSpellAmount(c,p.durationSeconds,rank)),tick=Math.max(.05,p.tickIntervalSeconds)*1000;
 if(!Number.isFinite(seconds)||seconds<=0)return false;
 const buffId=`channel:${definition.id}`;
 if(!grantSpellStatBuff(c,{id:buffId,name:definition.name,icon:`/spells/${definition.id}.svg`,element:"physical",
  grants:p.stats.map(g=>({stat:g.stat,amount:resolveSpellAmount(c,g.amount,rank,values)}))},seconds))return false;
 ctx.started?.(c);
 const release=ownActionInterruption(c,reason=>{if(["death","cleanup"].includes(reason)||p.cancelOn.includes(reason))clearNativeSpellAction(c);});
 actions.set(c,{kind:"channel",definition,rank,context:ctx,origin:{...origin},startedAt:now,spec:p,until:now+seconds*1000,nextAt:Math.min(now+tick,now+seconds*1000),lastTickAt:now,values:{...values},buffId,release});
 return true;
}
/** Roster rebinds update callbacks, never clear/restart a running action. */
export function rebindNativeSpellAction(c:Creature,context:SpatialCombat){const a=actions.get(c);if(a)a.context=context;}
export function advanceNativeSpellAction(c:Creature,now=gameClock.now()):AutoAttackProjectile[]{
 const a=actions.get(c);if(!a||gameClock.isPaused())return [];
 if(!c.isAlive()){clearNativeSpellAction(c,false);return [];}
 if(a.kind==="channel"){
  const at=a.context.position(c);
  if(isFrozen(c)||!at||pointDistance(at,a.origin)>.1){clearNativeSpellAction(c);return [];}
  // Bounded catch-up; each heal recomputes current missing HP. Retain debt rather than drop ticks.
  for(let i=0;i<16&&now>=a.nextAt&&actions.get(c)===a;i++){
   const tickAt=Math.min(a.nextAt,a.until),dt=(tickAt-a.lastTickAt)/1000;
   const dps=resolveSpellAmount(c,a.spec.healingPerSecond,a.rank,{...a.values,missingHp:Math.max(0,c.stats.maxHp-c.stats.currentHp)});
   const healing=resolveSpellEffectPower(c,"gainHealth",dps)*dt;
   a.lastTickAt=tickAt;
   if(Number.isFinite(healing)&&healing>0)withHealingContext(c,{source:c,reason:"spell",sourceId:a.definition.id},()=>c.gainHealthDetailed(healing));
   if(tickAt>=a.until){clearNativeSpellAction(c);break;}
   a.nextAt=Math.min(a.nextAt+Math.max(.05,a.spec.tickIntervalSeconds)*1000,a.until);
  }
  return [];
 }
 if(a.kind==="targeted"){
  if(now<a.nextAt)return [];
  if(a.phase==="channel"){
   const from=a.context.position(c);if(!from){clearNativeSpellAction(c,false);return [];}
   const range=resolveSpellDistance(c,a.spec.rangeMeters,a.rank,"meters",a.context.unitsPerMeter,getSpellScalingProfile(a.definition));
   const targets=livingTargets(c,a.context).filter(target=>pointDistance(from,a.context.position(target)!)<=range).sort((left,right)=>pointDistance(from,a.context.position(left)!)-pointDistance(from,a.context.position(right)!)||left.id.localeCompare(right.id)).slice(0,a.count);
   if(!targets.length){clearNativeSpellAction(c,false);return [];}
   a.targets=targets;a.count=targets.length;a.phase="targeting";a.nextAt=now+Math.max(0,a.spec.targetLockMs);
   for(const target of targets){const at=a.context.position(target);if(at&&a.spec.targetAnimation)emitSpellAnimation({caster:c,center:{...at},radius:a.context.unitsPerMeter*.72,element:a.definition.element??"light",animation:a.spec.targetAnimation});}
   return [];
  }
  if(a.phase==="targeting"){a.phase="striking";a.nextAt=now;return [];}
  // The entire judgment resolves together: all selected targets receive their
  // direct-hit packets and impact animation in this exact combat update.
  const strikes=a.targets.flatMap(target=>{
   const at=a.context.position(target);if(!target.isAlive()||!at)return [];
   emitSpellAnimation({caster:c,center:{...at},radius:a.context.unitsPerMeter*.9,element:a.definition.element??"light",animation:a.spec.animation});
   return [{...a.template,id:crypto.randomUUID(),target,targetTeam:target.team,damages:a.template.damages.map(d=>({...d})),aimPoint:{...at},castOrigin:{...at},returnBehavior:undefined,launchDelayMs:0,delivery:{direct:true},hitPolicy:{canDodge:true,canBlock:true,canCounterSpell:true}}];
  });
  clearNativeSpellAction(c,false);
  return strikes;
 }
 if(a.template.spellLifetime?.cancelled){clearNativeSpellAction(c);return [];}
 if(now<a.nextAt)return [];
 const ctx=a.context,conductivity=conductivityBonus(a.template),conductivityAvailable=!!a.lastTarget&&a.conductivityBounces<conductivity.maximumBonusBounces&&rollConductivity(a.template,a.lastTarget);
 const conductivityAdded=conductivityAvailable?Math.min(conductivity.bounces,conductivity.maximumBonusBounces-a.conductivityBounces):0;
 if(conductivityAdded){a.count+=conductivityAdded;a.conductivityBounces+=conductivityAdded;}
 if(conductivityAvailable)emitSpellAnimation({caster:c,center:{...a.lastPoint},radius:ctx.unitsPerMeter*.7,element:"light",animation:{id:"light-burst",durationMs:220}});
 if(a.done>=a.count){clearNativeSpellAction(c);return [];}
 const range=resolveSpellDistance(c,a.spec.bounceRangeMeters,a.rank,"meters",ctx.unitsPerMeter,getSpellScalingProfile(a.definition))+(conductivityAvailable?conductivity.rangeMeters*ctx.unitsPerMeter:0);
 let target=a.done===0&&a.first?.isAlive()?a.first:undefined;
 if(!target){
  const eligible=livingTargets(c,ctx).filter(t=>pointDistance(a.lastPoint,ctx.position(t)!)<=range);
  let unique=eligible.filter(t=>!a.seen.has(t.id));if(!unique.length){a.seen.clear();unique=eligible;}
  target=unique.sort((x,y)=>pointDistance(a.lastPoint,ctx.position(x)!)-pointDistance(a.lastPoint,ctx.position(y)!)||x.id.localeCompare(y.id))[0];
 }
 const at=target&&ctx.position(target);if(!target||!at){clearNativeSpellAction(c);return [];}
 const from={...a.lastPoint},same=a.lastTarget===target,repeat=a.everHit.has(target.id);
 (ctx.relocate??ctx.move)(c,at);a.seen.add(target.id);a.everHit.add(target.id);a.done++;a.lastTarget=target;a.lastPoint={...at};
 a.visual={from,to:{...at},ordinal:a.done,at:now,same};a.nextAt=now+a.intervalMs;
 const multiplier=repeat?Math.max(0,a.spec.repeatDamageMultiplier):1;
 return [{...a.template,id:crypto.randomUUID(),target,targetTeam:target.team,damages:a.template.damages.map(d=>({...d,amount:d.amount*multiplier})),
  totalDamage:a.template.totalDamage*multiplier,aimPoint:{...at},castOrigin:{...at},returnBehavior:undefined,launchDelayMs:0,delivery:{direct:true}}];
}
