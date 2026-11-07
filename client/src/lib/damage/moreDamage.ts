import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitContext } from "./types";
/** Separate MORE stage, not an increased-stat source or repeated outgoing pass.
 * Read-only packet: bounced clones must retain their unmultiplied prepared base. */
export function applyMoreDamageMultiplier(packet:AutoAttackProjectile,context:HitContext):HitContext {
  if(packet.damageClass==="secondary"||packet.hitCategory==="damageOverTime"||packet.moreDamageMultiplier===undefined)return context;
  const factor=packet.moreDamageMultiplier;
  if(!Number.isFinite(factor)||factor<0)return context;
  const damages=context.damages.map(d=>({...d,amount:d.amount*factor}));
  // Never allow Infinity/NaN into protective resources; bad authoring fails closed.
  const total=damages.reduce((sum,d)=>sum+Math.max(0,d.amount),0);
  if(!Number.isFinite(total)||damages.some(d=>!Number.isFinite(d.amount)))return {...context,damages:[],originalDamages:[],totalOriginalDamage:0,
    data:{...context.data,moreDamageMultiplier:factor,invalidMoreDamage:true}};
  return {...context,damages,originalDamages:damages.map(d=>({...d})),totalOriginalDamage:total,stage:"more-damage",
    data:{...context.data,moreDamageMultiplier:factor}};
}
