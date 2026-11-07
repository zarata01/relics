import { playResolvedHitSound } from "@/lib/sounds/hitFeedback";
import type { Creature } from "@/lib/creature";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
export type CombatTelemetryEvent =
 | {type:"hit";projectile:AutoAttackProjectile;result:HitResolution}
 | {type:"death";creature:Creature;killer?:Creature}
 | {type:"counter";creature:Creature;key:string;amount:number}
 | {type:"resource";creature:Creature;key:string;amount:number}
 | {type:"cast";creature:Creature;spellId:string;relic:boolean;element?:string;target?:Creature};
type Listener=(event:CombatTelemetryEvent)=>void;
const listeners=new Set<Listener>();
const byCreature=new WeakMap<Creature,Set<Listener>>();
export function subscribeCreatureCombatTelemetry(creature:Creature,listener:Listener){
 let group=byCreature.get(creature);if(!group){group=new Set();byCreature.set(creature,group);}group.add(listener);
 return()=>{group!.delete(listener);if(!group!.size)byCreature.delete(creature);};
}
const latestHpHits=new WeakMap<Creature,{projectile:AutoAttackProjectile;result:HitResolution;hpAfter:number}>();
export function subscribeCombatTelemetry(listener:(event:CombatTelemetryEvent)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Observational only: a statistics consumer must never interrupt game math. */
export function emitCombatTelemetry(event:CombatTelemetryEvent){
 if((event.type==="resource" && event.key==="hpLost") || (event.type==="counter" && event.key==="deathsPrevented"))latestHpHits.delete(event.creature);
 if(event.type==="hit" && event.result.hpDamage>0)latestHpHits.set(event.result.context.target,{projectile:event.projectile,result:event.result,hpAfter:event.result.context.target.stats.currentHp});
 const target=event.type==="hit"?event.result.context.target:event.creature;
 for(const group of [listeners,byCreature.get(target)])if(group)for(const listener of group){try{listener(event);}catch(error){console.error("Combat statistics observer failed",error);}}
}
export function lastCommittedHpHit(creature:Creature){return latestHpHits.get(creature);}
export function publishHit(projectile:AutoAttackProjectile,result:HitResolution){
 emitCombatTelemetry({type:"hit",projectile,result});
 // Audio is observational: unsupported/blocked browser audio cannot interrupt damage.
 try { playResolvedHitSound(projectile,result); } catch { /* Audio unavailable; keep combat running. */ }
 return result;
}
