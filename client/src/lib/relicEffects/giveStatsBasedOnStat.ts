import { getCompletedStackCount } from "@/lib/relicStacking";
import type { Creature } from "@/lib/creature";
import { getCounter } from "@/lib/counters";
import { dynamicStatSourcePath, isBonusFlatStatSource } from "@shared/relicStatSources";
export type GiveStatsBasedOnStatParameters={statGiven:string;statBased:string;operation:"multiply"|"perMissingStatStep";step?:number;operationParameter:number|string};
export type GiveStatsBasedOnStatContext={parameters:GiveStatsBasedOnStatParameters;powerPercent:number};
/** Bare elements.<element>.flatDamage means OTHER additive flat bonuses.
 * final.<path>/bonusFlat.<path> are explicit source paths, not separate modes. */
export function readDynamicStatSource(creature:Creature,source:string):number {
 if(source.startsWith("stacks."))return getCompletedStackCount(creature,source.slice(7));
 const path=dynamicStatSourcePath(source);
 if(source==="totalBonusFlatDamage")return Object.entries(creature.statBonuses.flat).reduce((total,[stat,value])=>/^elements\.[^.]+\.flatDamage$/.test(stat)?total+Math.max(0,Number(value)||0):total,0);
 if(source==="missingHpPercentage")return creature.stats.maxHp>0?Math.max(0,100-creature.stats.currentHp/creature.stats.maxHp*100):0;
 if(source==="currentHpPercentage")return creature.stats.maxHp>0?creature.stats.currentHp/creature.stats.maxHp*100:0;
 if(source==="currentManaPercentage")return creature.stats.maxMana>0?creature.stats.currentMana/creature.stats.maxMana*100:0;
 if(isBonusFlatStatSource(source))return Math.max(0,Number(creature.statBonuses.flat[path]) || 0);
 if(source==="missingMana")return Math.max(0,creature.stats.maxMana-creature.stats.currentMana);
 if(source==="constant")return 1; // legacy formulas only; fixed grants use addFlatStat
 if(source.startsWith("autoAttacksPerformedNumber."))return getCounter(creature.counters,source);
 const value=path.split(".").reduce<unknown>((node,key)=>node && typeof node==="object"?(node as Record<string,unknown>)[key]:undefined,creature.stats);
 const number=Number(value);return Number.isFinite(number)?number:0;
}
/** Returns one complete computed modifier, with no mutation or recursive grant. */
export function calculateGiveStatsBasedOnStat(creature:Creature,{parameters:p,powerPercent}:GiveStatsBasedOnStatContext):number {
 const basedValue=readDynamicStatSource(creature,p.statBased);
 const operationValue=typeof p.operationParameter==="number"?p.operationParameter:readDynamicStatSource(creature,p.operationParameter);
 if(p.operation==="perMissingStatStep")return Math.floor(basedValue/Math.max(1,p.step ?? 100))*operationValue*powerPercent/100;
 if(p.operation!=="multiply")return 0;
 return Math.max(0,basedValue*operationValue*powerPercent/100);
}
