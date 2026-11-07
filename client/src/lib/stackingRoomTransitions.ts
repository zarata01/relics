import { Creature } from "@/lib/creature";
import { ALL_RELICS } from "@/lib/relics";
import { restoreRelic } from "@/lib/relicEffects/runtime";
import { beginStackingRoom, completeStackingRoom, finalizeStackingRestore, snapshotStacking, stripStackingGrants } from "@/lib/relicStacking";
import { normalizeRunStatistics, observeRunCombat } from "@/lib/runStatistics";
import type { Run } from "@/lib/runStorage";
/** Cached/noncombat rooms have no live combat creature. Apply the same lifecycle
 * to their clean snapshot, with a completion receipt inside the same run write. */
export function transitionRoomStacking(run: Run, roomId: string, complete = false): Run {
 const snapshot=run.playerSnapshot;
 if (!snapshot || (snapshot.stackingState?.roomId===roomId && (!complete || snapshot.stackingState.completedRoomId===roomId))) return run;
 if(!Object.keys(snapshot.relicLevels).some(id=>ALL_RELICS.find(r=>r.id===id)?.stacking?.length || ALL_RELICS.find(r=>r.id===id)?.effects.some(e=>e.act==="giveStatsBasedOnStack")))return run;
 const c=new Creature("player",{},undefined,"allies");c.restoreSerializedState(snapshot);
 for(const [id,level] of Object.entries(snapshot.relicLevels)){const relic=ALL_RELICS.find(r=>r.id===id);if(relic && level>0)restoreRelic(c,relic,level);}
 finalizeStackingRestore(c);beginStackingRoom(c,roomId);
 const statistics=normalizeRunStatistics(run.statistics);
 const stop=complete?observeRunCombat(statistics,roomId,c,creature=>creature.kind,()=>true):undefined;
 try {if(complete)completeStackingRoom(c,roomId);}finally{stop?.();}
 const stackingState=snapshotStacking(c),lastLiveStats=complete?structuredClone(c.stats):run.lastLiveStats;
 const copy=new Creature("player",{},undefined,"allies");copy.restoreSerializedState({stats:c.stats,baseStats:c.baseStats,statBonuses:c.statBonuses});stripStackingGrants(c,copy);
 return {...run,statistics,lastLiveStats,playerSnapshot:{...snapshot,stats:structuredClone(copy.stats),baseStats:structuredClone(copy.baseStats),statBonuses:structuredClone(copy.statBonuses),stackingState}};
}
