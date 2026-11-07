import type { Creature } from "@/lib/creature";
import { spendManaDetailed } from "@/lib/manaSpending";
/** Runs only on damage remaining AFTER shields and every defensive layer. */
export function redirectLifeDamageToMana(target:Creature,damage:number){
  const incoming=Number.isFinite(damage)?Math.max(0,damage):0;
  const raw=Number(target.stats.damage_taken_from_mana_before_life)||0;
  const fraction=Math.max(0,Math.min(100,raw))/100;
  const requested=incoming*fraction;
  const payment=requested>0?spendManaDetailed(target,requested,{partial:true,reason:"damage"}):undefined;
  const manaDamage=Math.min(incoming,payment?.covered??0);
  return{manaDamage,manaSpent:payment?.consumed??0,hpIncoming:Math.max(0,incoming-manaDamage),redirectedRequested:requested};
}
