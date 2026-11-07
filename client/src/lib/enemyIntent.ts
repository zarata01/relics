import {isSpatialBusy,canStartSpatialSpell,hasWoundedSpatialAlly} from "@/lib/spatialSkills";
import config from "@/config/combatTargeting.json";
import definitions from "@/config/spells/index";
import type {Creature} from "@/lib/creature";
import type {SpellId} from "@/lib/casting";
import {getCreatureSpellRank} from "@/lib/spellRanks";
import {getSpellScalingProfile,getTotalSpellHaste} from "@/lib/spellCategories";
import {resolveSpellDistance} from "@/lib/spellScaling";
import {resolveSpellAmount,checkSpellCondition} from "@/lib/spellSystem";
import {evaluateCombatRule} from "@/lib/combatRules";
import {getManaCost} from "@/lib/manaSpending";
export const ENEMY_INTENT_RULES=config.enemyIntent;
type Point={x:number;y:number};
export type EnemyIntent={owner:Creature;kind:"auto"|"spell";spellId?:SpellId;name:string;element:string;icon?:string;
 projectileWarning:boolean;startedAt:number;readyAt:number;aim:Point;previewEnd?:Point;shape:"direction"|"area"|"self";radius:number;previewRange:number;halfWidth:number};
/** Read-only preflight; no payment, cast event or hidden damage from telegraphs. */
export function canPlanEnemySpell(caster:Creature,target:Creature,id:SpellId){
 const d:any=definitions[id],level=getCreatureSpellRank(caster,id);
 if(isSpatialBusy(caster)||!hasWoundedSpatialAlly(caster,d,level)||!canStartSpatialSpell(caster,d,level,target))return false;
 if(!evaluateCombatRule(d.rules,{caster,target:d.targeting?.mode==="self"?caster:target,level})||(d.castCondition&&!checkSpellCondition(caster,d.castCondition)))return false;
 const mana=(d.costs??[]).filter((c:any)=>c.resource==="mana").reduce((n:number,c:any)=>n+(c.mode==="all"?caster.stats.currentMana:resolveSpellAmount(caster,c.amount,level)),0);
 return caster.stats.currentMana>=getManaCost(caster,mana,"spell");
}
export function createEnemyIntent(owner:Creature,aim:Point,now:number,unitsPerMeter:number,spellId?:SpellId,boss=false):EnemyIntent{
 const d:any=spellId?definitions[spellId]:undefined,profile=d?getSpellScalingProfile(d):undefined;
 const rank=spellId?getCreatureSpellRank(owner,spellId):1;
 const self=d?.targeting?.mode==="self"||d?.spatialProgram?.type==="allyHeal",area=d?.deliveryProgram?.type==="areaWindow"||d?.type==="aoe";
 const base=(!spellId?ENEMY_INTENT_RULES.autoWindupMs:self?ENEMY_INTENT_RULES.selfSpellWindupMs:boss?ENEMY_INTENT_RULES.bossSpellWindupMs:ENEMY_INTENT_RULES.spellWindupMs);
 const rate=spellId?Math.max(.1,1+getTotalSpellHaste(owner,profile)/100):Math.max(.1,owner.stats.attackSpeed);
 const windup=d?.spatialProgram?.type==="charge"?0:ENEMY_INTENT_RULES.enabled?Math.max(ENEMY_INTENT_RULES.minimumWindupMs,base/rate):0;
 const rawRadius=d?.radiusMeters??d?.radius??0;
 const radius=area?resolveSpellDistance(owner,rawRadius,rank,"meters",unitsPerMeter,profile):self?unitsPerMeter*.65:0;
 return {owner,kind:spellId?"spell":"auto",spellId,name:d?.name??"Auto attack",element:d?.spatialProgram?.type==="allyHeal"?"healing":d?.element??"physical",icon:spellId?`/spells/${spellId}.svg`:undefined,
  projectileWarning:!spellId||d?.type==="projectile"||d?.deliveryProgram?.type==="chainBeam",
  startedAt:now,readyAt:now+windup,aim:{...aim},shape:self?"self":area?"area":"direction",radius,
  previewRange:(d?.deliveryProgram?.initialRangeMeters?resolveSpellDistance(owner,d.deliveryProgram.initialRangeMeters,rank,"meters",unitsPerMeter,profile):ENEMY_INTENT_RULES.directionPreviewWorldUnits),
  halfWidth:ENEMY_INTENT_RULES.directionHalfWidthWorldUnits};
}
