import { getTotalUniversalShield } from "@/lib/temporaryShields";
import config from "@/config/bosses/index";
import spellDefinitions from "@/config/spells/index";
import type { SpellId } from "@/lib/casting";
import type { Creature } from "@/lib/creature";
import type { AltarDrop, AltarEnemySave } from "@/lib/altarSystem";
import type { RoomRewardLedger } from "@/lib/roomRewards";
export type BossSkillRole = "frequent" | "ultimate" | "activeDefense";
export type BossPassiveDefense = {id:string;name:string;statPaths:string[]};
export type BossSkill = { spellId:SpellId; role?:BossSkillRole; healthBelowPercent?:number; requiresEmptyShield?:boolean };
export type BossProfile = {element:string;skills:BossSkill[];passiveDefense?:BossPassiveDefense};
/** Innate boss skills are not automatic player unlocks. Test Area keeps the full catalog. */
export function isBossExclusiveSpell(spellId:string) { return config.exclusiveSpellIds.includes(spellId); }
export type BossRoomState = {wavePlan?:import("@/lib/roomWaves").RoomWavePlan;version:1;initialized:boolean;rewardsClaimed:boolean;
  enemies:AltarEnemySave[];ledger:RoomRewardLedger;drops:AltarDrop[];playerPosition?:{x:number;y:number}};
export function getBossProfile(monsterId:string):BossProfile|undefined {
  const profile=(config.profiles as Record<string,BossProfile>)[monsterId];
  if(profile?.skills.some(skill=>!Object.prototype.hasOwnProperty.call(spellDefinitions,skill.spellId)))throw new Error(`Unknown boss spell for ${monsterId}`);
  return profile;
}
export const BOSS_SPELL_GLOBAL_COOLDOWN_MS=config.spellGlobalCooldownMs;
export function readyBossSkills(monsterId:string, creature:Creature, deadlines:Record<string,number>, now:number):BossSkill[] {
  return (getBossProfile(monsterId)?.skills??[]).filter(skill=>now>=(deadlines[skill.spellId]??0)
    && (skill.healthBelowPercent===undefined || creature.stats.currentHp/Math.max(1,creature.stats.maxHp)*100<skill.healthBelowPercent)
    && (!skill.requiresEmptyShield || getTotalUniversalShield(creature)<=0));
}
export function createBossRoomState():BossRoomState {
  return {version:1,initialized:false,rewardsClaimed:false,enemies:[],ledger:{exp:0,bloodShards:0,soulShards:0,relicDrops:[]},drops:[]};
}
