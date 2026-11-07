/** Source-owned temporary action defenses and interruption. No stat writes or spell IDs. */
import type {Creature} from "@/lib/creature";
export type ActionInterruption="movement"|"attack"|"cast"|"dash"|"freeze"|"death"|"cleanup";
export type ActionDefense={dodgeChance?:number;blockChance?:number;immuneAilments?:string[]};
const defenses=new WeakMap<Creature,Map<object,ActionDefense>>();
const interrupts=new WeakMap<Creature,(reason:ActionInterruption)=>void>();
export function ownActionDefense(c:Creature,value:ActionDefense){
 const token={},map=defenses.get(c)??new Map<object,ActionDefense>();map.set(token,value);defenses.set(c,map);
 return()=>{map.delete(token);if(!map.size)defenses.delete(c);};
}
export function effectiveActionDefense(c:Creature,key:"dodgeChance"|"blockChance"){
 if(!c.isAlive())return 0;
 return Math.max(0,...[...(defenses.get(c)?.values()??[])].map(d=>Math.min(100,Number(d[key])||0)));
}
export function actionImmuneTo(c:Creature,id:string){return c.isAlive()&&[...(defenses.get(c)?.values()??[])].some(d=>d.immuneAilments?.includes(id));}
export function ownActionInterruption(c:Creature,callback:(reason:ActionInterruption)=>void){
 interrupts.set(c,callback);return()=>{if(interrupts.get(c)===callback)interrupts.delete(c);};
}
export function requestActionInterruption(c:Creature,reason:ActionInterruption){interrupts.get(c)?.(reason);}
