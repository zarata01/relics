import {actionImmuneTo} from "@/lib/actionControl";
import type { Creature } from "@/lib/creature";
export function readAilmentStat(c:Creature,path:string,fallback=0):number {
  const raw=path.split(".").reduce((value:any,key)=>value?.[key],c.stats);
  const value=Number(raw);return raw!=null&&Number.isFinite(value)?value:fallback;
}
const clampPercent=(value:number)=>Math.min(100,Math.max(0,value));
/** Source application roll and target avoidance are distinct, once per application. */
export function avoidsAilment(target:Creature,id:string) {
  const name=id==="ignite"?"Burn":id[0].toUpperCase()+id.slice(1);
  if(actionImmuneTo(target,id)||readAilmentStat(target,`${id}Immune`)>0)return true;
  const chance=clampPercent(readAilmentStat(target,"avoidAilmentChance")+readAilmentStat(target,`avoid${name}Chance`));
  return chance>=100||(chance>0&&Math.random()*100<chance);
}
export function ailmentEffectMultiplier(target:Creature,specific?:string) {
  return 1-clampPercent(readAilmentStat(target,"reducedAilmentEffect")+readAilmentStat(target,specific??"__none"))/100;
}
