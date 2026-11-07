import { getDamageStatusFacts } from "@/lib/damageStatusSystem";
import type { HitContext } from "./types";
/** Live target amplification, once per impact, after evasion/mark commitment
 * and before mitigation/resources. Preserve true-damage coefficients. */
export function damageAmplificationLayer(context:HitContext){
  const statuses=getDamageStatusFacts(context.target);
  const increase=Object.values(statuses).reduce((sum,s)=>sum+s.effectPercent,0);let added=0;
  const damages=context.damages.map(d=>{
    if(d.damageType==="true")return {...d};
    const amount=Math.max(0,d.amount)*(1+increase/100);added+=amount-d.amount;return {...d,amount};
  });
  return {context:{...context,damages,stage:"damage-amplification",data:{...context.data,
    damageTakenStatuses:statuses,damageTakenIncreasePercent:increase,shockEffectPercent:statuses.shock?.effectPercent??0,amplifiedDamage:added}},added};
}
