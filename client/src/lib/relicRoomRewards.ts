import type { Creature } from "@/lib/creature";
export type RelicRewardCurrency="soulShards"|"bloodShards";
type Binding={roomType:string;gain:(currency:RelicRewardCurrency,amount:number)=>void};
const bindings=new WeakMap<Creature,Binding>();
export function bindRelicRoomRewards(creature:Creature,binding:Binding){bindings.set(creature,binding);return()=>{if(bindings.get(creature)===binding)bindings.delete(creature);};}
export function gainRelicRoomReward(creature:Creature,currency:RelicRewardCurrency,amount:number){const b=bindings.get(creature);if(!b||!Number.isFinite(amount)||amount<=0)return false;b.gain(currency,amount);return true;}
export function relicRoomType(creature:Creature){return bindings.get(creature)?.roomType;}
