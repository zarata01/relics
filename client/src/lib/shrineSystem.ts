import type {RoomWavePlan} from "@/lib/roomWaves";
import definitions from "@/config/rooms/shrines/index";
import { assignMonsterRelicsForCount, getWorldSystemConfig } from "@/lib/worlds";
import type { MonsterEncounterSpec } from "@/lib/worlds/types";
import contract from "@shared/relicEditorContract.json";
import { Creature } from "@/lib/creature";
import type { AltarEnemySave, AltarDrop } from "@/lib/altarSystem";
import type { RoomRewardLedger } from "@/lib/roomRewards";
import { createLootRng } from "@/lib/sacrificeRewards";
import { formatStatLabel, statUnit } from "@/lib/descriptions/formatters";

export type ShrineBlessing = {stat:string;amount:number};
export type ShrineRarity = "common"|"rare"|"epic"|"legendary";
export type GameplayShrineDefinition = {
  id:string;name:string;description:string;weight:number;
  tier?:"standard"|"ascendant";rarity?:ShrineRarity;minLayer?:number;playstyle?:string;
  tradeoffs?:{stat:string;amountByLevel:number[]}[];
  blessings:{stat:string;amountByLevel:number[]}[];
  guardians:{source:"worldShrineEncounter";receiveBlessing:boolean;extraLevels?:number;extraGuardians?:number;maxGuardians?:number;extraRelics?:number;fortification?:{stat:string;amountByLevel:number[]}[];monsterOnlyModifiers?:{stat:string;amountByLevel:number[]}[]};
  claim:{requiresAllGuardiansDefeated:boolean;range:number;lifetime:"run";once:boolean};
};
export type ShrineRoomState = {
  version:1;seed:string;definition:GameplayShrineDefinition;level:number;blessings:ShrineBlessing[];
  wavePlan?:RoomWavePlan;
  initialized:boolean;claimed:boolean;declined?:boolean;rewardsClaimed:boolean;
  enemies:AltarEnemySave[];ledger:RoomRewardLedger;drops:AltarDrop[];
  playerPosition?:{x:number;y:number};
};
export function getShrineCatalog():GameplayShrineDefinition[] { return definitions.unique as GameplayShrineDefinition[]; }
const tradeoffStats = new Set(["increasedMaxHp","increasedMaxMana","increasedAttackSpeed","increasedMoveSpeed","increasedHpRegen","increasedManaRegen","increasedSpellDamage","increasedProjectileSpellDamage","increasedAoeSpellDamage","increasedHealingSpellEffect","increasedShieldingSpellEffect"]);
function resolveModifiers(modifiers:{stat:string;amountByLevel:number[]}[],level:number,negative=false):ShrineBlessing[] {
  const index=Math.min(4,Math.max(0,Math.floor(level)-1));
  return modifiers.map(modifier=>{
    const amount=modifier.amountByLevel[Math.min(index,modifier.amountByLevel.length-1)];
    if (!contract.statPaths.includes(modifier.stat) || /(^current|\.current|\.maxAbsorbedPower$|LastAbsorbedAt$|LastDecayAt$|DecayLevel$|^maxShield$)/.test(modifier.stat) || !Number.isFinite(amount) || (negative ? amount>=0 || amount < -60 || !tradeoffStats.has(modifier.stat) : amount<=0)) throw new Error(`Unsupported shrine modifier: ${modifier.stat}`);
    return {stat:modifier.stat,amount};
  });
}
export function resolveShrineBlessings(definition:GameplayShrineDefinition,level:number):ShrineBlessing[] {
  if (!definition.blessings.length) throw new Error("Shrine has no blessings.");
  const multiplier=definition.tier==="ascendant" ? Number(definitions.ascendantBalance?.blessingMultiplier ?? .65) : 1;
  return [...resolveModifiers(definition.blessings,level).map(item=>({...item,amount:item.amount*multiplier})),...resolveModifiers(definition.tradeoffs ?? [],level,true)];
}
export function getShrineRarity(definition:GameplayShrineDefinition):ShrineRarity { return definition.rarity ?? (definition.tier==="ascendant" ? "legendary" : "common"); }
export function describeShrineBlessings(blessings:readonly ShrineBlessing[]):string[] {
  return blessings.map(blessing=>`${blessing.amount<0 ? "−" : "+"}${Math.abs(blessing.amount)}${statUnit(blessing.stat)} ${formatStatLabel(blessing.stat)}`);
}
export function getShrineClaimWarning(player:Creature,blessings:readonly ShrineBlessing[]):string {
  const preview=new Creature("shrine-preview",{},undefined,player.team);
  preview.restoreSerializedState({stats:player.stats,baseStats:player.baseStats,statBonuses:player.statBonuses});
  applyShrineBlessings(preview,blessings);
  if (!preview.isAlive() || preview.stats.maxHp<1) return "This blessing would leave you without life. Decline it instead.";
  if (preview.stats.maxMana<0 || preview.stats.attackSpeed<=0 || preview.stats.moveSpeed<=0) return "These stacked trade-offs would disable a basic resource or movement/attack speed. Decline this blessing.";
  return "";
}
/** Strong encounters add pressure without changing normal campaign/altar rules. */
export function planShrineGuardians(definition:GameplayShrineDefinition,specs:readonly MonsterEncounterSpec[]):MonsterEncounterSpec[] {
  const rules=definition.guardians;
  if (!(rules.extraLevels || rules.extraGuardians || rules.extraRelics || rules.maxGuardians)) return specs.map(spec=>({...spec}));
  let remaining=rules.maxGuardians ?? specs.reduce((sum,spec)=>sum+spec.count,0)+(rules.extraGuardians ?? 0);
  return specs.flatMap((spec,index)=>{
    const count=Math.min(remaining,spec.count+(index===0 ? rules.extraGuardians ?? 0 : 0));remaining-=count;
    if(count<=0)return [];
    const requestedLevel=spec.level+(rules.extraLevels ?? 0);
    const level=spec.levelScaling === "endless" ? requestedLevel : Math.min(getWorldSystemConfig().maxMonsterLevel,requestedLevel);
    const relics=assignMonsterRelicsForCount(spec.monsterId,level,spec.relics.length+(rules.extraRelics ?? 0));
    return [{...spec,count,level,relics}];
  });
}
export function fortifyShrineGuardian(creature:Creature,definition:GameplayShrineDefinition,level:number) {
  const multiplier=definition.tier==="ascendant" ? Number(definitions.ascendantBalance?.guardianMultiplier ?? .6) : 1;
  applyShrineBlessings(creature,[...resolveModifiers(definition.guardians.fortification ?? [],level),...resolveModifiers(definition.guardians.monsterOnlyModifiers ?? [],level)].map(item=>({...item,amount:item.amount*multiplier})));
}
export function describeGuardianOnlyModifiers(definition:GameplayShrineDefinition,level:number):string[] {
  return describeShrineBlessings(resolveModifiers(definition.guardians.monsterOnlyModifiers ?? [],level));
}
export function describeShrineChallenge(definition:GameplayShrineDefinition,level:number):string[] {
  const rules=definition.guardians;
  if (definition.tier!=="ascendant") return ["Three waves of blessed guardians, in small groups. Every guardian carries the shrine blessing.",...describeGuardianOnlyModifiers(definition,level).map(label=>`Guardians only: ${label}`)];
  return [`+${rules.extraGuardians ?? 0} guardian roster slots (seed cap ${rules.maxGuardians ?? "world default"}; expanded into three waves) · +${rules.extraLevels ?? 0} levels (legacy campaign cap; uncapped in endless worlds) · +${rules.extraRelics ?? 0} equipped relic (eligible pool cap)`,...describeShrineBlessings([...resolveModifiers(rules.fortification ?? [],level),...resolveModifiers(rules.monsterOnlyModifiers ?? [],level)]).map(label=>`Guardians only: ${label}`)];
}
export function applyShrineBlessings(creature:Creature,blessings:readonly ShrineBlessing[]) {
  creature.withDeferredAbsorptionRecalculation(()=>{for(const blessing of blessings)creature.ChangeStat(blessing.stat,blessing.amount);});
}
export function createShrineRoomState(seed:string,layer:number):ShrineRoomState {
  const pool=getShrineCatalog().filter(definition=>Number.isFinite(definition.weight) && definition.weight>0 && layer>=(definition.minLayer ?? 0));
  const rng=createLootRng(`${seed}:shrine:v${definitions.version}`);
  let roll=rng()*pool.reduce((sum,definition)=>sum+definition.weight,0);
  const picked=pool.find(definition=>{roll-=definition.weight;return roll<0;});
  if (!picked) throw new Error("No enabled shrine definitions.");
  const definition=structuredClone(picked);
  if (definition.guardians.source !== "worldShrineEncounter" || !definition.guardians.receiveBlessing || !definition.claim.requiresAllGuardiansDefeated || !definition.claim.once || definition.claim.lifetime !== "run" || !Number.isFinite(definition.claim.range) || definition.claim.range<=0) throw new Error("Unsupported shrine guardian/claim configuration.");
  const extraRules=definition.guardians;
  for(const value of [extraRules.extraLevels,extraRules.extraGuardians,extraRules.extraRelics,extraRules.maxGuardians]) if(value !== undefined && (!Number.isFinite(value) || value<0 || !Number.isInteger(value))) throw new Error("Invalid shrine guardian difficulty.");
  if (extraRules.maxGuardians !== undefined && extraRules.maxGuardians<1) throw new Error("Shrine must have guardians.");
  const level=Math.min(5,Math.max(1,1+Math.floor(layer/definitions.autoGenerated.layersPerBlessingLevel)));
  const blessings=resolveShrineBlessings(definition,level);
  resolveModifiers(definition.guardians.fortification ?? [],level);
  resolveModifiers(definition.guardians.monsterOnlyModifiers ?? [],level);
  return {version:1,seed,definition,level,blessings,initialized:false,claimed:false,rewardsClaimed:false,enemies:[],ledger:{exp:0,bloodShards:0,soulShards:0,relicDrops:[]},drops:[]};
}
