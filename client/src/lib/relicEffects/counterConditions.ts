import type { Creature } from "@/lib/creature";
import type { RelicCondition } from "@/lib/relicTypes";
import { conditionIsMet } from "./conditions";
export type CounterCondition = RelicCondition & { type:"counterModulo" };
export function counterConditionIsMet(creature:Creature,condition:CounterCondition) {
 return conditionIsMet(creature,{condition});
}
