import { isInvulnerable } from "@/lib/battleProtection";
import { damagePart, withDamageMetrics } from "./facts";
import type { DamagePart } from "@shared/relicDamageConditions";
import { consumeElementalShields } from "@/lib/elementalShields";
import { redirectLifeDamageToMana } from "./manaBeforeLife";
import { expireTemporaryShields, getTotalUniversalShield } from "@/lib/temporaryShields";
import type { HitContext } from "./types";

export function applyDamageLayer(context: HitContext) {
  if (isInvulnerable(context.target)) return {
    context: withDamageMetrics({...context,stage:"damage",data:{...context.data,invulnerable:true,damageTaken:0,damageDealt:0,hpDamage:0,manaDamage:0,manaSpent:0,shieldDamage:0,universalShieldDamage:0,elementalShieldDamage:0,shieldBeforeHit:getTotalUniversalShield(context.target),shieldAfterHit:getTotalUniversalShield(context.target),damageByElement:{},hpDamageByElement:{},actualResourceDamageByElement:{}}},
      {damageDealt:[],damageTaken:[],hpDamage:[],shieldDamage:[],manaDamage:[],actualResourceDamage:[]}),
    shieldDamage:0,hpDamage:0,manaDamage:0,manaSpent:0,
  };
  const elemental = consumeElementalShields(context.target, context.damages);
  const incoming = elemental.damages.reduce((sum, damage) => sum + Math.max(0, damage.amount), 0);
  expireTemporaryShields(context.target);
  const shieldBefore = getTotalUniversalShield(context.target);
  const shieldDamage = Math.min(shieldBefore, incoming);
  const actualShieldDamage = context.target.loseShield(shieldDamage,true,{sourceId:context.attacker.id,lineage:context.data.hitLineage as import("@/lib/structuredRelicTypes").CastLineage | undefined});
  const shieldAfter = getTotalUniversalShield(context.target);
  const routed = redirectLifeDamageToMana(context.target,Math.max(0,incoming-actualShieldDamage));
  // Self-hit safety applies AFTER real mitigation/shields/mana routing, never by
  // shrinking the raw hit (which would incorrectly spare shield/mana layers).
  const floorPercent=Number(context.data.minimumHealthPercent);
  const floor=Number.isFinite(floorPercent)?context.target.stats.maxHp*Math.max(0,Math.min(100,floorPercent))/100:0;
  const hpIncoming=Math.min(routed.hpIncoming,Math.max(0,context.target.stats.currentHp-floor));
  const hpDamage = context.target.loseHealth(hpIncoming, {reason:"damage",sourceId:context.attacker.id,lineage:context.data.hitLineage as import("@/lib/structuredRelicTypes").CastLineage | undefined});

  const allShieldDamage = elemental.absorbed + actualShieldDamage;
  // Scalar universal shield/HP loss is shared proportionally across post-element
  // components; elemental shield losses retain their actual component identity.
  const damageByElement: Record<string,number> = {}, hpDamageByElement: Record<string,number> = {}, actualResourceDamageByElement: Record<string,number> = {};
  const actualResourceParts:DamagePart[] = [];
  const dealtParts:DamagePart[] = [], hpParts:DamagePart[] = [], shieldParts:DamagePart[] = [], manaParts:DamagePart[] = [], takenParts:DamagePart[] = [];
  context.damages.forEach((component,index)=>{
    const remaining=Math.max(0,elemental.damages[index]?.amount ?? 0);
    const elementalLoss=Math.max(0,component.amount-remaining);
    const ratio=incoming>0 ? remaining/incoming : 0;
    damageByElement[component.element]=(damageByElement[component.element] ?? 0)+elementalLoss+ratio*(actualShieldDamage+hpDamage);
    actualResourceDamageByElement[component.element]=(actualResourceDamageByElement[component.element] ?? 0)+elementalLoss+ratio*(actualShieldDamage+hpDamage+routed.manaSpent);
    hpDamageByElement[component.element]=(hpDamageByElement[component.element] ?? 0)+ratio*hpDamage;
    actualResourceParts.push(damagePart(component,elementalLoss+ratio*(actualShieldDamage+hpDamage+routed.manaSpent)));
    dealtParts.push(damagePart(component, elementalLoss+ratio*(actualShieldDamage+hpDamage)));
    hpParts.push(damagePart(component, ratio*hpDamage));
    shieldParts.push(damagePart(component, elementalLoss+ratio*actualShieldDamage));
    manaParts.push(damagePart(component, ratio*routed.manaDamage));
    takenParts.push(damagePart(component, ratio*(hpDamage+routed.manaSpent)));
  });

  return {
    context: withDamageMetrics({
      ...context,
      stage: "damage",
      data: { ...context.data, damageByElement, hpDamageByElement, actualResourceDamageByElement, elementalShieldDamage: elemental.absorbed, universalShieldDamage: actualShieldDamage, shieldBeforeHit: shieldBefore, shieldAfterHit: shieldAfter, shieldDamage: allShieldDamage, hpDamage, damageTaken:hpDamage+routed.manaSpent, manaDamage:routed.manaDamage, manaSpent:routed.manaSpent, redirectedRequested:routed.redirectedRequested, damageDealt: allShieldDamage + routed.manaDamage + hpDamage },
    }, {actualResourceDamage:actualResourceParts,damageDealt:dealtParts, damageTaken:takenParts, hpDamage:hpParts, shieldDamage:shieldParts, manaDamage:manaParts}),
    shieldDamage: allShieldDamage,
    hpDamage,
    manaDamage:routed.manaDamage,
    manaSpent:routed.manaSpent,
  };
}
