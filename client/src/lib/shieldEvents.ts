import type { Creature } from "@/lib/creature";
export type ShieldEnd={creature:Creature;id:string;type:"temporary"|"elemental"|"universal"|"spell";reason:"damage"|"expiration";sourceId?:string;element?:string;amount:number};
const listeners=new Set<(event:ShieldEnd)=>void>();
const pending=new WeakMap<Creature,ShieldEnd[]>();
export function subscribeShieldEnd(fn:(event:ShieldEnd)=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
export function recordShieldEnd(event:ShieldEnd){if(event.reason==="damage"){const list=pending.get(event.creature)??[];list.push(event);pending.set(event.creature,list);}else for(const fn of listeners)fn(event);}
/** Damage events publish only after the complete hit receipt/resource commit. */
export function takeDamageShieldEnds(creature:Creature){const result=pending.get(creature)??[];pending.delete(creature);return result;}
