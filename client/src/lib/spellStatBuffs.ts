/** Ordinary spell stat grants: reversible contributions, same-id refresh/replacement.
 * One GameClock expiry task per buff, no polling loop or natural-regen mutation. */
import type {Creature} from "@/lib/creature";
import {gameClock} from "@/lib/gameClock";
export type SpellStatGrant={stat:string;amount:number};
export type SpellStatBuff={id:string;name:string;icon:string;element:string;expiresAt:number;grants:SpellStatGrant[];timer:number};
const buffs=new WeakMap<Creature,Map<string,SpellStatBuff>>();
function valid(c:Creature,path:string){
 if(path.split(".").some(p=>["__proto__","prototype","constructor"].includes(p)||p.startsWith("current")))return false;
 return Number.isFinite(path.split(".").reduce((v:any,p)=>v?.[p],c.stats));
}
export function removeSpellStatBuff(c:Creature,id:string){
 const map=buffs.get(c),old=map?.get(id);if(!old)return;
 map!.delete(id);gameClock.clearTimeout(old.timer);
 c.withDeferredAbsorptionRecalculation(()=>{for(const g of old.grants)c.ChangeStat(g.stat,-g.amount);});
 if(!map!.size)buffs.delete(c);
}
export function grantSpellStatBuff(c:Creature,details:Omit<SpellStatBuff,"expiresAt"|"timer">,seconds:number){
 if(!Number.isFinite(seconds)||seconds<=0||!c.isAlive()||details.grants.some(g=>!valid(c,g.stat)||!Number.isFinite(g.amount)))return false;
 // Delta replacement avoids temporary max-resource shrink/refill on recast.
 const map=buffs.get(c)??new Map<string,SpellStatBuff>(),old=map.get(details.id);
 if(old)gameClock.clearTimeout(old.timer);
 const before=new Map<string,number>(),after=new Map<string,number>();
 for(const g of old?.grants??[])before.set(g.stat,(before.get(g.stat)??0)+g.amount);
 for(const g of details.grants)after.set(g.stat,(after.get(g.stat)??0)+g.amount);
 c.withDeferredAbsorptionRecalculation(()=>{for(const stat of new Set([...before.keys(),...after.keys()])){const delta=(after.get(stat)??0)-(before.get(stat)??0);if(delta)c.ChangeStat(stat,delta);}});
 const state:SpellStatBuff={...details,grants:details.grants.map(g=>({...g})),expiresAt:gameClock.now()+seconds*1000,timer:0};
 map.set(details.id,state);buffs.set(c,map);
 state.timer=gameClock.setTimeout(()=>{if(buffs.get(c)?.get(details.id)===state)removeSpellStatBuff(c,details.id);},seconds*1000);
 return true;
}
export function spellStatBuffViews(c:Creature){return [...(buffs.get(c)?.values()??[])].filter(b=>b.expiresAt>gameClock.now());}
export function clearSpellStatBuffs(c:Creature){for(const id of [...(buffs.get(c)?.keys()??[])])removeSpellStatBuff(c,id);}
/** Strip on an isolated serializer copy, never remove/reapply on the live actor. */
export function stripSpellStatBuffs(source:Creature,copy:Creature){copy.withResourceReconstruction(()=>copy.withDeferredAbsorptionRecalculation(()=>{
 for(const buff of buffs.get(source)?.values()??[])for(const g of buff.grants)copy.ChangeStat(g.stat,-g.amount);
}));}
