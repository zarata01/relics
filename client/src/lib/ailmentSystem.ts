import { copyLineage, mergeLineages } from "@/lib/effectLineage";
import { isFrozen } from "@/lib/coldEffects";
import { avoidsAilment, ailmentEffectMultiplier } from "@/lib/ailmentDefenses";
import { gameClock } from "@/lib/gameClock";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { Creature } from "@/lib/creature";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import { getCombatRoster } from "@/lib/combatRoster";

export type AilmentDefinition = { id: string; name: string; element: string; chanceStat: string;
  durationStat: string; intervalStat: string; damagePercentStat: string };
// Keep the stable ignite ID/stat paths used by existing saves and the Fire tree.
export const IGNITE_DEFINITION: AilmentDefinition = { id:"ignite", name:"Burn", element:"fire",
  chanceStat:"elements.fire.igniteChance", durationStat:"elements.fire.igniteDurationSeconds",
  intervalStat:"elements.fire.igniteTickIntervalSeconds", damagePercentStat:"elements.fire.igniteDamagePercent" };
export const BLEED_DEFINITION: AilmentDefinition = { id:"bleed", name:"Bleed", element:"physical",
  chanceStat:"elements.physical.bleedChance", durationStat:"elements.physical.bleedDurationSeconds",
  intervalStat:"elements.physical.bleedTickIntervalSeconds", damagePercentStat:"elements.physical.bleedDamagePercent" };
const definitions = new Map([[IGNITE_DEFINITION.id, IGNITE_DEFINITION],[BLEED_DEFINITION.id,BLEED_DEFINITION]]);
export function registerAilmentDefinition(definition: AilmentDefinition) { definitions.set(definition.id, definition); }
type Ailment = { definition: AilmentDefinition; target: Creature; damage: number; remainingDamage: number;
  fullDamage: number; durationMs: number; intervalMs: number; nextAt: number; lastAt: number; expiresAt: number; lineage: CastLineage; lastTargetPosition?:{x:number;y:number} };
const states = new WeakMap<Creature, Map<Creature, Map<string,Ailment>>>();
const incoming = new WeakMap<Creature, Set<Creature>>();
const pending = new WeakMap<Creature, AutoAttackProjectile[]>();
export type BurnAppliedEvent = { source:Creature; target:Creature; id:string; element:string; now:number;
  newApplication:boolean; damage:number; damagePerTick:number; durationSeconds:number; intervalSeconds:number; lineage?:CastLineage };
const listeners = new Set<(event:BurnAppliedEvent)=>void>();
export const FIRE_SPREAD = { rangeMeters: 4 } as const;
export function subscribeBurnApplied(listener:(event:BurnAppliedEvent)=>void) { listeners.add(listener); return ()=>{listeners.delete(listener);}; }
const read = (c:Creature,path:string,fallback=0) => {
  const raw=path.split(".").reduce((v:any,k)=>v?.[k],c.stats);
  const value=Number(raw); return raw != null && Number.isFinite(value) ? value : fallback;
};
const lineageCopy = copyLineage;
function packet(caster:Creature,a:Ailment,damage:number,now:number):AutoAttackProjectile {
  return {id:crypto.randomUUID(),kind:"spell",source:"spell",damageClass:"secondary",hitCategory:"damageOverTime",attacker:caster,
    target:a.target,attackerTeam:caster.team,targetTeam:a.target.team,damages:[{element:a.definition.element,amount:damage}],totalDamage:damage,
    speed:1,createdAt:now,destroyOnFirstHit:true,spellId:`ailment:${a.definition.id}`,spellName:a.definition.name,
    dotFullDamage:a.fullDamage,delivery:{origin:"caster",direct:true},
    lineage:{...lineageCopy(a.lineage),tags:[...new Set([...a.lineage.tags,"damageOverTime",a.definition.id])]}};
}
function unlink(caster:Creature,target:Creature) {
  states.get(caster)?.delete(target); incoming.get(target)?.delete(caster);
  if (!incoming.get(target)?.size) incoming.delete(target);
}
/** Explicit contribution API also supports a future ground-exit producer. Inputs
 * are per-tick damage BEFORE source Burn/DoT duration/speed, never raw hit damage.
 * A ground producer must own enter/exit identity; this function does not invent it. */
export function applyBurnContribution(source:Creature,target:Creature,options:{damagePerTick:number;durationSeconds?:number;intervalSeconds?:number;lineage?:CastLineage},now=gameClock.wallNow()) {
  if(avoidsAilment(target,"ignite"))return false;
  return applyContribution(source,target,IGNITE_DEFINITION,{...options,damagePerTick:options.damagePerTick*ailmentEffectMultiplier(target)},now);
}
function applyContribution(source:Creature,target:Creature,definition:AilmentDefinition,options:{damagePerTick:number;durationSeconds?:number;intervalSeconds?:number;lineage?:CastLineage;resolved?:boolean},now:number) {
  if(!source.isAlive()||!target.isAlive()||source===target||source.team===target.team)return false;
  const burn=definition.id===IGNITE_DEFINITION.id;
  if(burn&&isFrozen(target))return false;
  const durationFactor=options.resolved?1:Math.max(0,1+(read(source,"increasedDotDuration")+(burn?read(source,"elements.fire.increasedBurnDuration"):0))/100);
  const speedFactor=options.resolved?1:1+(read(source,"increasedDotTickSpeed")+(burn?read(source,"elements.fire.increasedBurnTickSpeed"):0))/100;
  const baseDuration=options.durationSeconds ?? read(source,definition.durationStat,burn?4:0);
  const baseInterval=options.intervalSeconds ?? read(source,definition.intervalStat,burn?0.25:0);
  const durationMs=baseDuration*durationFactor*1000;
  const intervalMs=baseInterval/speedFactor*1000;
  const damage=options.damagePerTick*(options.resolved?1:Math.max(0,1+(burn?read(source,"elements.fire.increasedBurnDamage"):0)/100));
  const contribution=damage*durationMs/intervalMs;
  if(![damage,durationMs,intervalMs,contribution].every(v=>Number.isFinite(v)&&v>0)||speedFactor<=0)return false;
  let targets=states.get(source);if(!targets){targets=new Map();states.set(source,targets);}
  let ailments=targets.get(target);if(!ailments){ailments=new Map();targets.set(target,ailments);}
  const previous=ailments.get(definition.id);
  // Expired but undelivered active-time ticks remain payable until polled. Do
  // not silently discard that remaining budget when another hit arrives first.
  const remaining=previous?.remainingDamage ?? 0;
  const fullDuration=Math.max(durationMs,Math.max(0,(previous?.expiresAt ?? now)-now));
  const interval=Math.min(intervalMs,previous?.intervalMs ?? intervalMs);
  const instantFraction=burn?Math.min(100,Math.max(0,read(source,"elements.fire.instantBurnDamagePercent")))/100:0;
  const instant=contribution*instantFraction;
  const total=remaining+contribution-instant;
  const a:Ailment={definition,target,damage:total*interval/fullDuration,remainingDamage:total,fullDamage:total,durationMs:fullDuration,
    intervalMs:interval,nextAt:Math.max(now,Math.min(previous?.nextAt ?? now+interval,now+interval)),lastAt:now,expiresAt:now+fullDuration,lineage:previous ? mergeLineages(previous.lineage,options.lineage) : lineageCopy(options.lineage),lastTargetPosition:definition.id==="bleed"?getCombatRoster(source)?.position(target):undefined};
  if(!Number.isFinite(total)||!Number.isFinite(a.damage))return false;
  ailments.set(definition.id,a);
  let sources=incoming.get(target);if(!sources){sources=new Set();incoming.set(target,sources);}sources.add(source);
  if(instant>0){const queue=pending.get(source)??[];queue.push(packet(source,{...a,fullDamage:contribution},instant,now));pending.set(source,queue);}
  for(const listener of listeners)listener({source,target,id:definition.id,element:definition.element,now,
    newApplication:!previous||previous.expiresAt<=now,damage:contribution,damagePerTick:a.damage,
    durationSeconds:fullDuration/1000,intervalSeconds:interval/1000,lineage:options.lineage});
  return true;
}
export type PreparedBurn={damagePerTick:number;durationSeconds:number;intervalSeconds:number;fullDamage:number};
export function prepareHitBurn(p:AutoAttackProjectile,target:Creature,result:HitResolution):PreparedBurn|undefined{
 if(p.damageClass==="secondary"||p.hitCategory==="damageOverTime"||result.status!=="hit"||!p.attacker.isAlive()||!target.isAlive()||isFrozen(target))return;
 const source=p.attacker,actual=Number((result.context.data.actualResourceDamageByElement as Record<string,number>|undefined)?.fire??0);
 const chance=Math.min(100,Math.max(0,read(source,IGNITE_DEFINITION.chanceStat)+(p.ailmentChanceBonus?.ignite ?? 0)));
 if(actual<=0||chance<=0||(chance<100&&Math.random()*100>=chance)||avoidsAilment(target,"ignite"))return;
 const modifiers=p.burnModifiers;
 const damagePerTick=actual*Math.max(0,read(source,IGNITE_DEFINITION.damagePercentStat,25))/100*ailmentEffectMultiplier(target)*Math.max(0,1+(modifiers?.increasedDamagePercent ?? 0)/100)*Math.max(0,1+read(source,"elements.fire.increasedBurnDamage")/100);
 const duration=read(source,IGNITE_DEFINITION.durationStat,4)*Math.max(0,1+(read(source,"increasedDotDuration")+read(source,"elements.fire.increasedBurnDuration"))/100)*Math.max(0,1+(modifiers?.increasedDurationPercent ?? 0)/100);
 const interval=read(source,IGNITE_DEFINITION.intervalStat,.25)/(1+(read(source,"increasedDotTickSpeed")+read(source,"elements.fire.increasedBurnTickSpeed"))/100);
 const fullDamage=damagePerTick*duration/interval;
 return [damagePerTick,duration,interval,fullDamage].every(v=>Number.isFinite(v)&&v>0)?{damagePerTick,durationSeconds:duration,intervalSeconds:interval,fullDamage}:undefined;
}
export function commitHitBurn(p:AutoAttackProjectile,target:Creature,burn:PreparedBurn,now=gameClock.wallNow()){
 return applyContribution(p.attacker,target,IGNITE_DEFINITION,{damagePerTick:burn.damagePerTick,durationSeconds:burn.durationSeconds,intervalSeconds:burn.intervalSeconds,lineage:p.lineage,resolved:true},now);
}
/** Copy the post-hit, source-owned Burn in full to every supplied enemy. */
export function spreadBurn(source:Creature,origin:Creature,targets:readonly Creature[],now=gameClock.wallNow()) {
 const burn=states.get(source)?.get(origin)?.get(IGNITE_DEFINITION.id);
 if(!burn || burn.expiresAt<=now || burn.remainingDamage<=0)return 0;
 let spread=0;
 for(const target of targets){
  if(!target.isAlive()||target===origin||target.team===source.team||avoidsAilment(target,"ignite")||isFrozen(target))continue;
  const clone:Ailment={...burn,target,remainingDamage:burn.fullDamage,fullDamage:burn.fullDamage,nextAt:now+burn.intervalMs,lastAt:now,expiresAt:now+burn.durationMs,lineage:lineageCopy(burn.lineage)};
  let byTarget=states.get(source);if(!byTarget){byTarget=new Map();states.set(source,byTarget);}
  let ailments=byTarget.get(target);if(!ailments){ailments=new Map();byTarget.set(target,ailments);}
  const previous=ailments.get(IGNITE_DEFINITION.id);ailments.set(IGNITE_DEFINITION.id,clone);
  let sources=incoming.get(target);if(!sources){sources=new Set();incoming.set(target,sources);}sources.add(source);
  for(const listener of listeners)listener({source,target,id:"ignite",element:"fire",now,newApplication:!previous||previous.expiresAt<=now,damage:clone.fullDamage,damagePerTick:clone.damage,durationSeconds:clone.durationMs/1000,intervalSeconds:clone.intervalMs/1000,lineage:clone.lineage});
  spread++;
 }
 return spread;
}
export function clearIncomingBurn(target:Creature){
 for(const source of [...(incoming.get(target)??[])]){
  const list=states.get(source)?.get(target);list?.delete(IGNITE_DEFINITION.id);if(!list?.size)unlink(source,target);
  const queued=pending.get(source);if(queued)pending.set(source,queued.filter(p=>p.target!==target||p.spellId!=="ailment:ignite"));
 }
}
/** One chance roll per registered ailment/landed hit. Actual committed Fire
 * includes shields and actual mana removed; fully prevented hits cannot Burn. */
export function applyHitAilments(p:AutoAttackProjectile,target:Creature,result:HitResolution,now=gameClock.wallNow(),skipBurn=false) {
  if(p.damageClass==="secondary"||p.hitCategory==="damageOverTime"||result.status!=="hit"||!p.attacker.isAlive()||!target.isAlive())return;
  const actual=result.context.data.actualResourceDamageByElement as Record<string,number>|undefined;
  for(const definition of definitions.values()) {
    if(skipBurn&&definition.id===IGNITE_DEFINITION.id)continue;
    const sourceDamage=actual?.[definition.element] ?? 0;
    const chance=Math.min(100,Math.max(0,read(p.attacker,definition.chanceStat)+(p.ailmentChanceBonus?.[definition.id] ?? 0)));
    if(sourceDamage<=0||chance<=0||Math.random()*100>=chance||avoidsAilment(target,definition.id))continue;
    applyContribution(p.attacker,target,definition,{damagePerTick:sourceDamage*Math.max(0,read(p.attacker,definition.damagePercentStat,definition.id==="ignite"?25:0))/100*ailmentEffectMultiplier(target),lineage:p.lineage},now);
  }
}
/** Poll from existing adapters. Active-clock overdue ticks are consumed once,
 * including a fractional final tick. Pause does not advance this clock. Each
 * target/ailment emits at most 128 packets per pulse; backlog is retained. */
export function collectAilmentTicks(caster:Creature,now=gameClock.wallNow()):AutoAttackProjectile[] {
  if(!caster.isAlive()){clearOutgoingAilments(caster);return [];}
  const projectiles=(pending.get(caster)??[]).filter(p=>p.target.isAlive());pending.delete(caster);
  const targets=states.get(caster);if(!targets)return projectiles;
  for(const [target,ailments] of targets) {
    for(const [id,a] of ailments) {
      if(!target.isAlive()){ailments.delete(id);continue;}
      let emitted=0;
      while(a.remainingDamage>1e-9 && now>=Math.min(a.nextAt,a.expiresAt) && emitted<128) {
        const last=a.nextAt>=a.expiresAt;
        const deadline=Math.min(a.nextAt,a.expiresAt);
        const position=getCombatRoster(caster)?.position(target),moving=a.definition.id==="bleed"&&!!position&&!!a.lastTargetPosition&&Math.hypot(position.x-a.lastTargetPosition.x,position.y-a.lastTargetPosition.y)>.5;
        if(position)a.lastTargetPosition={...position};
        const amount=last?a.remainingDamage:Math.min(a.damage*Math.max(0,deadline-a.lastAt)/a.intervalMs*(moving?2:1),a.remainingDamage);
        a.lastAt=deadline;
        a.remainingDamage=Math.max(0,a.remainingDamage-amount);a.nextAt+=a.intervalMs;emitted++;
        if(amount>0)projectiles.push(packet(caster,a,amount,now));
      }
      if(a.remainingDamage<=1e-9)ailments.delete(id);
    }
    if(!ailments.size)unlink(caster,target);
  }
  return projectiles;
}
export function clearOutgoingAilments(caster:Creature) {
  for(const target of states.get(caster)?.keys()??[])incoming.get(target)?.delete(caster);
  states.delete(caster);pending.delete(caster);
}
export function getAilmentIndicators(caster:Creature,now=gameClock.wallNow()) {
  return Array.from(states.get(caster)?.entries()??[]).flatMap(([target,ailments])=>Array.from(ailments.values())
    .filter(a=>target.isAlive()&&a.expiresAt>now&&a.remainingDamage>0).map(a=>({target,name:a.definition.name,element:a.definition.element,stacks:1})));
}
/** Omit source for any-attacker facts; pass source for explicit own-Burn rules.
 * Multiple sources stay independent; aggregate facts report their summed budget. */
export function getAilmentFacts(source:Creature|undefined,target:Creature,now=gameClock.wallNow()) {
  const result:Record<string,{name:string;element:string;stacks:number;active:boolean;damagePerTick:number;remainingDamage:number;fullDamage:number;expiresAt:number;sourceIds:string[]}>= {};
  for(const caster of source?[source]:incoming.get(target)??[]) {
    if(!caster.isAlive()||!target.isAlive())continue;
    for(const a of states.get(caster)?.get(target)?.values()??[]) {
      if(a.expiresAt<=now||a.remainingDamage<=0)continue;
      const fact=result[a.definition.id]??={name:a.definition.name,element:a.definition.element,stacks:0,active:true,damagePerTick:0,remainingDamage:0,fullDamage:0,expiresAt:0,sourceIds:[]};
      fact.stacks++;fact.damagePerTick+=a.damage;fact.remainingDamage+=a.remainingDamage;fact.fullDamage+=a.fullDamage;
      fact.expiresAt=Math.max(fact.expiresAt,a.expiresAt);fact.sourceIds.push(caster.id);
    }
  }
  return result;
}

/** Remaining unpaid Burn across its independent sources, including overdue unpaid ticks. */
export function getRemainingBurnDamage(target:Creature){
  let total=0;
  for(const caster of incoming.get(target)??[])if(caster.isAlive())total+=states.get(caster)?.get(target)?.get(IGNITE_DEFINITION.id)?.remainingDamage??0;
  return total;
}
/** Consume Burn like elapsed tick time, not a new hit or a newly scaled DoT.
 * All source-owned Burns advance by the same virtual time. Exhausted sources
 * drop out naturally; partial sources keep their tick damage/cadence and end sooner.
 * This does not emit ticks, resource damage or ailment-application events. */
export function consumeBurnDamage(target:Creature,amount:number){
  if(!Number.isFinite(amount)||amount<=0)return 0;
  const pools=Array.from(incoming.get(target)??[]).flatMap(source=>{
    const a=states.get(source)?.get(target)?.get(IGNITE_DEFINITION.id);
    return source.isAlive()&&a&&a.remainingDamage>0&&a.damage>0?[{source,a,rate:a.damage/a.intervalMs}]:[];
  });
  const budget=Math.min(amount,pools.reduce((sum,p)=>sum+p.a.remainingDamage,0));
  if(budget<=0)return 0;
  // Find the common virtual elapsed time; saturation preserves each source's ownership.
  let low=0,high=Math.max(...pools.map(p=>p.a.remainingDamage/p.rate));
  for(let i=0;i<48;i++){
    const mid=(low+high)/2,spent=pools.reduce((sum,p)=>sum+Math.min(p.a.remainingDamage,p.rate*mid),0);
    if(spent<budget)low=mid;else high=mid;
  }
  let consumed=0;
  for(const {source,a,rate} of pools){
    const used=Math.min(a.remainingDamage,rate*high);consumed+=used;a.remainingDamage=Math.max(0,a.remainingDamage-used);
    a.expiresAt=Math.max(a.lastAt,a.expiresAt-used/rate);
    if(a.remainingDamage<=1e-8){const list=states.get(source)?.get(target);list?.delete(IGNITE_DEFINITION.id);if(!list?.size)unlink(source,target);}
  }
  return Math.min(amount,consumed);
}
