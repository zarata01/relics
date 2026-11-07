import {settleRoomDeparture} from "@/lib/roomDeparture";
import {getRuns,saveRun,setActiveRunId,getActiveRunId,type Run} from "@/lib/runStorage";
import {applyRewardLedger,emptyRoomRewardLedger,type RoomRewardLedger} from "@/lib/roomRewards";
import {canCollectSouls,getCharacters,updateCharacterById} from "@/lib/gameStorage";
import {normalizeRunStatistics,recordRunRewards,rewardAmounts,type RunStatistics,type DeathCause} from "@/lib/runStatistics";
export type CharacterRunTotals={version:1;finishedRunIds:string[];victories:number;defeats:number;cancelled?:number;bestLayer:number;counters:Record<string,number>;rewards:{bodyExp:number;soulExp:number;bloodShards:number;soulShards:number}};
export type RunOutcome={version:1;kind:"victory"|"defeat"|"cancelled";endedAt:string;settlement:"pending"|"settled";layerReached:number;roomsCompleted:number;lastRoomId?:string;lastRoomTitle:string;cause?:DeathCause;finalStats:Record<string,unknown>;pendingRewards:RoomRewardLedger;pendingGrant?:ReturnType<typeof rewardAmounts>;rewardReceiptId?:string};
/** Terminal routes always expose saved run statistics; returning to the chamber is explicit. */
export function getTerminalRunDestination(run: Run): string {return `/run-results/${run.id}`;}
export function emptyCharacterRunTotals():CharacterRunTotals{return {version:1,finishedRunIds:[],victories:0,defeats:0,cancelled:0,bestLayer:0,counters:{},rewards:{bodyExp:0,soulExp:0,bloodShards:0,soulShards:0}};}
/** Durable terminal state first, one atomic character reward+totals write second.
 * Both steps have stable receipts; retry/reload cannot pay a room/run twice. */
export function finishRun(run:Run,kind:"victory"|"defeat"|"cancelled",statistics?:RunStatistics,finalStats?:Record<string,unknown>,pendingRewards:RoomRewardLedger=emptyRoomRewardLedger()):Run{
 const latest=getRuns().find(x=>x.id===run.id)??run;
 if(latest.outcome)return settleRunOutcome(latest.id);
 const stats=normalizeRunStatistics(statistics??latest.statistics);
 const room=latest.layers.flatMap(l=>l.rooms).find(x=>x.id===latest.currentRoomId)??latest.layers.flatMap(l=>l.rooms).find(x=>x.id===latest.selectedPath.at(-1));
 const owner=getCharacters().find(c=>c.id===latest.characterId),receipt=room?`${latest.id}:${room.id}`:undefined;
 const alreadyPaid=!!(receipt&&owner?.claimedRoomRewardIds?.includes(receipt)),pendingGrant=rewardAmounts(pendingRewards,canCollectSouls(owner));
 if(kind!=="victory" && room){
  const actual=receipt?owner?.roomRewardReceipts?.[receipt]:undefined;
  if(!alreadyPaid || actual)recordRunRewards(stats,room.id,pendingRewards,actual??pendingGrant);
  else if(!stats.rewardRoomIds.includes(room.id))stats.rewardRoomIds.push(room.id);
 }
 const outcome:RunOutcome={version:1,kind,endedAt:new Date().toISOString(),settlement:"pending",layerReached:(latest.worldNumber-1)*latest.layers.length+(kind==="victory"?latest.layers.length:(room?.layer??latest.currentLayer)+1),roomsCompleted:latest.completedRoomIds.length,lastRoomId:room?.id,lastRoomTitle:room?.title??"Unknown room",cause:kind==="defeat"?(stats.lastHpLoss?.hpAfter===0?stats.lastHpLoss:undefined)??{kind:"resource",name:"Unknown source",ability:"No committed damage source was recorded",hpDamage:0,roomId:room?.id??"",at:new Date().toISOString()}:undefined,finalStats:structuredClone(finalStats??latest.lastLiveStats??latest.playerSnapshot?.stats??{}),pendingRewards,pendingGrant, rewardReceiptId:kind!=="victory" && room?`${latest.id}:${room.id}`:undefined};
 const staged:Run={...latest,status:kind==="victory"?"complete":kind==="cancelled"?"cancelled":"defeated",currentRoomId:null,roomEntry:undefined,roomAttempt:undefined,departure:undefined,bossTransition:undefined,statistics:stats,outcome,lastSavedAt:outcome.endedAt};
 saveRun(staged);if(getActiveRunId()===latest.id)setActiveRunId(null);
 return settleRunOutcome(staged.id);
}
export function settleRunOutcome(runId:string):Run{
 const run=getRuns().find(x=>x.id===runId);if(!run?.outcome)throw new Error("Run results are unavailable.");
 if(run.outcome.settlement==="settled"){if(getActiveRunId()===runId)setActiveRunId(null);return run;}
 const outcome=run.outcome,stats=normalizeRunStatistics(run.statistics);
 const character=updateCharacterById(run.characterId,c=>{
  const totals=c.runTotals??emptyCharacterRunTotals();
  if(totals.finishedRunIds.includes(runId))return c;
  const rewarded=applyRewardLedger(c,outcome.pendingRewards,outcome.rewardReceiptId,outcome.pendingGrant);
  const counters={...totals.counters};for(const [key,n] of Object.entries(stats.counters))counters[key]=(counters[key]??0)+n;
  const rewards={...totals.rewards};for(const key of Object.keys(rewards) as Array<keyof typeof rewards>)rewards[key]+=stats.rewards[key];
  return {...rewarded,runTotals:{version:1,finishedRunIds:[...totals.finishedRunIds,runId],victories:totals.victories+(outcome.kind==="victory"?1:0),defeats:totals.defeats+(outcome.kind==="defeat"?1:0),cancelled:(totals.cancelled??0)+(outcome.kind==="cancelled"?1:0),bestLayer:Math.max(totals.bestLayer,outcome.layerReached),counters,rewards}};
 });
 if(!character)throw new Error("The original run character is unavailable. Restore that character and retry; rewards were not reassigned.");
 const saved={...run,outcome:{...outcome,settlement:"settled" as const},lastSavedAt:new Date().toISOString()};saveRun(saved);if(getActiveRunId()===runId)setActiveRunId(null);return saved;
}

/** Explicit cash-out, unlike abandoning and replaying an unfinished room.
 * Previously committed rooms are receipt-guarded and never paid a second time. */
export function cancelRun(run: Run): Run {
  let latest=getRuns().find(item=>item.id===run.id)??run;
  if(latest.outcome)return settleRunOutcome(latest.id);
  if(latest.departure)latest=settleRoomDeparture(latest);
  if(latest.status!=="active")return finishRun(latest,latest.status==="complete"?"victory":"cancelled");
  const room=latest.layers.flatMap(layer=>layer.rooms).find(item=>item.id===latest.currentRoomId);
  const legacyRewards=room?.altarState?.ledger??room?.shrineState?.ledger??room?.bossState?.ledger??room?.combatState?.ledger;
  const rewards=latest.roomAttempt?.rewards??legacyRewards??emptyRoomRewardLedger();
  return finishRun(latest,"cancelled",latest.roomAttempt?.statistics??latest.statistics,latest.playerSnapshot?.stats,{...rewards,relicDrops:[]});
}
