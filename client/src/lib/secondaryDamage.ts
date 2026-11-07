import type { Creature } from "@/lib/creature";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import { copyLineage } from "@/lib/effectLineage";
export const SHATTER_DEFINITION={radiusMeters:4,projectileSpeed:640,projectileCount:4,explosionPercent:100,projectilePercent:50};
export const FROZEN_SHATTER_DEFINITION={projectileSpeed:760,projectileCount:3};
type Reaction={target:Creature;amount:number;lineage:CastLineage;center?:{x:number;y:number}};
type FrozenShatter={target:Creature;physicalDamage:number;coldDamage:number;lineage:CastLineage;center?:{x:number;y:number}};
const queued=new WeakMap<Creature,Reaction[]>();
const frozenShatters=new WeakMap<Creature,FrozenShatter[]>();
export function queueThermalShatter(source:Creature,target:Creature,amount:number,lineage?:CastLineage,center?:{x:number;y:number}){
 const bonus=Number(source.stats.increasedThermalShatterDamage)||0;
 amount*=Math.max(0,1+bonus/100); // Explicit core-definition multiplier, never ordinary Fire/Cold/Control scaling.
 if(!Number.isFinite(amount)||amount<=0)return;const list=queued.get(source)??[];
 list.push({target,amount,center:center?{...center}:undefined,lineage:{...copyLineage(lineage),tags:[...(lineage?.tags??[]),"secondary","thermalShatter"]}});queued.set(source,list);
}
export function takeThermalShatters(source:Creature){const list=queued.get(source)??[];queued.delete(source);return list;}
export function queueFrozenShatter(source:Creature,target:Creature,physicalDamage:number,freezePower:number,lineage?:CastLineage,center?:{x:number;y:number}){
 const bonus=Number(source.stats.increasedFrozenShatterDamage)||0,scale=Math.max(0,1+bonus/100);
 const physical=Math.max(0,physicalDamage)*scale/FROZEN_SHATTER_DEFINITION.projectileCount,cold=Math.max(0,freezePower)*scale/FROZEN_SHATTER_DEFINITION.projectileCount;
 if(!Number.isFinite(physical)||!Number.isFinite(cold)||(physical<=0&&cold<=0))return;const list=frozenShatters.get(source)??[];
 list.push({target,physicalDamage:physical,coldDamage:cold,center:center?{...center}:undefined,lineage:{...copyLineage(lineage),tags:[...(lineage?.tags??[]),"secondary","frozenShatter"]}});frozenShatters.set(source,list);
}
export function takeFrozenShatters(source:Creature){const list=frozenShatters.get(source)??[];frozenShatters.delete(source);return list;}
export function clearSecondaryDamage(source:Creature){queued.delete(source);frozenShatters.delete(source);}
/** A fixed, already-scaled damage packet; normal defensive hit resolution still applies. */
export function createSecondaryHit(source:Creature,target:Creature,element:string,amount:number,now:number,lineage?:CastLineage):AutoAttackProjectile{
 return {id:crypto.randomUUID(),kind:"spell",source:"spell",spellId:"core:thermal-shatter",spellName:"Thermal Shatter",damageClass:"secondary",
 attacker:source,target,attackerTeam:source.team,targetTeam:target.team,damages:[{element,amount}],totalDamage:amount,
 speed:SHATTER_DEFINITION.projectileSpeed,createdAt:now,destroyOnFirstHit:true,spellElements:[element],lineage:copyLineage(lineage)};
}
export function createFrozenShatterShard(source:Creature,target:Creature,physicalDamage:number,coldDamage:number,now:number,lineage?:CastLineage):AutoAttackProjectile{
 const damages=[{element:"physical" as const,amount:physicalDamage},{element:"cold" as const,amount:coldDamage}].filter(d=>d.amount>0);
 return {id:crypto.randomUUID(),kind:"spell",source:"spell",spellId:"core:frozen-shatter",spellName:"Frozen Shatter",damageClass:"secondary",attacker:source,target,attackerTeam:source.team,targetTeam:target.team,damages,totalDamage:damages.reduce((sum,d)=>sum+d.amount,0),speed:FROZEN_SHATTER_DEFINITION.projectileSpeed,createdAt:now,destroyOnFirstHit:true,spellElements:["physical","cold"],lineage:copyLineage(lineage)};
}
