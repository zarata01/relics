/** Reusable single-cast delivery programs. No costs, cast notifications or fresh
 * offensive scaling occur while an impact expands, a beam bounces or an area persists. */
import {getCreatureBodyScale} from "@/lib/creatureBody";
import {arcNearMissPadding} from "@/lib/creatureHitbox";
import { createSpellProjectile, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { getSpellScalingProfile } from "@/lib/spellCategories";
import { resolveSpellDamage, resolveSpellAmount, getSpellLevelValue } from "@/lib/spellSystem";
import { resolveSpellDistance } from "@/lib/spellScaling";
import { distanceToSpellSegment } from "@/lib/spellVolley";
import { emitSpellAnimation } from "@/lib/spellAnimations";
import { playArcOfLightSound } from "@/lib/sounds";
import { subscribeSpellImpacts } from "@/lib/spellImpactEvents";
import type { SpellAmount } from "@/lib/relicSpellTypes";
import { conductivityBonus, rollConductivity } from "@/lib/conductivity";
import { isFrozen } from "@/lib/coldEffects";
/** A Lightning chain striking a Frozen enemy gains this one-shot relay. */
export const FROZEN_CONDUCTOR = { bounces:1, rangeMeters:2 } as const;
/** Ordinary spell JSON vocabulary; not implicitly accepted by relic Workshop. */
export type ChainBeamDeliveryDefinition = {
 type:"chainBeam";extraBounces:number[];chainRangeMeters:SpellAmount;initialRangeMeters:number;
 bounceDelaySeconds:number;preventImmediateBacktracking?:true;travelToFirstTarget?:true;travelBetweenTargets?:true;
 /** 20 means each extra bounce is ×1.2, multiplicatively compounded. */
 moreDamagePerBouncePercent?:SpellAmount;
};
type Point = {x:number;y:number};
type Animation = {id:string;durationMs?:number};
export type SpellProgram =
 | {type:"impactArea";radiusMeters:number;template:AutoAttackProjectile;animation:Animation}
 | {type:"chainBeam";phase:"seed"|"hit";extraBounces:number;rangeMeters:number;initialRangeMeters:number;delayMs:number;travelToFirstTarget?:boolean;travelBetweenTargets?:boolean;moreDamagePerBouncePercent?:number;bounceIndex?:number;previousTargetId?:string;originTargetId?:string;conductivityBounces?:number;conductivityReady?:boolean;frozenConductorTargetIds?:string[];frozenConductorReady?:boolean;frozenConductorReturned?:boolean;visualKey?:string;initialRay?:{end:Point;resume:Point;attemptedIds:string[]};missRay?:{end:Point;attemptedIds:string[]}}
 | {type:"areaWindow";phase:"seed";radiusMeters:number;durationMs:number;animation:Animation};
export type SpellProgramCombat = {creatures:readonly Creature[];position:(creature:Creature)=>Point|undefined;unitsPerMeter:number;isBlocked?:(from:Point,to:Point)=>boolean};
type Area = {packet:AutoAttackProjectile;center:Point;radiusMeters:number;startedAt:number;endsAt:number;seen:Set<Creature>;animation:Animation;shown:boolean};
type Beam = {packet:AutoAttackProjectile;from:Point;aim?:Point;fromTarget?:Creature;readyAt:number;initial:boolean;continuation?:boolean;rayEnd?:Point;attemptedIds?:string[]};
type State = {areas:Area[];beams:Beam[];impacts:Set<string>};
const states = new WeakMap<Creature,State>();
const state = (c:Creature) => {let s=states.get(c);if(!s)states.set(c,s={areas:[],beams:[],impacts:new Set()});return s;};
const id = () => globalThis.crypto?.randomUUID?.() ?? `spell-hit-${gameClock.now()}-${Math.random()}`;
/** Clone an already prepared packet, never rerun outgoing modifiers on a bounce. */
function cloneHit(packet:AutoAttackProjectile,target:Creature):AutoAttackProjectile {
 return {...packet,id:id(),target,targetTeam:target.team,damages:packet.damages.map(d=>({...d})),
   ailmentChanceBonus:{...packet.ailmentChanceBonus},returnBehavior:undefined,launchOrigin:undefined,
   delivery:{direct:true,origin:"caster"},scatterOffsetDegrees:0,launchDelayMs:0};
}
/** Snapshots authored rank, geometry and impact damage at the original cast. */
export function configureSpellProgram(packet:AutoAttackProjectile,definition:any,rank:number,values:Record<string,number>={}) {
 if(definition.onImpact?.type === "area") {
  const part=definition.onImpact,profile=getSpellScalingProfile({type:"aoe",element:part.element});
  const template=createSpellProjectile(packet.attacker,packet.target,{spellId:packet.spellId!,spellName:packet.spellName!,element:part.element,
    damage:resolveSpellDamage(packet.attacker,part,rank,values),spellScalingProfile:profile});
  template.delivery={direct:true}; template.castId=packet.castId;template.spellRank=rank;
  packet.spellProgram={type:"impactArea",radiusMeters:resolveSpellDistance(packet.attacker,part.radiusMeters,rank,"meters",1,profile),
    template,animation:part.animation ?? {id:"furnace-bloom"}};
 }
 const program=definition.deliveryProgram;
 if(program?.type === "chainBeam") {
  const authored:ChainBeamDeliveryDefinition=program;
  const more=resolveSpellAmount(packet.attacker,authored.moreDamagePerBouncePercent??0,rank,values);
  packet.spellProgram={type:"chainBeam",phase:"seed",travelToFirstTarget:program.travelToFirstTarget===true,travelBetweenTargets:program.travelBetweenTargets===true,moreDamagePerBouncePercent:Number.isFinite(more)?Math.max(0,more):0,bounceIndex:0,extraBounces:Math.max(0,Math.floor(getSpellLevelValue(program.extraBounces,rank))),
    rangeMeters:resolveSpellDistance(packet.attacker,program.chainRangeMeters,rank,"meters",1,packet.spellScalingProfile),
    initialRangeMeters:resolveSpellDistance(packet.attacker,program.initialRangeMeters,rank,"meters",1,packet.spellScalingProfile),delayMs:Math.max(0,program.bounceDelaySeconds*1000)};
  if(!program.travelToFirstTarget)packet.delivery={direct:true};
 }
 if(program?.type === "areaWindow") {
  packet.spellProgram={type:"areaWindow",phase:"seed",radiusMeters:resolveSpellDistance(packet.attacker,definition.radiusMeters,rank,"meters",1,packet.spellScalingProfile),
    durationMs:Math.max(0,program.durationSeconds*1000),animation:definition.animation ?? {id:"frost-nova"}};
  packet.delivery={direct:true};
 }
}
/** Adapters call this before drawing travel. Returning true consumes a program
 * seed, not a cast. Echoes can carry the same definition through this boundary. */
export function enqueueSpellProgram(packet:AutoAttackProjectile,from:Point,aim:Point,now=gameClock.now()) {
 const p=packet.spellProgram;
 if(p?.type === "chainBeam" && p.phase === "seed") {
  if(p.travelToFirstTarget)return false;
  // Independent seeds/echoes may share castId: never erase a different chain.
  packet.spellProgram={...p,visualKey:id()};
  state(packet.attacker).beams.push({packet,from:{...from},aim:{...aim},readyAt:now,initial:true});return true;
 }
 if(p?.type === "areaWindow") {
  state(packet.attacker).areas.push({packet,center:{...aim},radiusMeters:p.radiusMeters,startedAt:now,endsAt:now+p.durationMs,seen:new Set(),animation:p.animation,shown:false});return true;
 }
 return false;
}
subscribeSpellImpacts((packet,target,result,point)=>{
 const p=packet.spellProgram;
 if(!p || result.context.data.spellCountered || packet.spellLifetime?.cancelled)return;
 const s=state(packet.attacker),key=`${packet.id}:${packet.phase ?? "outward"}:${target.id}`;
 if(s.impacts.has(key))return;s.impacts.add(key);
 // Bounded bookkeeping, independent of hit damage and relic recursion limits.
 if(s.impacts.size>4096)s.impacts.delete(s.impacts.values().next().value!);
 const center=point ?? packet.aimPoint;if(!center)return;
 if(result.status==="dodged"){
  if(p.type==="chainBeam"&&p.phase==="hit"&&p.missRay){
   s.beams.push({packet,from:{...center},aim:{...p.missRay.end},rayEnd:{...p.missRay.end},attemptedIds:[...p.missRay.attemptedIds],readyAt:gameClock.now(),initial:true,continuation:(p.bounceIndex??0)>0});
  }
  return;
 }
 if(p.type === "impactArea") {
  queueImpactArea(packet,center);
 }
 const conductivityReady=p.type === "chainBeam" && (p.conductivityBounces??0)<conductivityBonus(packet).maximumBonusBounces && rollConductivity(packet,target);
 const frozenConductorReady=p.type === "chainBeam" && !p.frozenConductorTargetIds?.includes(target.id) && packet.damages.some(d=>d.element==="light"&&d.amount>0) && isFrozen(target);
 if(p.type === "chainBeam" && (p.phase === "hit" || p.travelToFirstTarget===true) && (p.extraBounces>0 || conductivityReady || frozenConductorReady)) {
  if(p.travelToFirstTarget){packet.target=target;packet.targetTeam=target.team;}
  packet.spellProgram={...p,conductivityReady,frozenConductorReady};
  s.beams.push({packet,from:{...center},fromTarget:target,readyAt:gameClock.now()+p.delayMs,initial:false});
 }
});
export type ProgramHit = {packet:AutoAttackProjectile;point:Point;from?:Point};
/** Called on the combat clock every frame by Room and Test Area. Damage still
 * goes through each adapter's normal hit/feedback/death/accounting path. */
export function advanceSpellPrograms(caster:Creature,combat:SpellProgramCombat,now=gameClock.now()):ProgramHit[] {
 const s=states.get(caster);if(!s)return [];
 if(!caster.isAlive()){states.delete(caster);return [];}
 if(!s.areas.length&&!s.beams.some(beam=>beam.readyAt<=now))return [];
 const units=Math.max(1,combat.unitsPerMeter),out:ProgramHit[]=[];
 const positions=new Map<Creature,Point>();
 for(const c of combat.creatures){if(c===caster||c.team===caster.team||!c.isAlive())continue;const pos=combat.position(c);if(pos)positions.set(c,pos);}
 const eligible=()=>positions.keys();
 s.areas=s.areas.filter(area=>{
  if(area.packet.spellLifetime?.cancelled)return false;
  if(!area.shown){area.shown=true;emitSpellAnimation({caster,center:area.center,radius:area.radiusMeters*units,
    element:area.packet.damages[0]?.element ?? "cold",animation:area.animation});}
  // A zero-duration impact is processed once on the next frame. A lingering
  // storm never catches entrants after its actual expiry, even on a slow frame.
  if(area.endsAt>area.startedAt && now>=area.endsAt)return false;
  for(const target of eligible()) {
   if(area.seen.has(target))continue;const pos=positions.get(target)!;
   if(Math.hypot(pos.x-area.center.x,pos.y-area.center.y)>area.radiusMeters*units)continue;
   area.seen.add(target);const hit=cloneHit(area.packet,target);hit.spellProgram=undefined;
   hit.aimPoint={...pos};hit.castOrigin={...pos};out.push({packet:hit,point:{...pos}});
  }
  return area.endsAt>area.startedAt;
 });
 const ready=s.beams.filter(b=>b.readyAt<=now);s.beams=s.beams.filter(b=>b.readyAt>now);
 for(const beam of ready) {
  const p=beam.packet.spellProgram;if(p?.type!=="chainBeam" || beam.packet.spellLifetime?.cancelled)continue;
  const from=beam.fromTarget ? combat.position(beam.fromTarget) ?? beam.from : beam.from;
  const conductivityBounces = p.conductivityBounces ?? 0, conductivity = conductivityBonus(beam.packet);
  const conductivityAvailable = p.conductivityReady === true && conductivityBounces < conductivity.maximumBonusBounces;
  const conductivityAdded = conductivityAvailable ? Math.min(conductivity.bounces, conductivity.maximumBonusBounces - conductivityBounces) : 0;
  const frozenConductorAvailable = p.frozenConductorReady === true;
  const bounceRangeMeters = p.rangeMeters + (conductivityAvailable ? conductivity.rangeMeters : 0) + (frozenConductorAvailable ? FROZEN_CONDUCTOR.rangeMeters : 0);
  if(conductivityAvailable)emitSpellAnimation({caster,center:{...from},radius:units*.7,element:"light",animation:{id:"light-burst",durationMs:220}});
  if(frozenConductorAvailable)emitSpellAnimation({caster,center:{...from},radius:units*.8,element:"light",animation:{id:"light-burst",durationMs:240}});
  let end:Point=from,chosen:Creature|undefined;
  let direction:Point|undefined,rayEnd:Point|undefined;
  const directionalContinuation = beam.initial || beam.continuation;
  if(directionalContinuation) {
   const aim=beam.aim ?? from,dx=aim.x-from.x,dy=aim.y-from.y,length=Math.hypot(dx,dy);
   if(length<=1e-8)continue;
   end=beam.rayEnd?{...beam.rayEnd}:{x:from.x+dx/length*p.initialRangeMeters*units,y:from.y+dy/length*p.initialRangeMeters*units};
   end=clipSpellLine(from,end,combat.isBlocked);
   direction={x:end.x-from.x,y:end.y-from.y};rayEnd={...end};
  }
  let bestDistance=Infinity;
  for(const [candidate,pos] of positions){
   const dx=pos.x-from.x,dy=pos.y-from.y,distance=dx*dx+dy*dy;
   if(distance>bestDistance||(distance===bestDistance&&chosen&&candidate.id.localeCompare(chosen.id)>=0))continue;
   if(directionalContinuation){const projection=direction?dx*direction.x+dy*direction.y:0;if(beam.attemptedIds?.includes(candidate.id)||!direction||projection<=0||projection>direction.x**2+direction.y**2||distanceToSpellSegment(pos,from,end)>units*.45*getCreatureBodyScale(candidate)+arcNearMissPadding()||combat.isBlocked?.(from,pos))continue;}
   else if(candidate.id===beam.packet.target.id||candidate.id===p.previousTargetId||(frozenConductorAvailable&&candidate.id===p.originTargetId)||distance>(bounceRangeMeters*units)**2||combat.isBlocked?.(from,pos))continue;
   chosen=candidate;bestDistance=distance;
  }
  // Frozen Conductor normally chooses the nearest other enemy (the loop above).
  // A return relic may instead spend its one fallback on the chain's first victim.
  const mayReturnToOrigin = !beam.initial && !chosen && frozenConductorAvailable && !p.frozenConductorReturned && caster.stats.elements.light.frozenConductorReturn>0 && p.originTargetId;
  if(mayReturnToOrigin) {
   const origin=[...positions.keys()].find(candidate=>candidate.id===p.originTargetId);
   const originPosition=origin&&positions.get(origin);
   if(origin&&originPosition&&Math.hypot(originPosition.x-from.x,originPosition.y-from.y)<=bounceRangeMeters*units&&!combat.isBlocked?.(from,originPosition)) {
    chosen=origin;end={...originPosition};
   }
  }
  const rayLengthSquared=direction?direction.x**2+direction.y**2:0;
  const chosenPosition=chosen?positions.get(chosen):undefined;
  const fraction=direction&&chosenPosition&&rayLengthSquared>0?Math.max(0,Math.min(1,((chosenPosition.x-from.x)*direction.x+(chosenPosition.y-from.y)*direction.y)/rayLengthSquared)):0;
  const resume=direction?{x:from.x+direction.x*fraction,y:from.y+direction.y*fraction}:from;
  if(chosen)end={...positions.get(chosen)!};
  const isArcOfLight=beam.packet.spellId==="arc-of-light";
  const projectileHop=p.travelBetweenTargets===true;
  if(!projectileHop)emitSpellAnimation({caster,center:{...from},end:{...end},radius:1,element:"light",replacementKey:isArcOfLight?undefined:p.visualKey,variant:isArcOfLight?"arc-lightning":undefined,animation:{id:"light-burst",durationMs:180}});
  if(!chosen)continue;
  if(isArcOfLight)playArcOfLightSound();
  const hit=cloneHit(beam.packet,chosen);
  // Prepared damage stays unchanged: never copy the previous victim's crit,
  // Shock, mitigation or resource loss into the next target. Only the MORE
  // coefficient compounds; the shared resolver applies it once per fresh hit.
  const prior=beam.packet.moreDamageMultiplier??1;
  const startsChain=beam.initial&&!beam.continuation;
  const repeatsDodgedBounce=beam.continuation===true;
  const more=startsChain||repeatsDodgedBounce?prior:prior*(1+(p.moreDamagePerBouncePercent??0)/100);
  if(!Number.isFinite(more)||more<0)continue; // fail closed on invalid/overflowed authoring
  const segmentDx=end.x-from.x,segmentDy=end.y-from.y,segmentLength=Math.hypot(segmentDx,segmentDy);
  const missEnd=beam.rayEnd ? {...beam.rayEnd} : segmentLength>1e-8 ? clipSpellLine(end,{x:end.x+segmentDx/segmentLength*bounceRangeMeters*units,y:end.y+segmentDy/segmentLength*bounceRangeMeters*units},combat.isBlocked) : {...end};
  const attemptedIds=[...(beam.attemptedIds??[]),chosen.id];
  hit.moreDamageMultiplier=more;
  hit.spellProgram={...p,phase:"hit",bounceIndex:repeatsDodgedBounce?(p.bounceIndex??0):(p.bounceIndex??0)+(startsChain?0:1),extraBounces:repeatsDodgedBounce?p.extraBounces:p.extraBounces-(startsChain?0:1)+conductivityAdded+(frozenConductorAvailable?FROZEN_CONDUCTOR.bounces:0),conductivityBounces:conductivityBounces+conductivityAdded,conductivityReady:undefined,frozenConductorTargetIds:frozenConductorAvailable?[...(p.frozenConductorTargetIds??[]),beam.packet.target.id]:p.frozenConductorTargetIds,frozenConductorReady:undefined,frozenConductorReturned:p.frozenConductorReturned||Boolean(mayReturnToOrigin&&chosen.id===p.originTargetId),previousTargetId:startsChain?undefined:repeatsDodgedBounce?p.previousTargetId:beam.packet.target.id,originTargetId:startsChain?chosen.id:p.originTargetId,initialRay:startsChain&&rayEnd?{end:rayEnd,resume,attemptedIds}:undefined,missRay:{end:missEnd,attemptedIds}};
  hit.aimPoint={...end};
  if(projectileHop){hit.castOrigin={...from};hit.delivery={origin:"caster",flight:"targeted",visual:beam.packet.delivery?.visual};out.push({packet:hit,from:{...from},point:{...end}});}
  else {hit.castOrigin={...end};out.push({packet:hit,point:{...end}});}
 }
 return out;
}
export function clearSpellPrograms(caster:Creature){states.delete(caster);}

/** Copy child templates as well as the visible parent when echo damage is scaled. */
export function cloneSpellProgramForEcho(program:SpellProgram|undefined,factor:number):SpellProgram|undefined {
 if(!program)return undefined;
 if(program.type!=="impactArea")return {...program};
 const damages=program.template.damages.map(d=>({...d,amount:d.amount*factor}));
 return {...program,template:{...program.template,damages,totalDamage:damages.reduce((n,d)=>n+d.amount,0)}};
}

function queueImpactArea(packet:AutoAttackProjectile,center:Point) {
 const p=packet.spellProgram;if(p?.type!=="impactArea" || packet.spellLifetime?.cancelled)return;
 const template={...p.template,castId:packet.castId,spellLifetime:packet.spellLifetime,
   ailmentChanceBonus:{...packet.ailmentChanceBonus},lineage:packet.lineage};
 const now=gameClock.now();state(packet.attacker).areas.push({packet:template,center:{...center},radiusMeters:p.radiusMeters,startedAt:now,endsAt:now,seen:new Set(),animation:p.animation,shown:false});
}
/** Terrain is a physical impact, not an invented on-hit event against a creature. */
export function notifySpellTerrainImpact(packet:AutoAttackProjectile,center:Point) {
 if(packet.spellProgram?.type!=="impactArea")return;
 const s=state(packet.attacker),key=`terrain:${packet.id}:${packet.phase ?? "outward"}`;
 if(s.impacts.has(key))return;s.impacts.add(key);if(s.impacts.size>4096)s.impacts.delete(s.impacts.values().next().value!);queueImpactArea(packet,center);
}
export function clipSpellLine(from:Point,to:Point,isBlocked?: (from:Point,to:Point)=>boolean):Point {
 if(!isBlocked?.(from,to))return to;
 let low=0,high=1;
 for(let i=0;i<14;i++){const t=(low+high)/2,p={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};if(isBlocked(from,p))high=t;else low=t;}
 return {x:from.x+(to.x-from.x)*low,y:from.y+(to.y-from.y)*low};
}
