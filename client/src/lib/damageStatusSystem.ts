import { avoidsAilment, ailmentEffectMultiplier } from "@/lib/ailmentDefenses";
import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import type { CastLineage } from "@/lib/structuredRelicTypes";
export type DamageStatusDefinition={id:string;name:string;element:string;chanceStat:string;effectStat:string;durationStat:string;reducedEffectStat?:string;effectivenessStat?:string};
export const SHOCK_DEFINITION:DamageStatusDefinition={id:"shock",name:"Shock",element:"light",chanceStat:"elements.light.shockChance",effectStat:"elements.light.shockEffect",effectivenessStat:"elements.light.increasedShockEffect",durationStat:"elements.light.shockDurationSeconds",reducedEffectStat:"reducedShockEffect"};
const definitions=new Map([[SHOCK_DEFINITION.id,SHOCK_DEFINITION]]);
export function registerDamageStatusDefinition(definition:DamageStatusDefinition){definitions.set(definition.id,definition);}
export type DamageStatusSnapshot={id:string;effectPercent:number;durationSeconds:number};
type Status={source:Creature;definition:DamageStatusDefinition;effectPercent:number;durationSeconds:number;expiresAt:number};
// A debuff belongs to its target. One record per status ID, never per attacker.
const incoming=new WeakMap<Creature,Map<string,Status>>();
const outgoing=new WeakMap<Creature,Set<Creature>>();
export type DamageStatusAppliedEvent={source:Creature;target:Creature;id:string;element:string;effectPercent:number;effectiveEffectPercent:number;durationSeconds:number;newApplication:boolean;effectIncreased:boolean;lineage?:CastLineage;now:number};
const deathFacts=new WeakMap<Creature,Record<string,DamageStatusFact>>();
export function captureDeathDamageStatusFacts(c:Creature){const facts=getDamageStatusFacts(c);deathFacts.set(c,facts);return facts;}
export function getDeathDamageStatusFacts(c:Creature){return deathFacts.get(c);}
const listeners=new Set<(event:DamageStatusAppliedEvent)=>void>();
export function subscribeDamageStatusApplied(listener:(event:DamageStatusAppliedEvent)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
function read(c:Creature,path?:string){if(!path)return 0;const value=Number(path.split(".").reduce((v:any,k)=>v?.[k],c.stats));return Number.isFinite(value)?value:0;}
export function pruneDamageStatuses(target:Creature,now=gameClock.wallNow()){
 const list=incoming.get(target);if(!list)return;
 for(const [id,status] of list)if(status.expiresAt<=now){list.delete(id);outgoing.get(status.source)?.delete(target);}
 if(!list.size)incoming.delete(target);
}
function effective(target:Creature,status:Status){return status.effectPercent*ailmentEffectMultiplier(target,status.definition.reducedEffectStat);}
export type DamageStatusFact={name:string;element:string;stacks:number;active:boolean;effectPercent:number;baseEffectPercent:number;expiresAt:number;durationSeconds:number;sourceId:string};
export function getDamageStatusFacts(target:Creature,now=gameClock.wallNow()):Record<string,DamageStatusFact>{
 pruneDamageStatuses(target,now);const result:Record<string,DamageStatusFact>={};
 for(const [id,s] of incoming.get(target)??[])result[id]={name:s.definition.name,element:s.definition.element,stacks:1,active:true,effectPercent:effective(target,s),baseEffectPercent:s.effectPercent,expiresAt:s.expiresAt,durationSeconds:s.durationSeconds,sourceId:s.source.id};
 return result;
}
/** Also readable during the death callback, before explicit cleanup. */
export function snapshotDamageStatus(target:Creature,id:string,now=gameClock.wallNow()):DamageStatusSnapshot|undefined{
 pruneDamageStatuses(target,now);const s=incoming.get(target)?.get(id);return s?{id,effectPercent:s.effectPercent,durationSeconds:s.durationSeconds}:undefined;
}
export function applyDamageStatus(source:Creature,target:Creature,id:string,options:{effectPercent?:number;durationSeconds?:number;lineage?:CastLineage}={},now=gameClock.wallNow()){
 const definition=definitions.get(id);if(!definition||avoidsAilment(target,id)||!source.isAlive()||!target.isAlive()||source.team===target.team)return false;
 const amount=options.effectPercent??(read(source,definition.effectStat)+read(source,definition.effectivenessStat));
 const duration=options.durationSeconds??read(source,definition.durationStat);
 if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(duration)||duration<=0)return false;
 deathFacts.delete(target);
 pruneDamageStatuses(target,now);let statuses=incoming.get(target);if(!statuses){statuses=new Map();incoming.set(target,statuses);}
 const prior=statuses.get(id),newApplication=!prior;
 const stronger=!prior||amount>prior.effectPercent;
 const expiry=now+duration*1000,extendsDuration=!prior||expiry>=prior.expiresAt;
 const status:Status={source:stronger?source:prior.source,definition,effectPercent:Math.max(amount,prior?.effectPercent??0),
   durationSeconds:extendsDuration?duration:prior.durationSeconds,expiresAt:Math.max(expiry,prior?.expiresAt??0)};
 statuses.set(id,status);
 if(prior && prior.source!==status.source)outgoing.get(prior.source)?.delete(target);
 let targets=outgoing.get(status.source);if(!targets){targets=new Set();outgoing.set(status.source,targets);}targets.add(target);
 const event:DamageStatusAppliedEvent={source,target,id,element:definition.element,effectPercent:amount,effectiveEffectPercent:effective(target,status),durationSeconds:status.durationSeconds,newApplication,effectIncreased:stronger,lineage:options.lineage,now};
 for(const listener of listeners)listener(event);return true;
}
export function applyHitDamageStatuses(p:AutoAttackProjectile,target:Creature,result:HitResolution,now=gameClock.wallNow()){
 if(p.damageClass==="secondary"||p.hitCategory==="damageOverTime"||result.status!=="hit"||!p.attacker.isAlive()||!target.isAlive())return;
 for(const definition of definitions.values()){
  if(!result.context.originalDamages.some(d=>d.element===definition.element&&d.damageType!=="true"&&d.amount>0))continue;
  const chance=Math.min(100,Math.max(0,read(p.attacker,definition.chanceStat)+(p.ailmentChanceBonus?.[definition.id] ?? 0)));
  if(chance>0&&Math.random()*100<chance){
   const baseEffect=read(p.attacker,definition.effectStat)+read(p.attacker,definition.effectivenessStat);
   const bonus=Number(p.damageStatusEffectBonus?.[definition.id])||0;
   applyDamageStatus(p.attacker,target,definition.id,{effectPercent:baseEffect+bonus,lineage:p.lineage},now);
  }
 }
}
export function getIncomingDamageIncrease(target:Creature,now=gameClock.wallNow()){return Object.values(getDamageStatusFacts(target,now)).reduce((sum,s)=>sum+s.effectPercent,0);}
export function removeDamageStatus(target:Creature,id?:string){const list=incoming.get(target);if(!list)return 0;let removed=0;for(const [key,s] of list)if(id===undefined||key===id){list.delete(key);outgoing.get(s.source)?.delete(target);removed++;}if(!list.size)incoming.delete(target);return removed;}
/** Target cleanup removes incoming debuffs. Source death does not erase a target-owned snapshot. */
export function clearCreatureDamageStatuses(c:Creature){removeDamageStatus(c);outgoing.delete(c);}
export function pruneOutgoingDamageStatuses(source:Creature,now=gameClock.wallNow()){for(const target of outgoing.get(source)??[])pruneDamageStatuses(target,now);}
export function getDamageStatusIndicators(source:Creature,now=gameClock.wallNow()){
 pruneOutgoingDamageStatuses(source,now);const result:{target:Creature;name:string;element:string;stacks:number;effectPercent:number}[]=[];
 for(const target of outgoing.get(source)??[])for(const s of incoming.get(target)?.values()??[])if(s.source===source)result.push({target,name:s.definition.name,element:s.definition.element,stacks:1,effectPercent:effective(target,s)});
 return result;
}
