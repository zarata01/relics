import { evaluateCombatRule, type RuleContext } from "@/lib/combatRules";
import { compareFiniteNumbers } from "@shared/relicBattleCapabilities";
import { counterMatchesModulo } from "@/lib/counters";
import type { IncomingHitDetails } from "@/lib/damage/types";
import type { Creature } from "@/lib/creature";
import type { RelicCondition } from "@/lib/relicTypes";
/** Never reads action.parameters or action.values: condition data is independent. */
export function conditionIsMet(creature:Creature,owner:{condition?:RelicCondition},incomingHit?:IncomingHitDetails,level=1,context:Pick<RuleContext,"target"|"event">={}) {
 const condition=owner.condition;
 if(!condition)return true;
 if(typeof condition!=="object")return false; // old data must migrate before runtime
 const p=condition.parameters;
 if(condition.type==="rule")return !!p.rule && evaluateCombatRule(p.rule,{caster:creature,level,...context});
 if(condition.type==="always")return true;
 if(condition.type==="spellProjectileSpeedBelowMoveSpeedFormula"){
  if(!incomingHit || incomingHit.projectile.kind!=="spell" || incomingHit.projectile.source!=="spell" || incomingHit.projectile.delivery?.direct)return false;
  const percentages=p.percentages || [80];
  const percentage=Number(percentages[Math.max(0,Math.min(percentages.length-1,Math.floor(level)-1))] ?? 80);
  const scale=Number(p.speedScale ?? 100),power=Number(p.moveSpeedPower ?? 2);
  const moveSpeed=Number(creature.stats.moveSpeed),speed=Number(incomingHit.projectile.speed);
  const threshold=scale*Math.pow(Math.max(0,moveSpeed),power)*percentage/100;
  return [speed,moveSpeed,percentage,scale,power,threshold].every(Number.isFinite) && speed>=0 && percentage>=0 && scale>=0 && power>=0 && speed<threshold;
 }
 if(condition.type==="spellProjectileSpeedBelowMoveSpeedRatio"){
  if(!incomingHit || incomingHit.projectile.kind!=="spell" || incomingHit.projectile.source!=="spell" || incomingHit.projectile.delivery?.direct)return false;
  const ratio=Number(p.speedRatio ?? .5);
  return Number.isFinite(ratio)&&ratio>=0&&Number.isFinite(incomingHit.projectileSpeed)&&incomingHit.projectileSpeed>=0&&Number.isFinite(incomingHit.ownerMoveSpeed)&&incomingHit.projectileSpeed<Math.max(0,incomingHit.ownerMoveSpeed)*ratio;
 }
 if(condition.type==="counterModulo"){
  const divisor=Math.floor(Number(p.divisor));
  return divisor>0 && counterMatchesModulo(creature.getCounter(p.counter || ""),divisor,Number(p.remainder ?? 0));
 }
 if(condition.type==="statIsLessThanNumber" || condition.type==="statComparison"){
  const stat=p.stat || "",threshold=Number(p.number);
  const value=stat==="currentHpPercentage"? (creature.stats.maxHp>0?creature.stats.currentHp/creature.stats.maxHp*100:0)
   :stat==="currentManaPercentage"?(creature.stats.maxMana>0?creature.stats.currentMana/creature.stats.maxMana*100:0)
   :Number(stat.split(".").reduce<unknown>((node,key)=>node && typeof node==="object"?(node as Record<string,unknown>)[key]:undefined,creature.stats));
  return compareFiniteNumbers(value,condition.type === "statIsLessThanNumber" ? "lt" : p.operator,threshold);
 }
 return false;
}
