import { beginStackingRoom, finalizeStackingRestore, snapshotStacking, stripStackingGrants } from "@/lib/relicStacking";
import {normalizeRunStatistics,addMetric} from "@/lib/runStatistics";
import definitions from "@/config/caches.json";
import { Creature } from "@/lib/creature";
import { ALL_RELICS } from "@/lib/relics";
import { restoreRelic, equipRelic } from "@/lib/relicEffects/runtime";
import { createLootRng, resolveLootTable, type ResolvedLootReward } from "@/lib/sacrificeRewards";
import { emptyRoomRewardLedger } from "@/lib/roomRewards";
import { getCharacters } from "@/lib/gameStorage";
import { settleRoomDeparture } from "@/lib/roomDeparture";
import { getRoom, getRuns, saveRun, saveRunPlayerSnapshot, type Run } from "@/lib/runStorage";

export type CacheRoomState = { version:1; seed:string; rewards:ResolvedLootReward[]; runApplied:boolean; claimed:boolean };
function currentRun(run:Run) { return getRuns().find(item=>item.id === run.id) ?? run; }
function writeCache(run:Run, roomId:string, state:CacheRoomState, snapshot = run.playerSnapshot):Run {
  const next = {...run,playerSnapshot:snapshot,lastSavedAt:new Date().toISOString(),layers:run.layers.map(layer=>({...layer,rooms:layer.rooms.map(room=>room.id === roomId ? {...room,cacheState:state} : room)}))};
  if(next.roomEntry && !next.roomEntry.initialized && !state.runApplied) {
    next.roomEntry={...next.roomEntry,room:{...next.roomEntry.room,cacheState:structuredClone(state)},initialized:true};
  }
  saveRun(next);
  return next;
}
function requireCache(run:Run, roomId:string) {
  const room=getRoom(run,roomId);
  if (!room || room.type !== "cache" || run.currentRoomId !== roomId || run.completedRoomIds.includes(roomId) || run.status !== "active") throw new Error("This cache is not the current open room.");
  return room;
}
/** Resolve and persist contents before any claim; no rerolls on back/reload. */
export function prepareCache(run:Run,roomId:string):Run {
  const latest=currentRun(run),room=requireCache(latest,roomId);
  if (room.cacheState) return latest;
  const seed=`${latest.mapSeed}:${roomId}:cache:v${definitions.version}`;
  const rng=createLootRng(seed);
  const character=getCharacters().find(item=>item.id === latest.characterId);
  if (!character) throw new Error("The run character is unavailable.");
  const pool=ALL_RELICS.filter(relic=>relic.type === "normal" && relic.tier === "common" && definitions.commonRelicIds.includes(relic.id) && !(Number(latest.playerSnapshot?.relicLevels[relic.id])>0));
  const blood=definitions.bloodShards.min+Math.floor(rng()*(definitions.bloodShards.max-definitions.bloodShards.min+1));
  const takeRelic=rng()*100<definitions.relicChancePercent && pool.length>0;
  const stat=definitions.basicStatRewards[Math.floor(rng()*definitions.basicStatRewards.length)];
  const bonus=resolveLootTable({guaranteed:takeRelic ? [{kind:"relic",tiers:["common"],relicIds:pool.map(relic=>relic.id),count:1}] : [{kind:"stat",stat:stat.stat,amount:stat.amount}]},{phase:1,layer:0,worldNumber:1,paid:0,maxHp:0,maxMana:0},ALL_RELICS,rng);
  return writeCache(latest,roomId,{version:1,seed,rewards:[{kind:"currency",currency:"bloodShards",amount:blood},...bonus],runApplied:false,claimed:false});
}
/** Continue is the departure boundary; opening the UI alone grants nothing. */
export function claimCache(run:Run,roomId:string):Run {
  let latest=currentRun(run);
  if(latest.departure)return settleRoomDeparture(latest);
  if(latest.completedRoomIds.includes(roomId))return latest;
  let state=requireCache(latest,roomId).cacheState;
  if(!state){latest=prepareCache(latest,roomId);state=getRoom(latest,roomId)!.cacheState!;}
  const snapshot=latest.playerSnapshot;
  if(!snapshot)throw new Error("The player checkpoint is unavailable. Start a new run.");
  const player=new Creature("player",{},undefined,"allies");
  player.restoreSerializedState(snapshot);
  for(const [id,level] of Object.entries(snapshot.relicLevels??{})){
    const relic=ALL_RELICS.find(item=>item.id===id);if(relic && level>0)restoreRelic(player,relic,level);
  }
  finalizeStackingRestore(player);beginStackingRoom(player,roomId);
  if(!player.isAlive())throw new Error("A defeated player cannot collect cache rewards.");
  const relicLevels={...snapshot.relicLevels};
  const rewards=state.rewards.map(reward=>reward.kind==="relic" && Number(relicLevels[reward.relicId])>0 ? {kind:"stat" as const,stat:"maxHp",amount:3} : reward);
  const ledger=emptyRoomRewardLedger();
  for(const reward of rewards){
    if(reward.kind==="stat")player.changeStat(reward.stat,reward.amount);
    else if(reward.kind==="currency" && reward.currency==="bloodShards")ledger.bloodShards+=reward.amount;
    else if(reward.kind==="relic"){
      const relic=ALL_RELICS.find(item=>item.id===reward.relicId);
      if(!relic || relic.type!=="normal" || relic.tier!=="common")throw new Error("Cache relic is unavailable.");
      equipRelic(player,relic,1);relicLevels[relic.id]=1;
    }
  }
  const stackingState=snapshotStacking(player);
  const copy=new Creature("player",{},undefined,"allies");
  copy.restoreSerializedState({stats:player.stats,baseStats:player.baseStats,statBonuses:player.statBonuses});
  stripStackingGrants(player,copy);
  const nextSnapshot={stats:structuredClone(copy.stats),baseStats:structuredClone(copy.baseStats),statBonuses:structuredClone(copy.statBonuses),relicLevels,stackingState};
  const statistics=normalizeRunStatistics(latest.statistics);addMetric(statistics,roomId,"cachesOpened");
  const staged=saveRunPlayerSnapshot(latest,nextSnapshot,undefined,undefined,undefined,{
    roomId,statistics,cacheState:{...state,rewards,runApplied:true,claimed:true},pendingRewards:ledger,commitDeparture:true,
  });
  return settleRoomDeparture(staged);
}
