import type { Creature } from "@/lib/creature";
import type { ActiveRelicState,ActiveRelicEffectState } from "@/lib/relicEffects/runtime";
export type AutoChain={remaining:number;rangeMeters:number;previousTargetId?:string;conductivityBounces?:number;conductivityReady?:boolean;sourceRelicId:string};
type Charge={source:ActiveRelicState;entry:ActiveRelicEffectState;count:number};
const charges=new WeakMap<Creature,Map<ActiveRelicState,Charge>>();
export function gainAutoChainCharge(c:Creature,source:ActiveRelicState,entry:ActiveRelicEffectState){const m=entry.effect.mechanic;if(m?.kind!=="armAutoChain")return false;let map=charges.get(c);if(!map){map=new Map();charges.set(c,map);}const prior=map.get(source);map.set(source,{source,entry,count:Math.min(m.charges,(prior?.count??0)+1)});return true;}
export function consumeAutoChain(c:Creature):AutoChain|undefined{for(const value of charges.get(c)?.values()??[]){const m=value.entry.effect.mechanic;if(m?.kind==="armAutoChain"&&value.count>=m.charges){value.count=0;return {remaining:m.bounces,rangeMeters:m.rangeMeters,sourceRelicId:value.source.relic.id};}}return undefined;}
export function autoChainIndicators(c:Creature){return [...(charges.get(c)?.values()??[])].filter(v=>v.count>0).map(v=>({target:c,name:`Chain charge (${v.count}/${v.entry.effect.mechanic?.kind==="armAutoChain"?v.entry.effect.mechanic.charges:0})`,element:"light",stacks:v.count}));}
export function clearAutoChain(c:Creature,source?:ActiveRelicState){if(source)charges.get(c)?.delete(source);else charges.delete(c);}
