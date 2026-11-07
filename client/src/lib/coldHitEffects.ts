import { gameClock } from "@/lib/gameClock";
import { queueThermalShatter, queueFrozenShatter } from "@/lib/secondaryDamage";
import { applyColdEffect, prepareColdEffect, removeFreeze, isFrozen, consumeFreezePower, getColdStatusFacts } from "@/lib/coldEffects";
import { prepareHitBurn, commitHitBurn, applyHitAilments, clearIncomingBurn, consumeBurnDamage, getRemainingBurnDamage } from "@/lib/ailmentSystem";
import { readAilmentStat as read } from "@/lib/ailmentDefenses";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitContext,HitResolution } from "@/lib/damage/types";
/** Cancellation precedes target amplification and mitigation. Never modify the source snapshot. */
export function cancelOpposingColdFire(context:HitContext):HitContext {
  let fireCancelled=0,coldCancelled=0;
  const damages=context.damages.map(d=>{
    let cancelled=0;
    if(d.element==="fire")cancelled=consumeFreezePower(context.target,Math.max(0,d.amount));
    // Cold DoT cannot create Freeze; its Burn-cancellation policy is not defined yet.
    if(d.element==="cold"&&!context.data.isDamageOverTime)cancelled=consumeBurnDamage(context.target,Math.max(0,d.amount));
    if(d.element==="fire")fireCancelled+=cancelled;else coldCancelled+=cancelled;
    return {...d,amount:Math.max(0,d.amount-cancelled)};
  });
  return {...context,damages,data:{...context.data,fireConsumedByFreeze:fireCancelled,coldConsumedByBurn:coldCancelled}};
}
export function applyHitColdEffects(p:AutoAttackProjectile,target:AutoAttackProjectile["target"],result:HitResolution,now=gameClock.wallNow()){
  if(p.damageClass==="secondary"||p.hitCategory==="damageOverTime"||result.status!=="hit"||!p.attacker.isAlive()||!target.isAlive())return;
  const actual=Number((result.context.data.actualResourceDamageByElement as Record<string,number>|undefined)?.cold??0);
  const burn=prepareHitBurn(p,target,result);
  const roll=(id:"chill"|"freeze")=>{const chance=Math.min(100,Math.max(0,read(p.attacker,`elements.cold.${id}Chance`)+(p.ailmentChanceBonus?.[id] ?? 0)));return actual>0&&chance>0&&(chance>=100||Math.random()*100<chance)?prepareColdEffect(p.attacker,target,id,actual):undefined;};
  const chill=roll("chill"),freeze=roll("freeze");
  // Atomic replacement: no transient Burn, Freeze, instant tick or application event leaks.
  if(burn&&freeze&&!isFrozen(target)&&getRemainingBurnDamage(target)<=1e-9){
    clearIncomingBurn(target);removeFreeze(target);
    queueThermalShatter(p.attacker,target,burn.fullDamage+freeze.power,p.lineage,result.context.data.hitPosition as {x:number;y:number}|undefined);
  }else{
    if(burn)commitHitBurn(p,target,burn,now);
    if(freeze)applyColdEffect(p.attacker,target,"freeze",{prepared:freeze,lineage:p.lineage},now);
  }
  if(chill)applyColdEffect(p.attacker,target,"chill",{prepared:chill,lineage:p.lineage},now);
  applyHitAilments(p,target,result,now,true); // Registered non-Burn ailments keep their existing route.
}
/** A deliberate Physical strike can consume an already-active Freeze to use the
 * same shard reaction as a Frozen kill. It never runs for secondary damage or a
 * target that has already died (the death pipeline owns that shatter). */
export function tryFrozenShatterOnHit(p:AutoAttackProjectile,target:AutoAttackProjectile["target"],result:HitResolution,now=gameClock.wallNow()){
 if(p.damageClass==="secondary"||p.hitCategory==="damageOverTime"||result.status!=="hit"||!target.isAlive()||result.context.data.frozenAtHitStart!==true)return false;
 const chance=Math.max(0,Math.min(100,p.frozenShatterChance??0));
 const physical=Number((result.context.data.actualResourceDamageByElement as Record<string,number>|undefined)?.physical)||0;
 const freezePower=Number(getColdStatusFacts(target,now).freeze?.power)||0;
 if(chance<=0||physical<=0||freezePower<=0||(chance<100&&Math.random()*100>=chance))return false;
 const consumed=consumeFreezePower(target,freezePower,now);
 if(consumed<=0)return false;
 queueFrozenShatter(p.attacker,target,physical,consumed,p.lineage,result.context.data.hitPosition as {x:number;y:number}|undefined);
 return true;
}
