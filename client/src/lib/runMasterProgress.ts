import config from "@/config/roomCombat.json";
import type {MonsterEncounterSpec} from "@/lib/worlds/types";
export type MasterReward={id:string;level:number;options:string[]};
export type RunMasterProgress={version:1;level:number;xp:number;pending:MasterReward[]};
export const MASTER_RULES=config.masterProgress;
export function normalizeMasterProgress(raw?:RunMasterProgress):RunMasterProgress {
 return {version:1,level:Number.isSafeInteger(raw?.level)&&raw!.level>=0?raw!.level:0,
 xp:Number.isFinite(raw?.xp)&&raw!.xp>=0?raw!.xp:0,
 pending:Array.isArray(raw?.pending)?raw.pending.filter(x=>x&&typeof x.id==="string"&&Number.isSafeInteger(x.level)&&x.level>0&&Array.isArray(x.options)).map(x=>({...x,options:[...new Set(x.options.filter(id=>typeof id==="string"))].slice(0,3)})):[]};
}
export function masterRequirement(level:number){return MASTER_RULES.firstRequirement*Math.pow(MASTER_RULES.requirementMultiplier,level);}
export function masterKillXp(spec:MonsterEncounterSpec){
 const role=spec.role==="boss"?MASTER_RULES.bossMultiplier:spec.role==="elite"?MASTER_RULES.eliteMultiplier:1;
 return MASTER_RULES.normalKillXp*role*(1+Math.max(0,spec.level-1)*MASTER_RULES.levelBonusPerLevel)*(1+spec.relics.length*MASTER_RULES.relicBonusPerRelic);
}
/** Stable choices per run/earned level; replaying a room does not reroll offers. */
function choices(ids:string[],seed:string):string[]{
 let state=2166136261;for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)>>>0;
 const pool=[...ids].sort(),out:string[]=[];
 while(pool.length&&out.length<3){state=(Math.imul(state,1664525)+1013904223)>>>0;out.push(pool.splice(Math.floor(state/4294967296*pool.length),1)[0]);}return out;
}
export function earnMasterXp(previous:RunMasterProgress,amount:number,runId:string,eligible:string[]):RunMasterProgress {
 const next=normalizeMasterProgress(previous);if(!Number.isFinite(amount)||amount<=0)return next;
 next.xp+=amount;
 while(Number.isFinite(masterRequirement(next.level))&&next.xp>=masterRequirement(next.level)){
  next.xp-=masterRequirement(next.level);next.level++;
  const id=`${runId}:master:${next.level}`;next.pending.push({id,level:next.level,options:choices(eligible,id)});
 }
 return next;
}
