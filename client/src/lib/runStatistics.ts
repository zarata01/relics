import definition from "@/config/runOutcomes.json";
import {subscribeCombatTelemetry,type CombatTelemetryEvent} from "@/lib/combatTelemetry";
import {subscribeHealing} from "@/lib/healingEvents";
import {subscribeManaSpent} from "@/lib/manaSpending";
import type {Creature} from "@/lib/creature";
import type {RoomRewardLedger} from "@/lib/roomRewards";
export const RUN_METRICS=definition.metrics;
export type DeathCause={kind:"enemy"|"hazard"|"resource";name:string;ability:string;hpDamage:number;hpAfter?:number;roomId:string;at:string};
export type RunStatistics={version:1;coverage:"full"|"since-upgrade";trackedFrom:string;counters:Record<string,number>;roomCounters:Record<string,Record<string,number>>;damageBySource:Record<string,number>;packetDamageByElement:Record<string,number>;healingByReason:Record<string,number>;namedCounters:Record<string,number>;rewardRoomIds:string[];rewards:{bloodShards:number;soulShards:number;bodyExp:number;soulExp:number};lastHpLoss?:DeathCause};
export function createRunStatistics(full=false):RunStatistics{return {version:1,coverage:full?"full":"since-upgrade",trackedFrom:new Date().toISOString(),counters:{},roomCounters:{},damageBySource:{},packetDamageByElement:{},healingByReason:{},namedCounters:{},rewardRoomIds:[],rewards:{bloodShards:0,soulShards:0,bodyExp:0,soulExp:0}};}
const safe=(v:unknown)=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
export function normalizeRunStatistics(raw?:RunStatistics):RunStatistics{
 const base=createRunStatistics();if(!raw || raw.version!==1)return base;
 const map=(v:Record<string,number>|undefined)=>Object.fromEntries(Object.entries(v??{}).map(([k,n])=>[k,safe(n)]));
 return {...base,...raw,counters:map(raw.counters),roomCounters:Object.fromEntries(Object.entries(raw.roomCounters??{}).map(([k,v])=>[k,map(v)])),damageBySource:map(raw.damageBySource),packetDamageByElement:map(raw.packetDamageByElement),healingByReason:map(raw.healingByReason),namedCounters:map(raw.namedCounters),rewardRoomIds:Array.isArray(raw.rewardRoomIds)?raw.rewardRoomIds:[],rewards:{bloodShards:safe(raw.rewards?.bloodShards),soulShards:safe(raw.rewards?.soulShards),bodyExp:safe(raw.rewards?.bodyExp),soulExp:safe(raw.rewards?.soulExp)}};
}
export function addMetric(stats:RunStatistics,roomId:string,key:string,amount=1){const n=safe(amount);stats.counters[key]=(stats.counters[key]??0)+n;stats.roomCounters[roomId]??={};stats.roomCounters[roomId][key]=(stats.roomCounters[roomId][key]??0)+n;}
export function rewardAmounts(ledger:RoomRewardLedger,soulsAllowed=true){return {bodyExp:Math.max(0,Math.floor(ledger.exp)),soulExp:soulsAllowed?Math.max(0,Math.floor(ledger.exp*definition.soulExperiencePerBodyExperience)):0,bloodShards:Number.isFinite(ledger.bloodShards)?Math.max(0,ledger.bloodShards):0,soulShards:soulsAllowed?Math.max(0,ledger.soulShards):0};}
export function recordRunRewards(stats:RunStatistics,roomId:string,ledger:RoomRewardLedger,actual?:ReturnType<typeof rewardAmounts>){if(stats.rewardRoomIds.includes(roomId))return;const grant=actual??rewardAmounts(ledger);for(const key of Object.keys(grant) as Array<keyof typeof grant>)stats.rewards[key]+=grant[key];stats.rewardRoomIds.push(roomId);}
/** Scoped to the mounted campaign player. Test Area and enemies never enter its totals. */
export function observeRunCombat(stats:RunStatistics,roomId:string,player:Creature,name:(creature:Creature)=>string,enabled:()=>boolean){
 const add=(key:string,n=1)=>addMetric(stats,roomId,key,n);
 const telemetry=subscribeCombatTelemetry((event:CombatTelemetryEvent)=>{
  if(!enabled())return;
  if(event.type==="resource" && event.creature===player){add(event.key,event.amount);if(event.key==="hpLost")stats.lastHpLoss={kind:"resource",name:"HP loss",ability:"Resource payment or direct health loss",hpDamage:event.amount,hpAfter:event.creature.stats.currentHp,roomId,at:new Date().toISOString()};}
  if(event.type==="counter" && event.creature===player){if(event.key==="deathsPrevented")stats.lastHpLoss=undefined;if(RUN_METRICS.some(m=>m.key===event.key))add(event.key,event.amount);else stats.namedCounters[event.key]=(stats.namedCounters[event.key]??0)+event.amount;}
  if(event.type==="cast" && event.creature===player)add(event.relic?"relicSpellsCast":"spellsCast");
  if(event.type==="death" && event.creature!==player && event.killer===player)add("kills");
  if(event.type!=="hit")return;
  const {projectile:p,result:q}=event;const dealt=q.totalDamage;
  if(p.attacker===player){add("hitAttempts");add("hpDamageDealt",q.hpDamage);add("shieldDamageDealt",q.shieldDamage);add("manaDamageDealt",q.manaDamage);if(q.status==="dodged"||q.status==="blocked")add("enemyAvoidances");add("damageDealt",dealt);if(dealt>0)add("hitsLanded");const source=p.spellName??p.spellId??"Auto attack";stats.damageBySource[source]=(stats.damageBySource[source]??0)+dealt;for(const damage of q.damages){const key=damage.damageType==="true"?"true":damage.element;stats.packetDamageByElement[key]=(stats.packetDamageByElement[key]??0)+safe(damage.amount);}}
  if(q.context.target===player){
   add("damageTaken",dealt);add("hpDamageTaken",q.hpDamage);add("shieldDamageTaken",q.shieldDamage);add("manaDamagePrevented",q.manaDamage);add("absorbedDamage",q.absorbedDamage);add("mitigatedDamage",q.reducedDamage+q.durabilityMitigated+q.resistanceMitigated);
   if(q.status==="dodged")add("dodges");if(q.context.data.spellCountered)add("spellCounters");else if(q.status==="blocked")add("blocks");if(dealt>0)add("hitsReceived");
   const hazard=p.attacker.kind.startsWith("hazard:");if(hazard){add("hazardDamageTaken",dealt);add("hazardPulses");}
   if(q.hpDamage>0)stats.lastHpLoss={kind:hazard?"hazard":"enemy",name:name(p.attacker),ability:p.spellName??p.spellId??(p.hitCategory==="damageOverTime"?"Damage over time":"Auto attack"),hpDamage:q.hpDamage,hpAfter:q.context.target.stats.currentHp,roomId,at:new Date().toISOString()};
  }
 });
 const heal=subscribeHealing(e=>{if(enabled() && e.creature===player){add("healing",e.healing);add("overheal",e.overheal);add("suppressedHealing",e.suppressedHealing);stats.healingByReason[e.reason]=(stats.healingByReason[e.reason]??0)+e.healing;}});
 const mana=subscribeManaSpent(e=>{if(enabled() && e.creature===player)add("manaSpent",e.amount);});
 return()=>{telemetry();heal();mana();};
}
