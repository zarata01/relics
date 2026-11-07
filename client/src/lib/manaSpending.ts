import {playManaFlushSound} from "@/lib/sounds";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { Creature } from "@/lib/creature";
export type ManaSpendReason = "spell" | "damage" | "generic" | "drain" | "burn" | "steal";
/** Forced removal is not payment. The legacy helper accepts these reasons for compatibility. */
export function isManaSpendingReason(reason: ManaSpendReason) { return reason !== "drain" && reason !== "burn" && reason !== "steal"; }
export type ManaSpentEvent = { creature: Creature; amount: number; requested: number; reason: ManaSpendReason; lineage?: CastLineage };
const origins=new WeakMap<Creature,CastLineage>();
export function withManaSpendLineage<T>(c:Creature,lineage:CastLineage|undefined,fn:()=>T):T{const before=origins.get(c);if(lineage)origins.set(c,lineage);try{return fn();}finally{if(before)origins.set(c,before);else origins.delete(c);}}
/** Shared resource-cost ancestry; shield payments must not restart a relic chain. */
export function getResourceSpendLineage(c: Creature) { return origins.get(c); }
const listeners = new Set<(event: ManaSpentEvent) => void>();
const modifiers = new Set<(creature: Creature, cost: number, reason: ManaSpendReason) => number>();
export function subscribeManaSpent(listener: (event: ManaSpentEvent) => void) { listeners.add(listener);return()=>{listeners.delete(listener);}; }
/** Cost modifiers apply to spells AND redirected damage. They must be pure. */
export function registerManaCostModifier(modifier: (creature: Creature,cost:number,reason:ManaSpendReason)=>number) {modifiers.add(modifier);return()=>{modifiers.delete(modifier);};}
export function getManaCost(creature: Creature, amount: number, reason: ManaSpendReason="generic") {
  if(!Number.isFinite(amount)||amount<0)return NaN;
  if (!isManaSpendingReason(reason)) return amount; // no payment discounts/modifiers on forced loss
  const rawEfficiency=Number(creature.stats.manaEfficiency);
  const efficiency=Number.isFinite(rawEfficiency)?rawEfficiency:0;
  const rawReduction=Number(creature.stats.reducedManaSpending);
  const reduction=Math.max(0,Math.min(100,Number.isFinite(rawReduction)?rawReduction:0));
  let cost=amount/(1+Math.max(0,efficiency)/100)*(1-reduction/100);
  for(const modifier of modifiers)cost=modifier(creature,cost,reason);
  return Number.isFinite(cost)?Math.max(0,cost):NaN;
}
/** Actual resource payment; used AFTER a quote has been checked, never repriced. */
export function spendQuotedMana(c:Creature,cost:number,requested:number,reason:ManaSpendReason="generic",partial=false){
  if(!Number.isFinite(cost)||cost<0 || (!partial&&c.stats.currentMana<cost))return 0;
  const spent=Math.min(Math.max(0,c.stats.currentMana),cost);c.stats.currentMana=Math.max(0,c.stats.currentMana-spent);
  if(spent>0 && spent>=c.stats.maxMana*.2)playManaFlushSound();
  if(spent>0 && isManaSpendingReason(reason))for(const listener of listeners)listener({creature:c,amount:spent,requested,reason,lineage:origins.get(c)});
  return spent;
}
export function spendManaDetailed(c:Creature,requested:number,options:{partial?:boolean;reason?:ManaSpendReason}={}){
  const reason=options.reason??"generic",cost=getManaCost(c,requested,reason);
  if(!Number.isFinite(cost))return{success:false,requested,consumed:0,covered:0,remaining:c.stats.currentMana};
  if(!options.partial && c.stats.currentMana<cost)return{success:false,requested,consumed:0,covered:0,remaining:c.stats.currentMana};
  const consumed=spendQuotedMana(c,cost,requested,reason,options.partial);
  const covered=cost===0?requested:Math.min(requested,requested*consumed/cost);
  return{success:covered>=requested-1e-9,requested,consumed,covered,remaining:c.stats.currentMana};
}
