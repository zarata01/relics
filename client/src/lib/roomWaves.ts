import config from "@/config/roomCombat.json";
import {generateEncounterForLayer} from "@/lib/worlds";
import type {MonsterEncounterSpec,WorldId} from "@/lib/worlds/types";
export const ROOM_WAVES=config.waves;
export type RoomWaveBatch={wave:number;group:number;atMs:number;specs:MonsterEncounterSpec[]};
export type RoomWavePlan={version:1;batches:RoomWaveBatch[];total:number};
export type SpawnPortal={id:string;spec:MonsterEncounterSpec;x:number;y:number;readyAt:number;wave?:number};
/** Elite groups retain the normal room's three-wave/three-part shape, but one
 * elite replaces every three normal monsters. Round rather than floor so a
 * normal group of five correctly becomes two elites. */
export function eliteCountForNormalGroup(normalCount:number){return Math.max(1,Math.round(Math.max(0,normalCount)/3));}
/** Freeze the full finite encounter plan at entry; no per-tick encounter rerolls. */
export function createRoomWavePlan(worldId:WorldId,worldNumber:number,layer:number,lastLayer:number,elite:boolean,fallback:MonsterEncounterSpec[]):RoomWavePlan{
 const batches:RoomWaveBatch[]=[];let atMs=0;
 for(let w=0;w<ROOM_WAVES.batches.length;w++)for(let g=0;g<ROOM_WAVES.batches[w].length;g++){
  const specs:MonsterEncounterSpec[]=[];
  const normalGroupCount=ROOM_WAVES.batches[w][g];
  const groupCount=elite?eliteCountForNormalGroup(normalGroupCount):normalGroupCount;
  for(let i=0;i<groupCount;i++){
   const role=elite?"elite":"normal";
   const source=(elite?fallback.find(spec=>spec.role==="elite"):undefined)??generateEncounterForLayer(worldId,layer,lastLayer,role,worldNumber)?.monsters[0]??fallback[0];
   if(source)specs.push({...source,count:1});
  }
  batches.push({wave:w+1,group:g+1,atMs,specs});
  atMs+=g===ROOM_WAVES.batches[w].length-1?ROOM_WAVES.waveGapMs:ROOM_WAVES.batchGapMs;
 }
 return {version:1,batches,total:batches.reduce((n,b)=>n+b.specs.length,0)};
}

/** Shrine guardians use their world-specific roster, spread over nine small groups. */
export function createShrineWavePlan(specs:readonly MonsterEncounterSpec[]):RoomWavePlan {
 const roster=specs.flatMap(spec=>Array.from({length:Math.max(1,spec.count)},()=>spec));
 if(!roster.length)throw new Error("Shrine wave roster is empty.");
 const batches:RoomWaveBatch[]=[];let atMs=0,cursor=0;
 for(let w=0;w<config.shrineWaves.batches.length;w++)for(let g=0;g<config.shrineWaves.batches[w].length;g++){
  const group=Array.from({length:config.shrineWaves.batches[w][g]},()=>({...roster[cursor++%roster.length],count:1}));
  batches.push({wave:w+1,group:g+1,atMs,specs:group});
  atMs+=g===config.shrineWaves.batches[w].length-1?ROOM_WAVES.waveGapMs:ROOM_WAVES.batchGapMs;
 }
 return {version:1,batches,total:batches.reduce((sum,b)=>sum+b.specs.length,0)};
}

/** Reuse normal-room portal timing for fixed JSON-authored unique encounter waves. */
export function createUniqueRoomWavePlan(waves: readonly {id?:string;groups:readonly MonsterEncounterSpec[][]}[]):RoomWavePlan {
 const batches:RoomWaveBatch[]=[];let atMs=0;
 for(let waveIndex=0;waveIndex<waves.length;waveIndex++){
  const groups=waves[waveIndex].groups;
  for(let groupIndex=0;groupIndex<groups.length;groupIndex++){
   const specs=groups[groupIndex].flatMap(spec=>Array.from({length:Math.max(1,Math.floor(spec.count))},()=>({...spec,count:1})));
   batches.push({wave:waveIndex+1,group:groupIndex+1,atMs,specs});
   atMs+=groupIndex===groups.length-1?ROOM_WAVES.waveGapMs:ROOM_WAVES.batchGapMs;
  }
 }
 return {version:1,batches,total:batches.reduce((sum,batch)=>sum+batch.specs.length,0)};
}
