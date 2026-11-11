import type { Creature } from "@/lib/creature";
import type { ActiveRelicState, ActiveRelicEffectState } from "@/lib/relicEffects/runtime";
import { evaluateCombatRule, readRuleValue } from "@/lib/combatRules";
import type { RuleContext } from "@/lib/combatRules";
import { getSpellLevelValue } from "@/lib/spellSystem";
import { conditionIsMet } from "@/lib/relicEffects/conditions";
import type { StructuredRelicMechanic } from "@/lib/structuredRelicTypes";
type Contribution={source:ActiveRelicState;entry:ActiveRelicEffectState;amounts:Map<string,number>;levels:number;expiresAt:number};
const changed=new WeakSet<Creature>();
/** A source can grant a timed buff to another creature (for example on death).
 * Track those recipients so removal clears only that source's contributions. */
const recipientsBySource=new WeakMap<ActiveRelicState,Set<Creature>>();
export function takeTransientRelicChanges(c:Creature){const result=changed.has(c);changed.delete(c);return result;}
const owned=new WeakMap<Creature,Map<ActiveRelicEffectState,Contribution>>();
function entries(c:Creature){let m=owned.get(c);if(!m){m=new Map();owned.set(c,m);}return m;}
function setAmounts(c:Creature,state:Contribution,next:Map<string,number>){
 for(const [stat,amount] of state.amounts){const delta=(next.get(stat)??0)-amount;if(delta){c.ChangeStat(stat,delta);changed.add(c);}}
 for(const [stat,amount] of next)if(!state.amounts.has(stat)&&amount){c.ChangeStat(stat,amount);changed.add(c);}
 state.amounts=next;
}
function safeStat(c:Creature,path:string){if(path.split(".").some(k=>["__proto__","constructor","prototype"].includes(k)||k.startsWith("current")))return false;const v=path.split(".").reduce((n:any,k)=>n?.[k],c.stats);return typeof v==="number"&&Number.isFinite(v);}
type TimedBuffMechanic = Extract<StructuredRelicMechanic, { kind: "grantTimedBuff" | "grantAlliesTimedBuff" }>;
export function applyTimedRelicBuff(c:Creature,source:ActiveRelicState,entry:ActiveRelicEffectState,now:number,mechanic?:TimedBuffMechanic){
 const m=mechanic ?? entry.effect.mechanic;if(m?.kind!=="grantTimedBuff" && m?.kind!=="grantAlliesTimedBuff")return false;
 const seconds=getSpellLevelValue(m.durationSeconds,source.level),cap=Math.max(0,Math.floor(getSpellLevelValue(m.maxLevels,source.level))),gain=Math.max(0,Math.floor(getSpellLevelValue(m.levelsPerApplication,source.level)));
 if(seconds<=0||cap<=0||gain<=0||m.stats.some(s=>!safeStat(c,s.stat)))return false;
 let state=entries(c).get(entry);if(state&&state.expiresAt<=now){setAmounts(c,state,new Map());entries(c).delete(entry);state=undefined;}
 state??={source,entry,amounts:new Map(),levels:0,expiresAt:0};state.levels=Math.min(cap,state.levels+gain);state.expiresAt=now+seconds*1000;
 setAmounts(c,state,new Map(m.stats.map(s=>[s.stat,getSpellLevelValue(s.values,source.level)*state!.levels])));entries(c).set(entry,state);let recipients=recipientsBySource.get(source);if(!recipients){recipients=new Set();recipientsBySource.set(source,recipients);}recipients.add(c);changed.add(c);return true;
}
export function refreshTransientRelicEffects(c:Creature,active:Iterable<ActiveRelicState>,now:number){
 for(const [entry,state] of entries(c))if(state.expiresAt<=now){setAmounts(c,state,new Map());entries(c).delete(entry);}
 // A formula is one reversible contribution, not a repeated permanent grant.
 for(const source of active)for(const entry of source.effects){const m=entry.effect.mechanic;if(m?.kind!=="maintainStatFormula"||entry.effect.trigger!=="periodically"||!safeStat(c,m.stat))continue;
  let state=entries(c).get(entry);state??={source,entry,amounts:new Map(),levels:0,expiresAt:Infinity};
  // Reject direct destination feedback; never remove/reapply max-HP bonuses just to read a formula.
  if(JSON.stringify(m.amount).includes(`"path":"${m.stat}"`))continue;
  const context:RuleContext={caster:c,level:source.level};
  const v=conditionIsMet(c,entry.effect,undefined,source.level)&&evaluateCombatRule(entry.effect.rules,context)?readRuleValue(m.amount,context):0;
  setAmounts(c,state,new Map([[m.stat,typeof v==="number"&&Number.isFinite(v)?Math.max(-1_000_000,Math.min(1_000_000,v)):0]]));entries(c).set(entry,state);
 }
}
export function clearTransientRelicEffects(c:Creature,source?:ActiveRelicState){for(const [entry,state] of entries(c))if(!source||state.source===source){setAmounts(c,state,new Map());entries(c).delete(entry);recipientsBySource.get(state.source)?.delete(c);}}
/** Removes a relic's transient contributions from every recipient it affected. */
export function clearTransientRelicEffectsFromSource(source:ActiveRelicState){for(const recipient of recipientsBySource.get(source)??[])clearTransientRelicEffects(recipient,source);recipientsBySource.delete(source);}
export function transientBuffIndicators(c:Creature,now:number){return [...entries(c).values()].filter(s=>s.expiresAt>now&&["grantTimedBuff","grantAlliesTimedBuff"].includes(s.entry.effect.mechanic?.kind??"")).map(s=>{const m=s.entry.effect.mechanic;const name=m?.kind==="grantTimedBuff"||m?.kind==="grantAlliesTimedBuff"?m.name:"Buff";return {target:c,name,element:s.source.relic.tags.find(tag=>["physical","fire","cold","light"].includes(tag))??"light",stacks:s.levels};});}

/** Remove only live owned contributions from an isolated serializer copy. */
export function stripTransientRelicContributions(source:Creature,copy:Creature){
 copy.withResourceReconstruction(()=>copy.withDeferredAbsorptionRecalculation(()=>{
  for(const state of entries(source).values())for(const [stat,amount] of state.amounts)if(amount)copy.ChangeStat(stat,-amount);
 }));
}
