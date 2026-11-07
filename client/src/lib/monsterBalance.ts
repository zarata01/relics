import config from "@/config/roomCombat.json";
import type {Creature,CreatureInit} from "@/lib/creature";
export const MONSTER_BALANCE=config.monsterBalance;
// Factory-owned identity: using a monster spell as a player never grants this profile.
const monsters=new WeakSet<Creature>();
export function balanceNativeMonsterStats(init:CreatureInit){
 const damage=MONSTER_BALANCE.nativeDamageMultiplier;
 if(typeof init.attackDamage==="number")init.attackDamage*=damage;
 if(typeof init.moveSpeed==="number")init.moveSpeed*=MONSTER_BALANCE.nativeMovementMultiplier;
 // Clone nested values: template/default records must not be changed on each spawn.
 if(init.elements)init.elements=Object.fromEntries(Object.entries(init.elements).map(([element,stats])=>[element,{...stats,flatDamage:(stats.flatDamage??0)*damage}]));
}
export function bindMonsterBalance(creature:Creature){monsters.add(creature);}
export function monsterSpellBaseMultiplier(creature:Creature){return monsters.has(creature)?MONSTER_BALANCE.spellBaseDamageMultiplier:1;}
export function monsterProjectileSpeedMultiplier(creature:Creature){return monsters.has(creature)?MONSTER_BALANCE.projectileSpeedMultiplier:1;}
