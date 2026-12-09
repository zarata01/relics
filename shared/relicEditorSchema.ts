/** Shared validation: neither browser nor server imports combat executors. */
import { z } from "zod";
import { normalizeRelicDefinition } from "./readableRelic.mjs";
import { RESOURCE_ACTION_POOLS, isFormulaResourceTrigger, NUMERIC_COMPARISON_OPERATORS, DEFENDER_BATTLE_TRIGGERS, isCompletedBattleTrigger, resourceGainStat } from "./relicBattleCapabilities";
import { DAMAGE_METRICS, DAMAGE_ELEMENTS, DAMAGE_NATURES } from "./relicDamageConditions";
import { RULE_COMPARISON_OPERATORS, RULE_CALCULATIONS, RULE_ROUNDINGS, RESOURCE_RULE_POOLS, RESOURCE_RULE_MEASURES } from "./relicRuleConditions";
import vocabulary from "./relicEditorContract.json";
export const RELIC_EDITOR_CONTRACT = vocabulary;
const choice = (values: readonly string[]) => z.string().refine(value => values.includes(value), `Choose a supported value: ${values.join(", ")}`);
// v137 boss spells reuse supported SpellAmount/shield/counter/volley shapes.
// Room ownership and passive profile metadata are not relic payload fields.
// Signed finite stat/rank values are intentional: curses and resistance vulnerabilities
// must remain editable. Protection caps belong to the damage consumer, not this schema.
const number = z.number().finite();
const positive = number.nonnegative();
const ranks = z.array(number).min(1).max(100);
const positiveRanks = z.array(positive).min(1).max(100);
const text = z.string().max(10000);
const path = z.string().min(1).max(256).refine(value => !value.split(".").some(key => ["__proto__", "prototype", "constructor"].includes(key)), "Unsafe property path");
const damageSelection = z.object({element:z.enum(DAMAGE_ELEMENTS),nature:z.enum(DAMAGE_NATURES)}).strict();
const damageSelector = z.object({metric:z.enum(DAMAGE_METRICS),selection:damageSelection}).strict();
const damageThresholdValue = z.union([positive,positiveRanks]);
const damagePredicate = z.discriminatedUnion("kind",[
 z.object({kind:z.literal("composition"),metric:z.enum(["incomingDamage","hitDamage"]),selection:damageSelection,mode:z.enum(["contains","only"])}).strict(),
 z.object({kind:z.literal("compare"),amount:damageSelector,op:z.enum(NUMERIC_COMPARISON_OPERATORS),threshold:z.discriminatedUnion("kind",[
  z.object({kind:z.literal("flat"),value:damageThresholdValue}).strict(),
  z.object({kind:z.literal("percent"),value:damageThresholdValue,of:z.union([damageSelector,z.object({stat:z.enum(["ownerMaxHp","targetMaxHp"])}).strict()])}).strict(),
 ])}).strict(),
]);
const creatureRuleScope = z.enum(["caster","target"]);
const ruleResource = z.object({scope:creatureRuleScope,pool:z.enum(RESOURCE_RULE_POOLS),measure:z.enum(RESOURCE_RULE_MEASURES),element:path.optional()}).strict().superRefine((v,ctx)=>{
 if(v.pool==="absorbedPower" && (!v.element || v.element.includes(".")))ctx.addIssue({code:"custom",path:["element"],message:"Absorbed power needs a single stable element ID"});
 if(v.pool!=="absorbedPower" && v.element!==undefined)ctx.addIssue({code:"custom",path:["element"],message:"Only absorbedPower selects an element"});
});
const ruleValue: z.ZodType<any> = z.lazy(() => z.union([
 z.object({resource:ruleResource}).strict(),
 z.object({counter:z.object({scope:creatureRuleScope,id:choice(vocabulary.counterKeys)}).strict()}).strict(),
 z.object({stacks:z.object({scope:creatureRuleScope,id:path,relicId:path.optional()}).strict()}).strict(),
 z.object({percent:z.object({value:ruleValue,of:ruleValue}).strict()}).strict(),
 z.object({round:z.enum(RULE_ROUNDINGS),value:ruleValue}).strict(),
 z.object({list:z.array(ruleValue).min(1).max(64)}).strict(),
 z.object({damageAmount:damageSelector}).strict(), number, text, z.boolean(), z.object({ scope: z.enum(["caster","target","event"]), path }).strict(),
 z.object({ levels: ranks }).strict(), z.object({ calc: z.enum(RULE_CALCULATIONS), values: z.array(ruleValue).min(1).max(64) }).strict().refine(v=>v.calc!=="modulo" || v.values.length===2,"Modulo requires exactly two operands"),
]));
const rule: z.ZodType<any> = z.lazy(() => z.union([
 z.object({exists:ruleValue}).strict(), z.object({damage:damagePredicate}).strict(), z.object({ all: z.array(rule).max(64) }).strict(), z.object({ any: z.array(rule).max(64) }).strict(),
 z.object({ not: rule }).strict(), z.object({ left: ruleValue, op: z.enum(RULE_COMPARISON_OPERATORS), right: ruleValue }).strict(),
]));
const amount = z.union([number,ranks,
 z.object({ stat: path, percentages: ranks, flat: ranks.optional() }).strict(),
 z.object({ context: path, percentages: ranks, flat: ranks.optional() }).strict(),
]);
const condition = z.object({ type: choice(vocabulary.spellConditions), parameters: z.object({ stat:path, number }).strict(), rules:rule.optional() }).strict();
const conditions = z.union([condition,z.array(condition).max(64)]);
const spellEffect = z.object({ act:choice(vocabulary.spellActs), values:ranks, amount:amount.optional(), condition:conditions.optional(), bonusEffectForCondition:ranks.optional(), parameters:z.object({ stat:path.optional(), element:choice(vocabulary.elements).optional(), durationSeconds:positive.optional(), ailmentId:path.optional() }).strict().optional() }).strict().superRefine((v,ctx)=>{
 if(v.act === "gainElementShield" && !v.parameters?.element) ctx.addIssue({ code:"custom", path:["parameters","element"], message:"Elemental shields require an element" });
 if(v.act === "changeStat" && !v.parameters?.stat) ctx.addIssue({code:"custom",path:["parameters","stat"],message:"changeStat requires a stat path"});
});
const spellBonus = z.object({ conditions:z.array(condition).max(64), values:ranks, description:text.optional() }).strict();
export const relicSpellSchema: z.ZodType<any> = z.lazy(() => z.object({
 id:path, name:text.min(1), description:text.optional(), damageClass:z.enum(["primary","secondary"]).optional(), secondaryScaling:z.object({radius:amount.optional(),range:amount.optional(),speed:amount.optional(),projectileCount:amount.optional()}).strict().optional(), type:choice(vocabulary.spellTypes), cooldown:positiveRanks,
 modifierPolicy:z.object({cooldown:z.enum(["affected","fixed"]).optional(),projectileCount:z.enum(["affected","fixed"]).optional()}).strict().optional(),
 targeting:z.object({ mode:choice(vocabulary.targetingModes), range:positive.optional(), rules:rule.optional() }).strict(),
 delivery:z.object({ origin:z.enum(["caster","aboveTarget"]).optional(),height:positive.optional(),speed:positive.optional(),speedScaling:z.object({stat:path,percentages:ranks}).strict().optional(),visual:text.optional(),flight:z.enum(["targeted","directional"]).optional() }).strict().optional(),
 resourceSelection:z.object({prefix:path,strategy:z.literal("largest"),minimum:positive}).strict().optional(), rules:rule.optional(),
 damage:amount.optional(),element:choice([...vocabulary.elements,"random","selectedElement"]).optional(),damages:z.array(z.object({element:choice(vocabulary.elements),amount}).strict()).max(64).optional(),
 projectileCount:positiveRanks.optional(),scatterAngleDegrees:number.min(0).max(360).optional(),
 projectileSpread:z.object({mode:z.literal("alternating"),stepDegrees:number.min(0).max(180)}).strict().optional(),
 launchPattern:z.object({pattern:z.literal("circle").optional(),radius:positive.optional(),baseCircleCapacity:positive.optional(),points:positive.optional(),spacing:positive.optional(),separationDistance:positive.optional(),minGroupIntervalMs:positive.optional()}).strict().optional(),
 hits:positiveRanks.optional(),hitIntervalSeconds:positive.optional(),radius:z.union([positive,positiveRanks]).optional(),distanceUnit:z.enum(["world","meters"]).optional(),
 animation:z.object({id:path,durationMs:positive.optional()}).strict().optional(),center:z.enum(["caster","target"]).optional(),
 aura:z.object({durationSeconds:positiveRanks.optional(),tickIntervalSeconds:number.min(0.01),
 persistent:z.boolean().optional(),durationMode:z.literal("indefinite").optional(),uniqueGroup:path.optional(),
 upkeep:z.object({resource:z.literal("mana"),amount,intervalSeconds:number.min(0.01)}).strict().optional(),
 healthSafety:z.object({minimumPercent:number.min(0).max(100),protectOwnerHit:z.boolean(),restartCooldownSeconds:positiveRanks.optional()}).strict().optional(),
 periodicDamage:z.object({element:choice(vocabulary.elements),amountPerSecond:amount}).strict().optional(),
 ownerHit:z.object({element:choice(vocabulary.elements),amount,intervalSeconds:number.min(0.01),canDodge:z.boolean(),canBlock:z.boolean(),canCounterSpell:z.boolean()}).strict().optional(),
 visual:z.object({asset:path,rotationSeconds:number.positive(),breathing:z.object({outerDegreesPerSecond:z.tuple([number.positive(),number.positive()]),innerDegreesPerSecond:z.tuple([number.positive(),number.positive()]),periodSeconds:number.positive(),innerScale:number.positive().max(1),sizePulsePercent:number.min(0).max(10),glowOpacity:z.tuple([number.min(0).max(1),number.min(0).max(1)])}).strict().optional()}).strict().optional(),pulseEffects:z.array(spellEffect).max(64).optional(),stacking:z.enum(["stack","refresh"]).optional(),pulseAnimation:z.object({id:path,durationMs:positive.optional()}).strict().optional()}).strict().optional(),
 costs:z.array(z.object({resource:path,amount,mode:z.enum(["amount","all"]).optional(),minimum:positive.optional()}).strict()).max(64).optional(),
 castCondition:conditions.optional(),conditionalBonuses:z.array(spellBonus).max(64).optional(),effects:z.array(spellEffect).max(64).optional(),
}).strict().superRefine((v,ctx)=>{
 if(v.projectileSpread && v.type!=="projectile")ctx.addIssue({code:"custom",path:["projectileSpread"],message:"Alternating spread requires a projectile spell"});
 if(v.projectileSpread && v.scatterAngleDegrees!==undefined)ctx.addIssue({code:"custom",path:["projectileSpread"],message:"Use a neighbor step OR a total scatter cone, not both"});
 if(v.aura?.periodicDamage){
   if(v.type!=="aura"||v.center!=="caster"||v.targeting.mode!=="self")ctx.addIssue({code:"custom",path:["aura"],message:"Periodic DoT requires a caster-centered, self-targeted aura"});
   if(v.damage!==undefined||v.damages?.length||v.aura.pulseEffects?.length||v.hits||v.aura.pulseAnimation||v.aura.stacking==="stack"||v.conditionalBonuses?.length||v.projectileCount||v.launchPattern||v.projectileSpread||v.scatterAngleDegrees!==undefined)ctx.addIssue({code:"custom",path:["aura"],message:"Periodic DoT is refresh-only; do not mix with legacy hit/pulse channels"});
   if(v.aura.persistent&&(v.costs?.length||v.castCondition||v.rules||v.effects?.length||v.conditionalBonuses?.length))ctx.addIssue({code:"custom",path:["aura","persistent"],message:"Intrinsic equipped auras cannot have costs, cast effects or conditional activation"});
 } else if(v.aura?.persistent||v.aura?.ownerHit||v.aura?.visual||v.aura?.durationMode||v.aura?.uniqueGroup||v.aura?.upkeep||v.aura?.healthSafety)ctx.addIssue({code:"custom",path:["aura"],message:"Intrinsic ownership, indefinite duration, uniqueness, upkeep, safety, owner-hit and visual fields require periodicDamage"});
 if(v.aura&&!v.aura.persistent&&v.aura.durationMode!=="indefinite"&&!v.aura.durationSeconds?.length)ctx.addIssue({code:"custom",path:["aura","durationSeconds"],message:"Timed/legacy auras require a duration"});
 if(v.aura?.durationMode==="indefinite"&&v.aura.durationSeconds)ctx.addIssue({code:"custom",path:["aura","durationSeconds"],message:"Indefinite auras must omit timed duration"});
 if(v.aura?.healthSafety?.protectOwnerHit&&!v.aura.ownerHit)ctx.addIssue({code:"custom",path:["aura","healthSafety"],message:"Owner-hit protection requires an ownerHit channel"});
 const pools=new Map<string,boolean>();
 for(const [index,cost] of (v.costs || []).entries()){
  const all=cost.mode==="all";
  if(cost.minimum!==undefined && !all)ctx.addIssue({code:"custom",path:["costs",index,"minimum"],message:"minimum is only used for all-pool costs"});
  if(all && cost.minimum!==undefined && cost.minimum<=0)ctx.addIssue({code:"custom",path:["costs",index,"minimum"],message:"All-pool minimum must be positive"});
  if(pools.has(cost.resource) && (all || pools.get(cost.resource)))ctx.addIssue({code:"custom",path:["costs",index],message:"An all-pool cost cannot share its resource with another cost entry"});
  pools.set(cost.resource,all);
 }
 if(v.element==="selectedElement" && !v.resourceSelection)ctx.addIssue({code:"custom",path:["resourceSelection"],message:"selectedElement requires resource selection"});
 if(v.type === "aura" && !v.aura) ctx.addIssue({code:"custom",path:["aura"],message:"Aura spells require pulse timing"});
}));
const eventAmount = z.object({event:choice(vocabulary.eventAmounts),percentages:ranks}).strict();
const mechanic: z.ZodType<any> = z.lazy(() => z.union([
 z.object({kind:z.literal("grantAlliesResource"),resource:z.enum(["health","mana","shield","spellShields"]),amount,rangeMeters:number.nonnegative(),includeSelf:z.boolean(),animation:z.object({id:path,durationMs:number.positive().optional()}).strict().optional()}).strict(),
 z.object({kind:z.literal("grantAlliesTimedBuff"),id:path,name:text.min(1),durationSeconds:positiveRanks,maxLevels:z.array(number.int().positive()).min(1).max(100),levelsPerApplication:z.array(number.int().positive()).min(1).max(100),stats:z.array(z.object({stat:choice(vocabulary.statPaths),values:ranks}).strict()).min(1).max(16),rangeMeters:number.nonnegative(),includeSelf:z.boolean()}).strict(),
 z.object({kind:z.literal("curseKiller"),statusId:z.literal("shock"),effectPercent:positiveRanks.optional(),durationSeconds:positiveRanks.optional()}).strict(),
 z.object({kind:z.literal("consumeStacksAndCast"),stackId:path,spell:relicSpellSchema}).strict(),
 z.object({kind:z.literal("firstHitDodge")}).strict(),
 z.object({kind:z.literal("grantTimedBuff"),id:path,name:text.min(1),durationSeconds:z.array(number.positive()).min(1).max(100),maxLevels:z.array(number.int().positive()).min(1).max(100),levelsPerApplication:z.array(number.int().positive()).min(1).max(100),stats:z.array(z.object({stat:choice(vocabulary.statPaths),values:ranks}).strict()).min(1).max(16)}).strict(),
 z.object({kind:z.literal("maintainStatFormula"),stat:choice(vocabulary.statPaths),amount:ruleValue}).strict(),
 z.object({kind:z.literal("applyDamageStatus"),statusId:z.literal("shock"),to:z.literal("target"),effectPercent:positiveRanks.optional(),durationSeconds:positiveRanks.optional()}).strict(),
 z.object({kind:z.literal("spreadDamageStatus"),statusId:z.literal("shock"),rangeMeters:number.positive(),targets:number.int().positive().max(100)}).strict(),
 z.object({kind:z.literal("castFormulaSpell"),amount:ruleValue,spell:relicSpellSchema,cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("armAutoChain"),charges:number.int().positive(),bounces:number.int().min(1).max(100),rangeMeters:number.positive()}).strict(),
 z.object({kind:z.literal("gainRoomReward"),currency:z.enum(["soulShards","bloodShards"]),amount:ruleValue}).strict(),
 z.object({kind:z.literal("modifyEnemyReward"),currency:z.enum(["soulShards","bloodShards"]),percentages:positiveRanks}).strict(),
 z.object({kind:z.literal("preventDeath"),group:z.literal("deathPrevention"),invulnerabilitySeconds:positiveRanks,cooldown:positiveRanks,healthPercent:positiveRanks.optional(),manaPercent:positiveRanks.optional()}).strict(),
 z.object({kind:z.literal("grantInvulnerability"),durationSeconds:z.array(number.positive()).min(1).max(100),cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("gainResourceByFormula"),resource:z.enum(RESOURCE_ACTION_POOLS),element:choice(vocabulary.elements).optional(),amount:ruleValue,cooldown:positiveRanks}).strict().superRefine((v,ctx)=>{
  if(v.resource==="absorbedPower" && !v.element)ctx.addIssue({code:"custom",path:["element"],message:"Absorbed power needs an explicit registered element"});
  if(v.resource!=="absorbedPower" && v.element!==undefined)ctx.addIssue({code:"custom",path:["element"],message:"Only absorbedPower selects an element"});
 }),
 z.object({kind:z.literal("refundManaCost"),percentages:positiveRanks}).strict(),
 z.object({kind:z.literal("absorbHitDamage"),percentages:ranks}).strict(),
 z.object({kind:z.literal("gainResource"),resource:z.enum(["mana","health","shield","spellShields"]),amount,cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("echoSpell"),delaySeconds:positive,cooldown:positiveRanks,percentages:ranks,maxDepth:positive.optional()}).strict(),
 z.object({kind:z.literal("addStatus"),status:z.object({id:path,name:text,element:choice(vocabulary.elements),durationSeconds:positive,stacksPerHit:positive,threshold:number.positive(),consume:positive}).strict(),onThreshold:relicSpellSchema,maxDepth:positive.optional()}).strict(),
 z.object({kind:z.literal("grantTemporaryShield"),amount:eventAmount,durationSeconds:positive,cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("grantElementalShield"),element:choice(vocabulary.elements),amount:eventAmount,durationSeconds:positive,cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("gainResourceFromEvent"),resource:path,amount:eventAmount,cooldown:positiveRanks}).strict(),
 z.object({kind:z.literal("accumulateEvent"),event:choice(vocabulary.eventAmounts),threshold:amount,onThreshold:relicSpellSchema,cooldown:positiveRanks,maxDepth:positive.optional()}).strict(),
 z.object({kind:z.literal("modifyProjectiles"),returning:z.object({percentages:ranks,maxTravelSeconds:number.positive()}).strict()}).strict(),
 z.object({kind:z.literal("sequence"),steps:z.array(z.object({id:path,rules:rule.optional(),mechanic}).strict()).min(1).max(8)}).strict(),
]));
/** Action and condition parameters are different schemas; they never merge. */
const relicCondition = z.discriminatedUnion("type",[
 z.object({type:z.literal("rule"),parameters:z.object({rule}).strict()}).strict(),
 z.object({type:z.literal("always"),parameters:z.object({}).strict()}).strict(),
 z.object({type:z.literal("statComparison"),parameters:z.object({stat:path,operator:z.enum(NUMERIC_COMPARISON_OPERATORS),number}).strict()}).strict(),
 z.object({type:z.literal("statIsLessThanNumber"),parameters:z.object({stat:path,number}).strict()}).strict(),
 z.object({type:z.literal("counterModulo"),parameters:z.object({counter:path,divisor:number.int().positive(),remainder:number.optional()}).strict()}).strict(),
 z.object({type:z.literal("spellProjectileSpeedBelowMoveSpeedRatio"),parameters:z.object({speedRatio:positive.optional()}).strict()}).strict(),
 z.object({type:z.literal("spellProjectileSpeedBelowMoveSpeedFormula"),parameters:z.object({speedScale:positive.optional(),moveSpeedPower:positive.optional(),percentages:positiveRanks}).strict()}).strict(),
]);
const parameters = z.object({
 healingMode:z.enum(["increase","absorb"]).optional(),stat:path.optional(),statGiven:path.optional(),statBased:path.optional(),stackId:path.optional(),stackRelicId:path.optional(),operation:z.enum(["multiply","perMissingStatStep"]).optional(),operationParameter:z.union([number,path]).optional(),spellTarget:z.enum(["allSpells","lastSpellUsed","specificSpell","spellSlot"]).optional(),spell:path.optional(),spellSlot:number.int().min(1).max(5).optional(),step:number.positive().optional(),amountMode:z.enum(["milliseconds","baseCooldownPercent"]).optional(),
}).strict();
const effect = z.object({ trigger:choice(vocabulary.triggers),act:choice(vocabulary.acts),periodicIntervalSeconds:positiveRanks.optional(),periodicIntervalPolicy:z.enum(["affected","fixed"]).optional(),internalCooldownSeconds:positiveRanks.optional(),internalCooldownPolicy:z.enum(["affected","fixed"]).optional(),condition:relicCondition.optional(),parameters,values:ranks,amount:ruleValue.optional(),
 spell:relicSpellSchema.optional(),rules:rule.optional(),mechanic:mechanic.optional(),
 hitDamage:z.object({id:path,appliesTo:z.enum(["auto-attack","spell","any"]),element:choice(vocabulary.elements),damageType:z.enum(["normal","true"]),formula:ruleValue,rules:rule.optional(),counter:z.object({key:path,scope:z.enum(["sameTarget","anyTarget"]),divisor:number.int().positive(),remainder:number.optional()}).strict().optional(),valueUnit:z.enum(["percent","flat"]).optional(),amountDescription:text.optional()}).strict().optional(),
 conditionalBonuses:z.array(z.object({condition:relicCondition,values:ranks}).strict()).max(64).optional(),meta:z.record(z.string(),z.unknown()).optional(),
}).strict().superRefine((v,ctx)=>{
 if((v.periodicIntervalSeconds || v.periodicIntervalPolicy) && v.trigger!=="periodically")ctx.addIssue({code:"custom",path:["periodicIntervalSeconds"],message:"A periodic interval belongs only to the periodically trigger."});
 if(v.periodicIntervalPolicy && !v.periodicIntervalSeconds)ctx.addIssue({code:"custom",path:["periodicIntervalPolicy"],message:"Choose an interval before setting its modifier policy."});
 if(v.periodicIntervalSeconds && !["gainFlatAmountStat","reduceCooldown"].includes(v.act))ctx.addIssue({code:"custom",path:["periodicIntervalSeconds"],message:"Ranked trigger intervals currently execute periodic resource gains or cooldown-reduction actions. Spell casts use spell.cooldown; live modifiers and auras own their existing refresh/pulse timing."});
 if(v.periodicIntervalSeconds && v.act==="gainFlatAmountStat" && !resourceGainStat(v.parameters.stat))ctx.addIssue({code:"custom",path:["parameters","stat"],message:"A timed periodic gain action must restore HP, mana, shield, or spell shields."});
 if(v.internalCooldownPolicy && !v.internalCooldownSeconds)ctx.addIssue({code:"custom",path:["internalCooldownPolicy"],message:"Choose an internal cooldown before setting its modifier policy."});
 const repeatableEvent = (isCompletedBattleTrigger(v.trigger) && v.trigger!=="onDeath") || ["onAutoAttack","onDash","onIncomingHit"].includes(v.trigger);
 if(v.internalCooldownSeconds && !repeatableEvent)ctx.addIssue({code:"custom",path:["internalCooldownSeconds"],message:"Effect internal cooldowns require a repeatable committed event, not lifecycle, periodic, or finalized-death triggers."});
 if(v.internalCooldownSeconds && ["castSpell","addHitDamageMark"].includes(v.act))ctx.addIssue({code:"custom",path:["internalCooldownSeconds"],message:"This action owns its own timing; do not add a second effect cooldown."});
  if(v.spell?.aura?.persistent&&(v.trigger!=="periodically"||v.condition&&v.condition.type!=="always"||v.rules))ctx.addIssue({code:"custom",path:["spell","aura","persistent"],message:"Intrinsic auras require an unconditional periodically / castSpell owner effect"});
 if(v.condition?.type==="rule") {
  const live = v.trigger==="periodically" && (["addFlatStat","giveStatsBasedOnStat","gainFlatAmountStat","reduceCooldown","castSpell"].includes(v.act) || (v.act==="structured" && ["gainResourceByFormula","grantInvulnerability","maintainStatFormula","modifyEnemyReward"].includes(v.mechanic?.kind??"")));
  const stack = v.act==="giveStatsBasedOnStack" || v.act==="grantStacks" || v.act==="modifyHealingBasedOnStack";
  const completed = isCompletedBattleTrigger(v.trigger) && ["gainFlatAmountStat","reduceCooldown","castSpell","structured"].includes(v.act);
  const legacy = ["onAutoAttack","onDodge","onIncomingHit","onDash"].includes(v.trigger);
  const marked = v.act==="addHitDamageMark" && ["onAutoAttack","onSpellCast"].includes(v.trigger);
  const rescue = v.trigger==="onBeforeDeath" && v.act==="structured" && v.mechanic?.kind==="preventDeath";
  if(!(live || stack || completed || legacy || marked || rescue))ctx.addIssue({code:"custom",path:["condition"],message:"This new rule condition requires a real condition reader. Use periodic tracked modifiers rather than conditional one-time equip writes; lifecycle cleanup must remain unconditional."});
 }
 if(v.conditionalBonuses?.some(b=>b.condition.type==="rule") && v.act!=="giveStatsBasedOnStat")ctx.addIssue({code:"custom",path:["conditionalBonuses"],message:"Rule conditional bonuses are consumed by giveStatsBasedOnStat; use a separate gated effect for other acts"});
 const needed = v.act === "castSpell" ? "spell" : v.act === "structured" ? "mechanic" : v.act === "addHitDamageMark" ? "hitDamage" : null;
 if(needed && !v[needed]) ctx.addIssue({code:"custom",path:[needed],message:`${v.act} requires ${needed}`});
 if(["addFlatStat","gainFlatAmountStat"].includes(v.act) && !v.parameters.stat && !v.parameters.statGiven)ctx.addIssue({code:"custom",path:["parameters","stat"],message:"A stat path is required"});
 if(v.act === "reduceCooldown" && v.parameters.spellTarget === "spellSlot" && v.parameters.spellSlot === undefined)ctx.addIssue({code:"custom",path:["parameters","spellSlot"],message:"Select a spell slot from 1 to 5."});
 if(v.act === "giveStatsBasedOnStat" && v.parameters.statBased==="constant")ctx.addIssue({code:"custom",path:["parameters","statBased"],message:"Fixed values use addFlatStat, not percentage-of-constant math. Use Migrate legacy JSON for old definitions."});
 if(v.act === "giveStatsBasedOnStat" && (!v.parameters.statGiven || !v.parameters.statBased))ctx.addIssue({code:"custom",path:["parameters"],message:"Stat-based bonuses need statGiven and statBased"});
 if(["onDamageTaken","onHpLost","onManaOffered","onManaGained","onManaRegenerated","onManaGainedNonRegen","onDamageAbsorbed","onDamageReduced"].includes(v.trigger) && !["addFlatStat","gainFlatAmountStat","reduceCooldown","giveStatsBasedOnStack","grantStacks","castSpell","structured"].includes(v.act))ctx.addIssue({code:"custom",path:["act"],message:"This completed receipt dispatches direct stat/resource changes, cooldown reductions, stack effects/grants, queued spells, or structured mechanics."});
 if(v.mechanic?.kind==="firstHitDodge" && !(v.act==="structured" && v.trigger==="onIncomingHit"))ctx.addIssue({code:"custom",path:["mechanic"],message:"First-hit dodge requires structured/onIncomingHit"});
 if(v.mechanic?.kind==="maintainStatFormula" && !(v.act==="structured" && v.trigger==="periodically"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Maintained stat formulas require structured/periodically"});
 if(v.mechanic?.kind==="modifyEnemyReward" && !(v.act==="structured" && v.trigger==="periodically"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Reward modifiers are passive structured/periodically predicates read at death, not periodic payouts"});
 if(v.mechanic?.kind==="spreadDamageStatus" && !(v.act==="structured" && v.trigger==="onKill"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Spread reads the killed target’s saved status through onKill"});
 if(v.mechanic?.kind==="armAutoChain" && !(v.act==="structured" && v.trigger==="onDodge"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Chain charges currently use completed onDodge"});
 if(v.mechanic && ["grantTimedBuff","applyDamageStatus","castFormulaSpell","gainRoomReward"].includes(v.mechanic.kind) && !(v.act==="structured" && isCompletedBattleTrigger(v.trigger)))ctx.addIssue({code:"custom",path:["mechanic"],message:"This action requires a completed battle event"});
 if(v.mechanic?.kind==="maintainStatFormula" && (v.mechanic.stat.split(".").some((k:string)=>k.startsWith("current")) || JSON.stringify(v.mechanic.amount).includes(`"path":"${v.mechanic.stat}"`)))ctx.addIssue({code:"custom",path:["mechanic"],message:"Maintained bonuses cannot write current resources or directly read their destination"});
 if(["grantTimedBuff","grantAlliesTimedBuff"].includes(v.mechanic?.kind ?? "") && (new Set(v.mechanic.stats.map((s:any)=>s.stat)).size!==v.mechanic.stats.length || v.mechanic.stats.some((s:any)=>s.stat.split(".").some((k:string)=>k.startsWith("current")))))ctx.addIssue({code:"custom",path:["mechanic"],message:"Buff stats must be unique reversible destinations, not current resource pools"});
 if(v.mechanic?.kind==="gainResourceByFormula" && (v.act!=="structured" || !isFormulaResourceTrigger(v.trigger)))ctx.addIssue({code:"custom",path:["mechanic"],message:"Formula resource gains require structured and a completed battle event, performed auto attack or periodic pulse; not lifecycle/interception"});
 if(v.trigger==="onDeath" && !(v.act==="structured" && ["grantAlliesResource","grantAlliesTimedBuff","curseKiller","sequence"].includes(v.mechanic?.kind ?? "")))ctx.addIssue({code:"custom",path:["act"],message:"Finalized death supports only immediate ally resource grants, ally buffs, a killer curse, or a sequence made only of those actions; normal dead-caster casts are not executed"});
 if(v.mechanic && ["grantAlliesResource","consumeStacksAndCast"].includes(v.mechanic.kind) && !(v.act==="structured" && isCompletedBattleTrigger(v.trigger)))ctx.addIssue({code:"custom",path:["mechanic"],message:"Recipient grants and stack-consuming spells need a completed event"});
 if(v.mechanic?.kind==="consumeStacksAndCast" && (v.mechanic.spell.type!=="projectile" || v.mechanic.spell.damageClass==="secondary"))ctx.addIssue({code:"custom",path:["mechanic","spell"],message:"Stack-bank release currently executes a primary projectile spell; its base damage is the consumed bank"});
 if(v.trigger==="onBeforeDeath" && !(v.act==="structured" && v.mechanic?.kind==="preventDeath"))ctx.addIssue({code:"custom",path:["act"],message:"Before-death is an exclusive rescue phase; only structured/preventDeath is implemented"});
 if(v.mechanic?.kind==="preventDeath" && !(v.act==="structured" && v.trigger==="onBeforeDeath"))ctx.addIssue({code:"custom",path:["mechanic"],message:"preventDeath requires structured/onBeforeDeath"});
 if(v.mechanic?.kind==="grantAlliesTimedBuff" && !(v.act==="structured" && v.trigger==="onDeath"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Ally death buffs require structured/onDeath"});
 if(v.mechanic?.kind==="curseKiller" && !(v.act==="structured" && v.trigger==="onDeath"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Killer curses require structured/onDeath"});
 if(v.mechanic?.kind==="sequence"){
  const allowedOnDeath=["grantAlliesResource","grantAlliesTimedBuff","curseKiller"];
  const inspect=(mechanic:any,depth=1):string|undefined=>{
   if(depth>4)return "Structured sequences support at most four nested levels";
   if(mechanic?.kind!=="sequence"){
    const kind=mechanic?.kind;
    if(v.trigger==="onDeath" && !allowedOnDeath.includes(kind))return "On-death sequences may contain only immediate ally grants, ally buffs, or killer curses";
    if(kind==="firstHitDodge")return "firstHitDodge requires the standalone onIncomingHit structured path";
    if(["maintainStatFormula","modifyEnemyReward"].includes(kind))return `${kind} requires the standalone periodically structured path`;
    if(kind==="preventDeath")return "preventDeath requires the standalone onBeforeDeath structured path";
    if(["grantTimedBuff","grantAlliesTimedBuff"].includes(kind) && (new Set(mechanic.stats.map((s:any)=>s.stat)).size!==mechanic.stats.length || mechanic.stats.some((s:any)=>s.stat.split(".").some((key:string)=>key.startsWith("current")))))return "Buff stats must be unique reversible destinations, not current resource pools";
    if(kind==="maintainStatFormula" && (mechanic.stat.split(".").some((key:string)=>key.startsWith("current")) || JSON.stringify(mechanic.amount).includes(`\"path\":\"${mechanic.stat}\"`)))return "Maintained bonuses cannot write current resources or directly read their destination";
    if(kind==="spreadDamageStatus" && v.trigger!=="onKill")return "spreadDamageStatus requires onKill";
    if(kind==="armAutoChain" && v.trigger!=="onDodge")return "armAutoChain requires onDodge";
    if(["grantTimedBuff","applyDamageStatus","castFormulaSpell","gainRoomReward","grantAlliesResource","consumeStacksAndCast"].includes(kind) && !isCompletedBattleTrigger(v.trigger))return `${kind} requires a completed battle event`;
    if(kind==="gainResourceByFormula" && !isFormulaResourceTrigger(v.trigger))return "gainResourceByFormula requires a completed battle event, performed auto attack, or periodic pulse";
    if(kind==="grantInvulnerability" && !(isCompletedBattleTrigger(v.trigger) || v.trigger==="periodically"))return "grantInvulnerability requires a completed event or periodic pulse";
    if(kind==="refundManaCost" && v.trigger!=="onSuccessfulSpellCast")return "refundManaCost requires onSuccessfulSpellCast";
    if(kind==="consumeStacksAndCast" && (mechanic.spell.type!=="projectile" || mechanic.spell.damageClass==="secondary"))return "Stack-bank release currently executes a primary projectile spell";
    if(v.trigger==="onSuccessfulSpellCast" && !["grantTimedBuff","castFormulaSpell","grantInvulnerability","refundManaCost","gainResource","gainResourceByFormula","gainResourceFromEvent","grantTemporaryShield","grantElementalShield","accumulateEvent"].includes(kind))return "This successful-cast sequence step does not have the required projectile volley, hit, or resolved-damage context";
    return undefined;
   }
   for(const step of mechanic.steps??[]){
    const issue=inspect(step.mechanic,depth+1);if(issue)return issue;
   }
  };
  const issue=inspect(v.mechanic);if(issue)ctx.addIssue({code:"custom",path:["mechanic"],message:issue});
 }
 if(v.mechanic?.kind==="grantInvulnerability" && !(v.act==="structured" && (isCompletedBattleTrigger(v.trigger) || v.trigger==="periodically")))ctx.addIssue({code:"custom",path:["mechanic"],message:"Invulnerability requires a completed event or simulation periodic pulse"});
 if(v.mechanic?.kind==="refundManaCost" && (v.act!=="structured" || v.trigger!=="onSuccessfulSpellCast"))ctx.addIssue({code:"custom",path:["mechanic"],message:"Mana-cost refunds require structured/onSuccessfulSpellCast; projectile volleys, hits and aura pulses do not own a payment receipt"});
 if(v.trigger==="onSuccessfulSpellCast" && !["gainFlatAmountStat","reduceCooldown","giveStatsBasedOnStack","grantStacks","castSpell","structured"].includes(v.act))ctx.addIssue({code:"custom",path:["act"],message:"Successful casts dispatch direct gains/cooldown reductions, stack effects/grants, queued spells, or structured mechanics."});
 if(v.trigger==="onSuccessfulSpellCast" && v.mechanic && !["grantTimedBuff","castFormulaSpell","grantInvulnerability","refundManaCost","gainResource","gainResourceByFormula","gainResourceFromEvent","grantTemporaryShield","grantElementalShield","accumulateEvent"].includes(v.mechanic.kind))ctx.addIssue({code:"custom",path:["mechanic"],message:"This successful-cast route does not provide a projectile volley, hit or resolved damage"});
 if(v.act==="structured" && v.mechanic?.kind==="gainResourceFromEvent" && !["health","mana","shield","spellShields",...vocabulary.elements.map(e=>`absorbedPower:${e}`)].includes(v.mechanic.resource))ctx.addIssue({code:"custom",path:["mechanic","resource"],message:"Use health, mana, shield, spellShields or absorbedPower:<element>"});
 if(v.act==="grantStacks" && (!v.parameters.stackId || !v.parameters.stackRelicId || !vocabulary.stackBasedResourceTriggers.includes(v.trigger) || v.values.some(n=>n<0 || !Number.isInteger(n))))ctx.addIssue({code:"custom",path:["parameters"],message:"Stack grants require a recipient stackRelicId and stackId, a supported completed-event trigger and nonnegative integer counts"});
 if(v.act==="modifyHealingBasedOnStack"){
  if(v.trigger!=="onHealingAttempt" || !v.parameters.stackId || !v.parameters.healingMode)ctx.addIssue({code:"custom",path:["parameters"],message:"Healing stack modifiers require onHealingAttempt, stackId and healingMode; runtime hook executes before HP restoration"});
  if(v.values.some(n=>n<0))ctx.addIssue({code:"custom",path:["values"],message:"Use nonnegative percent per stack and an explicit increase/absorb mode"});
 }
 if(v.act==="giveStatsBasedOnStack"){
  const issue=(key:string,message:string)=>ctx.addIssue({code:"custom",path:[key],message});
  if(!v.parameters.stackId || !v.parameters.statGiven || v.parameters.operation!=="multiply")issue("parameters","Stack-based effects require stackId, statGiven and operation:multiply; values are literal units per completed stack");
  if(v.parameters.stat || v.parameters.statBased || v.parameters.operationParameter!==undefined || v.parameters.step!==undefined || v.parameters.spell || v.parameters.spellTarget || v.parameters.spellSlot !== undefined || v.parameters.amountMode)issue("parameters","These parameters are not used by the stack-based action");
  if(v.conditionalBonuses?.length)issue("conditionalBonuses","Use independent stack-based effects with their own conditions; conditionalBonuses are not supported by this act");
  if(v.trigger==="onEquipe"){
   if(!vocabulary.statPaths.includes(v.parameters.statGiven ?? "") || (v.parameters.statGiven ?? "").split(".").some(k=>k.startsWith("current")))issue("parameters","Equip stack bonuses require a reversible numeric stat, not a current resource pool");
  }else{
   if(!vocabulary.stackBasedResourceTriggers.includes(v.trigger))issue("trigger","Use onEquipe for live owned stats, or a supported completed-event resource trigger");
   if(!vocabulary.stackBasedResourceStats.includes(v.parameters.statGiven ?? ""))issue("parameters","Event stack effects restore currentHp/currentMana/currentShield/currentSpellShields, never unowned permanent stats");
   if(v.values.some(value=>value<0))issue("values","Resource multipliers must be nonnegative");
  }
  if(v.condition?.type.startsWith("spellProjectileSpeed") && !(DEFENDER_BATTLE_TRIGGERS as readonly string[]).includes(v.trigger))issue("condition","Projectile-speed conditions require a completed defender hit");
 }

});
/** Stack definitions are immutable; saved counters are deliberately not accepted here. */
const stackInt = number.int().min(0).max(1_000_000);
const stackRank = z.union([stackInt,z.array(stackInt).min(1).max(100)]);
const positiveStackRank = z.union([stackInt.min(1),z.array(stackInt.min(1)).min(1).max(100)]);
const durationRank = z.union([number.positive().max(86400),z.array(number.positive().max(86400)).min(1).max(100)]);
const stackReward = z.discriminatedUnion("kind",[
 z.object({id:path,kind:z.literal("stat"),stat:path,values:ranks,maxGranted:z.union([positive.max(1_000_000),z.array(positive.max(1_000_000)).min(1).max(100)]).optional()}).strict(),
 z.object({id:path,kind:z.literal("resource"),resource:z.enum(["health","mana"]),amount}).strict(),
 z.object({id:path,kind:z.literal("temporaryShield"),amount,durationSeconds:durationRank}).strict(),
 z.object({id:path,kind:z.literal("spell"),spell:relicSpellSchema}).strict(),
]);
const stackResetRule: z.ZodType<any> = z.lazy(()=>z.union([
 z.object({event:choice(vocabulary.stackEvents),rules:rule.optional()}).strict(),
 z.object({idle:z.object({event:choice(vocabulary.stackEvents),seconds:number.positive().max(86400),rules:rule.optional()}).strict()}).strict(),
 z.object({rules:rule}).strict(),z.object({all:z.array(stackResetRule).min(1).max(16)}).strict(),z.object({any:z.array(stackResetRule).min(1).max(16)}).strict(),
]));
const objectiveSchema=z.object({metric:z.enum(["count","amount","elapsed"]),amount:ruleValue.optional(),windowSeconds:number.positive().max(86400).optional(),perTarget:z.boolean().optional(),retainExtraProgress:z.boolean(),progressBarLimit:number.int().max(1_000_000).refine(n=>n===-1 || n>=1,"Use -1 or a positive completion limit"),resetWhen:stackResetRule.optional()}).strict();
const stackTrack = z.object({
 objective:objectiveSchema.optional(),
 enabled:z.boolean(),stackNameOrID:path,name:text.optional(),stacksNeedForObjectiv:positiveStackRank,maxStacks:positiveStackRank,stacksPerTrigger:stackRank,
 currentStackScope:z.enum(["relic","room","run"]),stackResetCondition:choice(vocabulary.stackResets),timerResetSeconds:durationRank.optional(),
 stackRewardMode:choice(vocabulary.stackRewardModes),stackOverflowMode:choice(vocabulary.stackOverflowModes),stackConsumeMode:z.enum(["threshold","reset"]).optional(),
 rewardResetCondition:z.enum(["room_start","run_start","never"]),maxRewards:positiveStackRank,
 completedStack:z.object({id:path,name:text.optional(),maxStacks:positiveStackRank,stacksPerObjective:positiveStackRank.optional()}).strict().optional(),
 generators:z.array(z.object({event:choice(vocabulary.stackEvents),stacksPerTrigger:stackRank.optional(),condition:relicCondition.optional(),rules:rule.optional()}).strict()).min(1).max(16),
 rewardPerObjective:z.array(stackReward).max(16),
}).strict().superRefine((t,ctx)=>{
 const issue=(path:string,message:string)=>ctx.addIssue({code:"custom",path:[path],message});
 if(t.objective){
  if(!t.completedStack)issue("completedStack","Local objectives deposit identified stacks; add a completedStack definition");
  if(t.rewardPerObjective.length || t.stackRewardMode!=="repeat")issue("objective","Local objectives use repeat mode and no direct reward bundle; effects read the stack pool separately");
  if(t.objective.metric==="amount" && t.objective.amount===undefined)issue("objective","Amount objectives require an explicit event amount expression");
  if(t.objective.metric!=="amount" && t.objective.amount!==undefined)issue("objective","Only amount objectives read an amount expression");
  if(t.objective.metric==="elapsed" && (t.objective.perTarget || t.objective.windowSeconds))issue("objective","Elapsed objectives use one local timer, not target/window event samples");
  if(t.stackResetCondition==="timer")issue("stackResetCondition","Use resetWhen idle/event predicates or windowSeconds with local objectives, not legacy periodic reset");
 }
 if(!t.completedStack && !t.rewardPerObjective.length)issue("rewardPerObjective","An objective must create completed stacks or offer at least one reward");
 if(t.completedStack && t.stackRewardMode==="continuous")issue("completedStack","Completed banks require once/repeat objectives, not continuous held-progress units");
 const at=(v:number|number[],i:number)=>Array.isArray(v)?v[Math.min(i,v.length-1)]:v;
 for(let i=0;i<100;i++)if(at(t.maxStacks,i)<at(t.stacksNeedForObjectiv,i)){issue("maxStacks","Must hold at least one objective at every rank");break;}
 if(t.stackResetCondition==="timer" && !t.timerResetSeconds)issue("timerResetSeconds","Timer resets need a positive active-combat duration");
 if(t.stackResetCondition!=="timer" && t.timerResetSeconds!==undefined)issue("timerResetSeconds","This field is used only by timer resets");
 if(t.currentStackScope==="room" && t.stackResetCondition!=="room_start")issue("stackResetCondition","Room-scoped stacks reset at room start; use relic scope for timers/never");
 if(t.currentStackScope==="run" && !["run_start","room_start"].includes(t.stackResetCondition))issue("stackResetCondition","Run-scoped stacks reset no later than run start; use relic scope for timers/never");
 if(t.stackRewardMode==="continuous" && t.rewardPerObjective.some(reward=>reward.kind!=="stat"))issue("rewardPerObjective","Continuous rewards are reversible owned stat modifiers only; consumable rewards use once/repeat");
 if(t.stackRewardMode==="continuous" && t.stackOverflowMode!=="discard_excess")issue("stackOverflowMode","Continuous stacks clamp to maxStacks without consumption; use discard_excess");
 if(t.generators.some(g=>g.event==="onRoomCompleted") && t.rewardPerObjective.some(reward=>!["stat","resource"].includes(reward.kind)))issue("rewardPerObjective","Room-completion rewards must be stats or health/mana; combat spell queues and temporary shields do not persist room transitions");
 for(const g of t.generators)if(g.condition?.type.startsWith("spellProjectileSpeed") && !(DEFENDER_BATTLE_TRIGGERS as readonly string[]).includes(g.event))issue("generators","Projectile-speed conditions require a completed defender-hit event");
 if(new Set(t.rewardPerObjective.map(reward=>reward.id)).size!==t.rewardPerObjective.length)issue("rewardPerObjective","Reward IDs must be unique within a track");
 for(const reward of t.rewardPerObjective)if(reward.kind==="stat" && !vocabulary.statPaths.includes(reward.stat))issue("rewardPerObjective","Owned rewards require a concrete numeric stat path, not a computed read-only alias");
 for(const reward of t.rewardPerObjective)if(reward.kind==="stat" && reward.stat.split(".").some((k:string)=>k.startsWith("current")))issue("rewardPerObjective","Current pools are consumable resources, not reversible stat bonuses");
 if(t.stackRewardMode==="continuous" && t.rewardResetCondition!=="run_start")issue("rewardResetCondition","Continuous bonuses follow current stacks, not an earned-reward window; use run_start");
 if(t.stackRewardMode==="continuous" && t.stackConsumeMode)issue("stackConsumeMode","Continuous stacks are never consumed; remove this ignored field");
});
const relic = z.object({id:z.string().regex(/^[a-zA-Z0-9_-]+$/).max(128),name:text.min(1),description:text,tags:z.array(z.string().min(1).max(80)).max(64),tier:choice(vocabulary.tiers),type:choice(vocabulary.types),
 image:z.string().max(512).refine(v=>v.startsWith("/") && !v.startsWith("//") && !v.includes(".."),"Use a local /relics/... image path").optional(),dropRestricted:z.boolean().optional(),maxLevel:number.int().min(1).max(100).optional(),effects:z.array(effect).max(64),stacking:z.array(stackTrack).max(16).optional(),
 statLabel:text.optional(),upgradeName:text.optional(),bodyLevelRequired:number.int().min(1).optional(),levelValues:ranks.optional(),
}).strict();
export type EditorIssue = {path:string;message:string};
export function validateRelicDefinition(value: unknown, baseline?: Record<string,any>): EditorIssue[] {
 const errors:EditorIssue[]=[];
 const walk=(node:unknown,where:string,depth:number):void=>{
  if(depth>40){errors.push({path:where,message:"Maximum nesting depth is 40"});return;}
  if(node && typeof node === "object")for(const [key,child] of Object.entries(node)){
   if(["__proto__","constructor","prototype"].includes(key))errors.push({path:`${where}.${key}`,message:"Unsafe object key"});
   walk(child,`${where}.${key}`,depth+1);
  }
 };
 walk(value,"relic",0);if(errors.length)return errors;
 try {
  value=normalizeRelicDefinition(value);
  if(baseline)baseline=normalizeRelicDefinition(baseline);
 } catch(error) {return [{path:"relic.authoring",message:error instanceof Error?error.message:String(error)}];}
 const result=relic.safeParse(value);
 if(!result.success)return result.error.issues.map(issue=>({path:`relic.${issue.path.join(".")}`,message:issue.message}));
 const v=result.data;
 if(new Set((v.stacking??[]).map(t=>t.stackNameOrID)).size!==(v.stacking??[]).length)errors.push({path:"relic.stacking",message:"Stack IDs must be unique within this relic"});
 const bankIds=(v.stacking??[]).flatMap(t=>t.completedStack?[t.completedStack.id]:[]);
 v.effects.forEach((e,index)=>{if(e.mechanic?.kind!=="consumeStacksAndCast")return;
  const id=e.mechanic.stackId;
  if((v.stacking??[]).filter(t=>t.enabled && t.completedStack?.id===id).length!==1)
   errors.push({path:`relic.effects.${index}.mechanic.stackId`,message:"Consumption needs exactly one enabled bank on this same relic; other contributors are never consumed"});
 });
 if(new Set(bankIds).size!==bankIds.length)errors.push({path:"relic.stacking",message:"Completed stack IDs must be unique within their owning relic; display names may repeat"});
 v.effects.forEach((e,index)=>{if(e.act!=="giveStatsBasedOnStack")return;
  if(e.parameters.stackRelicId===v.id && !bankIds.includes(e.parameters.stackId ?? ""))errors.push({path:`relic.effects.${index}.parameters.stackId`,message:"Explicit contributor must define this stackId; omitted owner reads the creature-wide pool"});
 });
 if(baseline){
  if(v.id!==baseline.id)errors.push({path:"relic.id",message:"IDs are stable save references; they cannot be renamed"});
  if(v.type!==baseline.type)errors.push({path:"relic.type",message:"Type changes require updating catalog/progression registration in source"});
  if(["soul","tree"].includes(v.type) && v.maxLevel!==baseline.maxLevel)errors.push({path:"relic.maxLevel",message:"Tree caps belong to progression layout; keep the existing cap"});
  if(["soul","tree"].includes(v.type)){
   const cap=(item:Record<string,any>)=>{
    const countRanks=(node:unknown):number=>Array.isArray(node)?(node.length && node.every(n=>typeof n==="number")?node.length:Math.max(0,...node.map(countRanks))):node && typeof node==="object"?Math.max(0,...Object.values(node).map(countRanks)):0;
    const available=Math.max(1,countRanks(item.stacking),...item.effects.map((e:any)=>Math.max(e.values.length,e.spell?.cooldown?.length ?? 0,e.condition?.parameters.percentages?.length ?? 0)));
    return Math.max(1,Math.min(available,item.maxLevel ?? available));
   };
   if(cap(v)!==cap(baseline))errors.push({path:"relic.effects",message:"Keep the existing tree rank capacity; removing all longer arrays can shrink the runtime cap"});
  }
  if(v.type==="tree" && !v.effects.length)errors.push({path:"relic.effects",message:"Body nodes need at least one effect for their displayed ranks"});
  if(v.type==="tree" && (!v.levelValues || !v.statLabel || !v.upgradeName || !v.bodyLevelRequired))errors.push({path:"relic",message:"Body relics require their body UI metadata"});
 }
 const semanticWalk=(node:unknown,where:string,act=""):void=>{
  if(!node || typeof node!=="object")return;
  if("act" in node && typeof (node as Record<string,unknown>).act==="string")act=(node as Record<string,string>).act;
  for(const [key,child] of Object.entries(node)){
   const location=`${where}.${key}`;
   if(key==="stat" && where.endsWith(".damage.threshold.of") && ["ownerMaxHp","targetMaxHp"].includes(String(child)))continue;
   if(typeof child === "string" && ["stat","statGiven","statBased"].includes(key)){
    const accepted=key==="statGiven"?vocabulary.statPaths:key==="statBased"?vocabulary.statSources:vocabulary.statPaths.concat(["currentHpPercentage","currentManaPercentage","totalBonusFlatDamage"]);
    const resourceAlias=key==="stat" && act==="gainFlatAmountStat" && !where.toLowerCase().includes("condition") && vocabulary.resourceStatAliases.includes(child);
    const stackRead=child.startsWith("stacks.") && child.length>7 && (key==="statBased" || (key==="stat" && ("percentages" in node || (where.includes(".spell.") && where.toLowerCase().includes("condition")))));
    if(!accepted.includes(child) && !resourceAlias && !stackRead)errors.push({path:location,message:"Unknown stat path; register numeric stats or use stacks.<ID> in a supported read-only formula"});
   }
   if(key!=="meta")semanticWalk(child,location,act);
  }
 };
 semanticWalk(value,"relic");
 if(v.type === "tree" && v.levelValues && v.effects[0] && JSON.stringify(v.levelValues)!==JSON.stringify(v.effects[0].values))errors.push({path:"relic.levelValues",message:"Body display ranks must match first effect values; use Sync body display ranks"});
 return errors;
}
