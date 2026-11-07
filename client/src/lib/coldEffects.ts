import {actionImmuneTo,requestActionInterruption} from "@/lib/actionControl";
import { getRemainingBurnDamage } from "@/lib/ailmentSystem";
import { gameClock } from "@/lib/gameClock";
import { avoidsAilment, ailmentEffectMultiplier, readAilmentStat as read } from "@/lib/ailmentDefenses";
import type { Creature } from "@/lib/creature";
import type { CastLineage } from "@/lib/structuredRelicTypes";
export type ColdId="chill"|"freeze";
type ColdStatus={source:Creature;expiresAt:number;durationSeconds:number;strength:number;power:number};
type ColdState=Partial<Record<ColdId,ColdStatus>>;
const incoming=new WeakMap<Creature,ColdState>();
const timers=new WeakMap<Creature,number>();
const listeners=new Set<(target:Creature)=>void>();
export type ColdAppliedEvent={source:Creature;target:Creature;id:ColdId;strength:number;power:number;durationSeconds:number;newApplication:boolean;now:number;lineage?:CastLineage};
const appliedListeners=new Set<(event:ColdAppliedEvent)=>void>();
export function subscribeColdEffects(listener:(target:Creature)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function subscribeColdApplied(listener:(event:ColdAppliedEvent)=>void){appliedListeners.add(listener);return()=>{appliedListeners.delete(listener);};}
const changed=(c:Creature)=>{for(const listener of listeners)listener(c);};
/** Pure read for stat reconstruction and React. Expiry ownership never lives in artwork. */
export function getColdEffects(c:Creature,now=gameClock.wallNow()):ColdState {
  if(!c.isAlive())return {};
  const state=incoming.get(c);return {chill:state?.chill&&state.chill.expiresAt>now?state.chill:undefined,
    freeze:state?.freeze&&state.freeze.expiresAt>now&&state.freeze.power>1e-9?state.freeze:undefined};
}
export function getChillRateMultiplier(c:Creature){return 1-(getColdEffects(c).chill?.strength??0)/100;}
export function isFrozen(c:Creature){return !!getColdEffects(c).freeze;}
function refreshRates(c:Creature){c.recalculateStat("moveSpeed");c.recalculateStat("attackSpeed");}
function schedule(c:Creature){
  gameClock.clearTimeout(timers.get(c));timers.delete(c);
  const state=incoming.get(c),deadlines=Object.values(state??{}).map(s=>s.expiresAt);
  if(deadlines.length)timers.set(c,gameClock.setTimeout(()=>pruneColdEffects(c),Math.max(1,Math.min(...deadlines)-gameClock.wallNow())));
}
export function pruneColdEffects(c:Creature,now=gameClock.wallNow()){
  const state=incoming.get(c);if(!state)return;
  let removed=false,chillRemoved=false;
  for(const id of ["chill","freeze"] as const)if(state[id]&&(!c.isAlive()||state[id]!.expiresAt<=now||id==="freeze"&&state[id]!.power<=1e-9)){
    delete state[id];removed=true;if(id==="chill")chillRemoved=true;
  }
  if(!state.chill&&!state.freeze)incoming.delete(c);
  if(chillRemoved)refreshRates(c);
  if(removed){schedule(c);changed(c);}
}
export function clearColdEffects(c:Creature){
  const hadChill=!!incoming.get(c)?.chill;incoming.delete(c);gameClock.clearTimeout(timers.get(c));timers.delete(c);
  if(hadChill)refreshRates(c);changed(c);
}
export function canPerformDeliberateAction(c:Creature){pruneColdEffects(c);return c.isAlive()&&!isFrozen(c);}
export type ColdProposal={duration:number;strength:number;power:number};
export function prepareColdEffect(source:Creature,target:Creature,id:ColdId,powerValue=0):ColdProposal|undefined{
  if(!source.isAlive()||!target.isAlive()||source.team===target.team||avoidsAilment(target,id))return undefined;
  if(id==="freeze"&&getRemainingBurnDamage(target)>1e-9)return undefined;
  const prefix="elements.cold.";
  const duration=read(source,prefix+`${id}DurationSeconds`,id==="chill"?3:2)*Math.max(0,1+read(source,prefix+`increased${id==="chill"?"Chill":"Freeze"}Duration`)/100)
    *(id==="freeze"?ailmentEffectMultiplier(target,"reducedFreezeEffect"):1);
  const strength=id==="chill"?Math.min(60,Math.max(0,(read(source,prefix+"chillEffect",15)+read(source,prefix+"additionalChillEffect"))
    *Math.max(0,1+read(source,prefix+"increasedChillEffectiveness")/100)*ailmentEffectMultiplier(target,"reducedChillEffect"))):0;
  const power=id==="freeze"?Math.max(0,powerValue):0;
  if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(strength)||!Number.isFinite(power)||id==="chill"&&strength<=0||id==="freeze"&&power<=0)return undefined;
  return {duration,strength,power};
}
export function applyColdEffect(source:Creature,target:Creature,id:ColdId,options:{power?:number;lineage?:CastLineage;prepared?:ColdProposal}={},now=gameClock.wallNow()){
  if(!source.isAlive()||!target.isAlive()||source.team===target.team)return false;
  if(actionImmuneTo(target,id))return false;
  const proposal=options.prepared??prepareColdEffect(source,target,id,options.power??0);if(!proposal)return false;
  if(id==="freeze"&&getRemainingBurnDamage(target)>1e-9)return false;
  const {duration,strength,power}=proposal;
  pruneColdEffects(target,now);const state=incoming.get(target)??{},prior=state[id];
  // Shared status; source bonuses are snapshotted. Keep strongest Chill and pool Freeze power.
  const saved:ColdStatus={source:id==="chill"&&prior&&prior.strength>strength?prior.source:source,
    strength:Math.max(strength,prior?.strength??0),power:power+(prior?.power??0),
    durationSeconds:Math.max(duration,(prior?.expiresAt??now)-now>0?((prior?.expiresAt??now)-now)/1000:0),expiresAt:Math.max(now+duration*1000,prior?.expiresAt??0)};
  state[id]=saved;incoming.set(target,state);if(id==="freeze")requestActionInterruption(target,"freeze");if(id==="chill")refreshRates(target);schedule(target);changed(target);
  for(const listener of appliedListeners)listener({source,target,id,strength:saved.strength,power:saved.power,durationSeconds:saved.durationSeconds,newApplication:!prior,now,lineage:options.lineage});
  return true;
}
/** Fire spends the debuff budget even during invulnerability; never touches HP/shields here. */
export function consumeFreezePower(target:Creature,amount:number,now=gameClock.wallNow()){
  pruneColdEffects(target,now);const state=incoming.get(target),freeze=state?.freeze;
  if(!freeze||!Number.isFinite(amount)||amount<=0)return 0;
  const consumed=Math.min(freeze.power,amount);freeze.power-=consumed;
  if(freeze.power<=1e-9)delete state!.freeze;
  if(!state!.chill&&!state!.freeze)incoming.delete(target);
  schedule(target);changed(target);return consumed;
}
export function getColdStatusFacts(c:Creature,now=gameClock.wallNow()){
  if(c.isAlive())pruneColdEffects(c,now);const result:Record<string,{name:string;element:string;stacks:number;active:boolean;effectPercent:number;power:number;expiresAt:number;durationSeconds:number;sourceId:string}>={};
  for(const [id,s] of Object.entries(c.isAlive()?getColdEffects(c,now):incoming.get(c)??{}))if(s&&s.expiresAt>now)result[id]={name:id==="chill"?"Chill":"Freeze",element:"cold",stacks:1,active:true,effectPercent:s.strength,power:s.power,expiresAt:s.expiresAt,durationSeconds:s.durationSeconds,sourceId:s.source.id};
  return result;
}

/** Reaction cleanup is narrow: never clears Chill, Shock or another ailment. */
export function removeFreeze(target:Creature){const state=incoming.get(target);if(!state?.freeze)return;delete state.freeze;if(!state.chill)incoming.delete(target);schedule(target);changed(target);}
