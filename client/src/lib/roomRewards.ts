import roomCombat from "@/config/roomCombat.json";
import presentation from "@/config/combatPresentation.json";
import {getEnemyRewardBonus} from "@/lib/structuredRelics";
import {getDeathDamageStatusFacts} from "@/lib/damageStatusSystem";
import {rewardAmounts} from "@/lib/runStatistics";
import type { Creature } from "@/lib/creature";
import { canCollectSouls, addCurrency, addExperience, updateActiveCharacter, updateCharacterById, type Character } from "@/lib/gameStorage";
import { PLACEHOLDER_RELICS } from "@/lib/relics";
import type { MonsterEncounterSpec } from "@/lib/worlds/types";

export type MonsterKillReward = { exp: number; bloodShards: number; soulShards: number; relicDrops: string[] };
export type RoomRewardLedger = { exp: number; bloodShards: number; soulShards: number; relicDrops: string[] };

export function emptyRoomRewardLedger(): RoomRewardLedger {
  return { exp: 0, bloodShards: 0, soulShards: 0, relicDrops: [] };
}

const eligibleMonsterRelicIds = new Set(PLACEHOLDER_RELICS.map(relic => relic.id));

export function rewardForMonster(spec: MonsterEncounterSpec, killer?: Creature, victim?:Creature, benefactors:Creature[]=killer?[killer]:[], soulsAllowed=false): MonsterKillReward {
  const level = Math.max(1, spec.level || 1);
  const roleMult = spec.role === "boss" ? 5 : spec.role === "elite" ? 2.25 : 1;
  const relicCount = spec.relics?.length ?? 0;
  const exp = Math.round((12 + level * 4) * roleMult * 0.7);
  let bloodShards = roomCombat.shardDrops.monsterBloodEnabled ? Math.max(1, Math.round((1 + level / 8) * roleMult)) : 0;
  const soulChance = Math.min(1, roomCombat.shardDrops.soulChanceMultiplier * Math.min(0.75, 0.05 + level * 0.0025 + relicCount * 0.01 + (spec.role === "boss" ? 0.1 : spec.role === "elite" ? 0.04 : 0)));
  let soulShards = soulsAllowed && Math.random() < soulChance ? Math.max(1, Math.floor(level / 20) + (spec.role === "boss" ? 1 : 0)) : 0;
  // Independent bonus roll grants exactly one extra shard, even if baseline drops zero.
  const bonusChance = Math.min(100, roomCombat.shardDrops.soulChanceMultiplier * Math.max(0, Number(killer?.stats.soulShardDropChance) || 0));
  if (soulsAllowed && bonusChance > 0 && Math.random() * 100 < bonusChance) soulShards += 1;
  const relicDrops: string[] = [];
  const rewardPool = (spec.relics ?? []).filter(entry => eligibleMonsterRelicIds.has(entry.relicId));
  // v205: 40% of the existing 20% roll = 8%, not a new absolute 40% roll.
  if (rewardPool.length && Math.random() < 0.2 * presentation.monsterRelicDropMultiplier) {
    const picked = rewardPool[Math.floor(Math.random() * rewardPool.length)];
    if (picked?.relicId) relicDrops.push(picked.relicId);
  }
  if(victim){const facts=getDeathDamageStatusFacts(victim);soulShards*=1+getEnemyRewardBonus(benefactors,victim,"soulShards",facts)/100;bloodShards*=1+getEnemyRewardBonus(benefactors,victim,"bloodShards",facts)/100;}
  return { exp, bloodShards, soulShards, relicDrops };
}

export function addReward(a: RoomRewardLedger, b: MonsterKillReward): RoomRewardLedger {
  return {
    exp: a.exp + b.exp,
    bloodShards: a.bloodShards + b.bloodShards,
    soulShards: a.soulShards + b.soulShards,
    relicDrops: [...a.relicDrops, ...b.relicDrops],
  };
}

export function applyRewardLedger(character:Character,ledger:RoomRewardLedger,receiptId?:string,frozenGrant?:ReturnType<typeof rewardAmounts>):Character {
 if(receiptId && character.claimedRoomRewardIds?.includes(receiptId))return character;
 const quoted=frozenGrant??rewardAmounts(ledger);
 const grant=canCollectSouls(character)?quoted:{...quoted,soulExp:0,soulShards:0};
 let next=addExperience(character,"body",grant.bodyExp).character;
 next=addExperience(next,"soul",grant.soulExp).character;
 next=addCurrency(next,"bloodShards",grant.bloodShards);next=addCurrency(next,"soulShards",grant.soulShards);
 // Normal relics are run-only equipment; this transformation pays numeric progression only.
 if(receiptId)next={...next,claimedRoomRewardIds:[...(next.claimedRoomRewardIds??[]),receiptId],roomRewardReceipts:{...(next.roomRewardReceipts??{}),[receiptId]:grant}};
 return next;
}
export function applyRoomRewards(ledger:RoomRewardLedger,receiptId?:string,characterId?:string){
 const apply=(character:Character)=>applyRewardLedger(character,ledger,receiptId);
 return characterId?updateCharacterById(characterId,apply):updateActiveCharacter(apply);
}
