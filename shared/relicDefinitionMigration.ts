import { isBonusFlatStatSource } from "./relicStatSources";
export const CURRENT_RELIC_DATA_VERSION = 2 as const;
const conditionKeys:Record<string,string[]>={always:[],counterModulo:["counter","divisor","remainder"],statIsLessThanNumber:["stat","number"],spellProjectileSpeedBelowMoveSpeedRatio:["speedRatio"],spellProjectileSpeedBelowMoveSpeedFormula:["speedScale","moveSpeedPower"]};
/** Pure JSON migration. Unknown structures are retained for validation, not guessed. */
export function migrateRelicDefinition(input:unknown):any {
 const value=JSON.parse(JSON.stringify(input ?? null));
 if(!value || !Array.isArray(value.effects))return value;
 const condition=(owner:any)=>{
  if(typeof owner.condition!=="string")return;
  const type=owner.condition,parameters:Record<string,unknown>={};
  for(const key of conditionKeys[type] ?? []){
   if(owner.parameters && key in owner.parameters){parameters[key]=owner.parameters[key];delete owner.parameters[key];}
  }
  if(type==="spellProjectileSpeedBelowMoveSpeedFormula")parameters.percentages=[...(owner.values || [80])];
  owner.condition={type,parameters};
 };
 value.effects=value.effects.flatMap((effect:any)=>{
  if(!effect || typeof effect!=="object")return [effect];
  const legacyFormula=effect.condition==="spellProjectileSpeedBelowMoveSpeedFormula";
  condition(effect);
  if(legacyFormula)effect.values=(effect.values || [1]).map(()=>1);
  for(const bonus of effect.conditionalBonuses || []){
   condition(bonus);
   // Old bonus parameters were condition-only, unlike action parameters.
   if(bonus.parameters && !Object.keys(bonus.parameters).length)delete bonus.parameters;
  }
  const p=effect.parameters || {};
  if(p.statBasedMode==="flatBonus" && !isBonusFlatStatSource(p.statBased || ""))p.statBased=`bonusFlat.${p.statBased}`;
  if(p.statBasedMode==="final" && isBonusFlatStatSource(p.statBased || ""))p.statBased=`final.${p.statBased}`;
  delete p.statBasedMode;
  if(effect.act!=="giveStatsBasedOnStat" || effect.trigger!=="periodically" || p.statBased!=="constant" || (p.operation || "multiply")!=="multiply")return [effect];
  if(typeof p.operationParameter === "string"){
   // 1 × read(stat) × rankPercent remains a genuinely stat-based formula.
   p.statBased=p.operationParameter;p.operationParameter=1;return [effect];
  }
  if(typeof p.operationParameter!=="number" || !Number.isFinite(p.operationParameter) || !Array.isArray(effect.values))return [effect];
  const stat=p.statGiven;
  const bonuses=effect.conditionalBonuses || [];
  const base={...effect,act:"addFlatStat",parameters:{stat},values:effect.values.map((n:number)=>n*p.operationParameter)};
  delete base.conditionalBonuses;
  if(!base.condition || base.condition.type==="always")base.trigger="onEquipe";
  // Each threshold has its OWN flat modifier; original conditional vectors are
  // already absolute stat amounts and must NOT be divided by 100 again.
  return [base,...bonuses.map((bonus:any)=>({trigger:"periodically",act:"addFlatStat",condition:bonus.condition,parameters:{stat},values:bonus.values}))];
 });
 return value;
}
