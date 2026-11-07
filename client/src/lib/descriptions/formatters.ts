import type { DamageAmountSelector, DamagePredicate, DamageMetric, DamageSelection } from "@shared/relicDamageConditions";
import { NUMERIC_COMPARISON_SYMBOLS } from "@shared/relicBattleCapabilities";
import damageConfig from "@/config/damage.json";
import type { CreatureStats, ElementStats } from "@/lib/creature";
import type { CombatRule, RuleValue } from "@/lib/combatRules";
import type { SpellAmount } from "@/lib/relicSpellTypes";

/** A rank is an index, never inferred by searching repeated primary values. */
export type RankValueToken = { id: number; values: string[]; activeIndex?: number };
export type DescriptionContext = {
  level?: number; maxLevel?: number; value?: number | "X"; markValues?: number[];
  rankMode?: "selected" | "inline";
  /** Per-description presentation tokens; never written to the game's JSON. */
  rankTokens?: RankValueToken[];
};
export type StatPresentation = { label: string; unit: string; icon: string; className: string };
export function humanize(text: string) { return text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " "); }
export function numberText(value: number) { return Number.isFinite(value) ? String(Number(value.toPrecision(10))) : "invalid numeric value"; }
export function normalizeDescriptionContext(input?: DescriptionContext | number | "X"): DescriptionContext {
  const context: DescriptionContext = typeof input === "object" ? { ...input } : input === undefined ? {} : { value: input };
  if (context.level !== undefined) context.level = Number.isFinite(context.level) ? Math.max(1, Math.floor(context.level)) : undefined;
  if (context.maxLevel !== undefined) context.maxLevel = Number.isFinite(context.maxLevel) ? Math.max(1, Math.floor(context.maxLevel)) : undefined;
  if (context.level !== undefined && context.maxLevel !== undefined) context.level = Math.min(context.level, context.maxLevel);
  return context;
}
export function formatLevels(values: readonly number[] | undefined, context: DescriptionContext = {}, unit = "", transform = (n: number) => n): string {
  const list = Array.isArray(values) && values.length ? values : [0];
  if (context.rankMode === "inline") {
    const cap=context.maxLevel ?? list.length;
    const texts=Array.from({length:cap},(_,index)=>`${numberText(transform(list[Math.min(index,list.length-1)]))}${unit}`);
    if (!context.rankTokens) return `[${texts.join(",")}]`;
    const id=context.rankTokens.length;
    context.rankTokens.push({id,values:texts,activeIndex:context.level === undefined?undefined:Math.min(cap-1,context.level-1)});
    return `\uE000R${id}\uE001`;
  }
  if (context.level !== undefined) return `${numberText(transform(list[Math.min(list.length - 1, context.level - 1)]))}${unit}`;
  const visible = context.maxLevel ? list.slice(0, context.maxLevel) : list;
  const texts = visible.map(n => `${numberText(transform(n))}${unit}`);
  return texts.every(t => t === texts[0]) ? texts[0] : `[${texts.join(", ")}]`;
}
/** Plain-text callers never receive internal presentation markers. */
export function plainDescriptionText(text: string, tokens: readonly RankValueToken[] = []): string {
  return text.replace(/\uE000R(\d+)\uE001/g,(match,index:string)=>{
    const token=tokens[Number(index)];
    return token?`[${token.values.join(",")}]`:match;
  });
}
export function formatPrimary(values: number[], context: DescriptionContext, unit = "", transform = (n: number) => n) {
  return context.value !== undefined ? `${context.value === "X" ? "X" : numberText(transform(context.value))}${unit}` : formatLevels(values, context, unit, transform);
}

/** Exhaustive unit maps: adding a stat to the runtime schema requires a decision here. */
const creatureUnits: Record<Exclude<keyof CreatureStats, "elements">, string> = {
  increasedThermalShatterDamage:"%",
  increasedFrozenShatterDamage:"%",
  avoidAilmentChance:"%",
  avoidChillChance:"%",
  avoidFreezeChance:"%",
  avoidShockChance:"%",
  avoidBurnChance:"%",
  reducedAilmentEffect:"%",
  reducedChillEffect:"%",
  reducedFreezeEffect:"%",
  freezeImmune:"",
  chillImmune:"",

  increasedDotDuration:"%", increasedDotTickSpeed:"%",
  increasedProjectileSpellDamage:"%",
  increasedProjectileSpellSpeed:"%",
  projectileSpellHaste:"",
  reducedProjectileSpellScatter:"%",
  projectiles_auto_aim:"",
  projectiles_auto_aim_rotating_speed:"°/s",
  additionalAoeSpellRadius:" m",
  increasedAoeSpellRadius:"%",
  increasedAoeSpellDamage:"%",
  aoeSpellHaste:"",
  additionalAoeSpellHits:"",
  increasedHealingSpellEffect:"%",
  increasedShieldingSpellEffect:"%",
  additionalTargetedSpellRange:" m",increasedTargetedSpellRange:"%",
  additionalDashCharges:"",increasedDashRecoveryRate:"%",increasedDashDistance:"%",increasedDashSpeed:"%",
  supportSpellHaste:"",
  increasedSupportSpellDuration:"%",

  hpRegenIntervalSeconds:" s",manaRegenIntervalSeconds:" s",increasedHpRegenInterval:"%",increasedManaRegenInterval:"%",can_regenerate_health:"",can_heal_by_spells:"",regen_when_full_health:"",regen_mana_at_full_mana:"",
  currentHp:"",maxHp:"",hpRegen:"/s",currentMana:"",maxMana:"",currentShield:"",maxShield:"",currentSpellShields:"",maxSpellShields:"",manaRegen:"/s",
  damage_taken_from_mana_before_life:"%",manaEfficiency:"%",reducedManaSpending:"%",reducedShockEffect:"%",attackSpeed:"/s",haste:"",additionalSpellDamage:"",increasedSpellDamage:"%",
  additionalSpellRange:" m",increasedSpellRange:"%",spellCooldownReductionSeconds:" s",reducedSpellCooldown:"%",additionalSpellProjectiles:"",increasedSpellProjectiles:"%",moveSpeed:"",attackDamage:"",dodgeChance:"%",blockChance:"%",durability:"",soulShardDropChance:"%",omnivamp:"%",lifesteal:"%",healingPower:"%",
  increasedMaxHp:"%",increasedMaxMana:"%",increasedHpRegen:"%",increasedManaRegen:"%",increasedAttackSpeed:"%",increasedMoveSpeed:"%",increasedHaste:"%",
};
const elementUnits: Record<keyof ElementStats, string> = {
  chillChance:"%",
  chillEffect:"%",
  additionalChillEffect:"%",
  increasedChillEffectiveness:"%",
  chillDurationSeconds:" s",
  increasedChillDuration:"%",
  freezeChance:"%",
  freezeDurationSeconds:" s",
  increasedFreezeDuration:"%",

  increasedBurnDuration:"%", increasedBurnTickSpeed:"%", increasedBurnDamage:"%", instantBurnDamagePercent:"%",burnSpreadChance:"%",bleedChance:"%",bleedDurationSeconds:" s",bleedTickIntervalSeconds:" s",bleedDamagePercent:"%",
  resistance:"%",control:"%",controlAbsorptionCapacityPerPoint:" / Control point",controlSpellDamagePercentPerPoint:"% / Control point",flatDamage:"",increasedFlatDamage:"%",bonusSpellDamage:"",igniteChance:"%",igniteDurationSeconds:" s",igniteTickIntervalSeconds:" s",igniteDamagePercent:"%",
  attackSpeedCooldownConversion:"%",shockChance:"%",shockEffect:"%",increasedShockEffect:"%",shockDurationSeconds:" s",conductivity:"",frozenConductorReturn:"",currentElementShield:"",reduceFlatDamage:"",reducePercentDamage:"%",currentAbsorbedPower:"",maxAbsorbedPower:"",bonusMaxAbsorbedPower:"",absorbPercent:"%",absorbFlat:"",increasedResistance:"%",increasedControl:"%",
  absorbedPowerDecayPercent:"%",absorbedPowerDecayFlat:"",absorbedPowerDecayBaseLevel:"",absorbedPowerDecayLevel:"",absorbedPowerDecayLevelIncreasePerSecond:"/s",absorbedPowerDecayIntervalSeconds:" s",absorbedPowerDecayDelaySeconds:" s",absorbedPowerLastAbsorbedAt:" ms",absorbedPowerLastDecayAt:" ms",
};
const statLabels: Record<string, string> = {
  avoidAilmentChance:"chance to avoid any ailment", avoidChillChance:"chance to avoid Chill", avoidFreezeChance:"chance to avoid Freeze", avoidShockChance:"chance to avoid Shock", avoidBurnChance:"chance to avoid Burn", reducedAilmentEffect:"reduced ailment effectiveness on you", reducedChillEffect:"reduced Chill effectiveness on you", reducedFreezeEffect:"reduced Freeze duration on you", freezeImmune:"Freeze immunity permission", chillImmune:"Chill immunity permission",
  attackSpeedCooldownConversion:"Attack Speed copied to matching spell cooldown recovery",
  increasedDotDuration:"increased damage-over-time duration", increasedDotTickSpeed:"increased damage-over-time tick speed",
  increasedProjectileSpellDamage:"projectile spell damage",
  increasedProjectileSpellSpeed:"projectile spell speed",
  projectileSpellHaste:"projectile spell haste",
  reducedProjectileSpellScatter:"reduced projectile scatter",
  projectiles_auto_aim:"projectile auto-aim permission",
  projectiles_auto_aim_rotating_speed:"projectile homing turn speed",
  additionalAoeSpellRadius:"additional area radius",
  increasedAoeSpellRadius:"increased area radius",
  increasedAoeSpellDamage:"area spell damage",
  aoeSpellHaste:"area spell haste",
  additionalAoeSpellHits:"additional area hits",
  increasedHealingSpellEffect:"healing spell effect",
  increasedShieldingSpellEffect:"shielding spell effect",
  additionalTargetedSpellRange:"additional targeted ability range",increasedTargetedSpellRange:"increased targeted ability range",
  additionalDashCharges:"additional dash charges",increasedDashRecoveryRate:"increased dash recovery rate",increasedDashDistance:"increased dash distance",increasedDashSpeed:"increased dash travel speed",
  supportSpellHaste:"healing / shielding spell haste",
  increasedSupportSpellDuration:"support spell duration",

  hpRegenIntervalSeconds:"HP regeneration tick interval",manaRegenIntervalSeconds:"mana regeneration tick interval",increasedHpRegenInterval:"increased HP regeneration tick interval",increasedManaRegenInterval:"increased mana regeneration tick interval",can_regenerate_health:"normal HP regeneration permission",can_heal_by_spells:"spell/external healing permission",regen_when_full_health:"regeneration at full HP permission",regen_mana_at_full_mana:"regeneration at full mana permission",
  currentHp:"current HP",maxHp:"maximum HP",hpRegen:"HP regeneration",currentMana:"current mana",maxMana:"maximum mana",currentShield:"non-decaying shield points",maxShield:"shield point capacity",currentSpellShields:"current spell shields",maxSpellShields:"maximum spell shields",manaRegen:"mana regeneration",
  soulShardDropChance:"extra soul-shard drop chance",
  damage_taken_from_mana_before_life:"damage taken from mana before life",manaEfficiency:"mana efficiency",reducedManaSpending:"reduced mana spending",reducedShockEffect:"reduced Shock effect on you",
  additionalSpellDamage:"additional spell damage",increasedSpellDamage:"increased spell damage",additionalSpellRange:"additional spell range",increasedSpellRange:"increased spell range",spellCooldownReductionSeconds:"flat spell cooldown reduction",reducedSpellCooldown:"reduced spell cooldown",additionalSpellProjectiles:"additional spell projectiles",increasedSpellProjectiles:"increased spell projectiles",
  missingHpPercentage:"missing HP percentage",currentHpPercentage:"current HP percentage",currentManaPercentage:"current mana percentage",missingMana:"missing mana",constant:"constant 1",totalBonusFlatDamage:"sum of nonnegative elemental flat damage",
};
const elementLabels: Record<string, string> = { light:"Lightning",physical:"Physical",fire:"Fire",cold:"Cold",random:"a random element",selectedElement:"the selected resource's element" };
export function elementLabel(element?: string) { return elementLabels[element ?? "light"] ?? `${humanize(element ?? "light")} (custom element)`; }
const fieldLabels: Record<string,string> = {chillChance:"Chill chance",chillEffect:"base Chill slowdown",additionalChillEffect:"additional Chill percentage points",increasedChillEffectiveness:"increased Chill effectiveness",chillDurationSeconds:"Chill base duration",increasedChillDuration:"increased Chill duration",freezeChance:"Freeze chance",freezeDurationSeconds:"Freeze base duration",increasedFreezeDuration:"increased Freeze duration", flatDamage:"flat damage",bonusSpellDamage:"spell-only flat damage",control:"Control",controlAbsorptionCapacityPerPoint:"absorption capacity per Control point",controlSpellDamagePercentPerPoint:"spell damage increase per Control point",resistance:"resistance",reduceFlatDamage:"flat damage reduction",reducePercentDamage:"damage reduction",absorbFlat:"flat absorption",absorbPercent:"damage absorption",currentAbsorbedPower:"stored absorbed power",currentElementShield:"elemental barrier",increasedFlatDamage:"increased flat damage",shockEffect:"Shock effect",shockChance:"Shock chance",increasedShockEffect:"additional Shock damage-taken percentage points",shockDurationSeconds:"Shock duration",conductivity:"Conductivity",frozenConductorReturn:"Frozen Conductor return",igniteChance:"Burn chance",igniteDurationSeconds:"Burn base duration",igniteTickIntervalSeconds:"Burn base tick interval",igniteDamagePercent:"applying actual Fire damage per Burn tick",increasedBurnDuration:"increased Burn duration",increasedBurnTickSpeed:"increased Burn tick speed",increasedBurnDamage:"increased Burn damage",instantBurnDamagePercent:"new Burn damage dealt instantly",burnSpreadChance:"Burn spread chance",bleedChance:"Bleed chance",bleedDurationSeconds:"Bleed duration",bleedTickIntervalSeconds:"Bleed tick interval",bleedDamagePercent:"Bleed damage per tick" };
export function formatStatLabel(stat?: string): string {
  if (typeof stat === "string" && stat.startsWith("stacks.")) return `${humanize(stat.slice(7))} stacks`;
  if (!stat) return "unspecified stat";
  if (statLabels[stat]) return statLabels[stat];
  if (stat.startsWith("autoAttacksPerformedNumber.")) return ({thisCreature_all:"auto attacks performed during this creature lifetime",thisRoom:"auto attacks performed in this room",thisRun:"auto attacks performed in this run",lastSecond:"auto attacks performed in the last second",last4Seconds:"auto attacks performed in the last 4 seconds",last10Seconds:"auto attacks performed in the last 10 seconds"} as Record<string,string>)[stat.split(".").at(-1)!] ?? humanize(stat);
  const parts = stat.split(".");
  return parts[0] === "elements" && parts.length === 3 ? `${elementLabel(parts[1])} ${fieldLabels[parts[2]] ?? humanize(parts[2])}` : humanize(stat);
}
export const STAT_INFO: Record<string, StatPresentation> = {};
for (const [stat,unit] of Object.entries(creatureUnits)) {
  const hp = /Hp|[hH]ealth|lifesteal|healingPower/.test(stat), mana = /Mana|mana/.test(stat);
  STAT_INFO[stat] = {label:formatStatLabel(stat),unit,icon:hp?"❤":mana?"◆":"✦",className:hp?"stat-hp":mana?"stat-mana":"stat-generic"};
}
STAT_INFO.elementalAbsorbedPower={label:"elemental absorbed power",unit:"",icon:"✦",className:"stat-generic"};
for (const element of ["physical","cold","fire","light"]) for (const [field,unit] of Object.entries(elementUnits)) {
  const stat=`elements.${element}.${field}`;
  STAT_INFO[stat]={label:formatStatLabel(stat),unit,icon:({physical:"◆",cold:"❄",fire:"🔥",light:"⚡"} as Record<string,string>)[element],className:`stat-element-${element}`};
}
for (const stat of ["missingHpPercentage","currentHpPercentage","currentManaPercentage"]) STAT_INFO[stat]={label:formatStatLabel(stat),unit:"%",icon:stat.includes("Hp")?"❤":"◆",className:stat.includes("Hp")?"stat-hp":"stat-mana"};
for (const [alias,canonical] of Object.entries({hp:"currentHp",health:"currentHp",mana:"currentMana",shield:"currentShield",spellShields:"currentSpellShields"})) STAT_INFO[alias]={...STAT_INFO[canonical]};
export function statInfoFor(stat?: string): StatPresentation { return STAT_INFO[stat ?? ""] ?? {label:formatStatLabel(stat),unit:"",icon:"✦",className:"stat-generic"}; }
export function statUnit(stat?: string) { return statInfoFor(stat).unit; }
export function eventLabel(event: string) {
  if (event.startsWith("absorbedByElement.")) return `${elementLabel(event.slice("absorbedByElement.".length))} incoming damage actually absorbed`;
  if (event.startsWith("storedAbsorbedPowerByElement.")) return `${elementLabel(event.slice("storedAbsorbedPowerByElement.".length))} absorbed power actually stored`;
  if (event.startsWith("consumedResource:")) return `${resourceLabel(event.slice("consumedResource:".length))} actually paid for this cast`;
  return ({consumedStacks:"stacks consumed for this spell",shieldPointsLost:"non-decaying shield points actually lost",shieldPointsBeforeLoss:"non-decaying shield points before this loss",shieldPointsAfterLoss:"non-decaying shield points after this loss",shieldPointsLossReason:"shield-points loss reason",targetWasFrozen:"target was already Frozen before this hit",hitPowerBeforeMitigation:"whole hit power after attacker bonuses, before target amplification and defenses",originalSpellHit:"original spell hit (not an echo or relic-triggered spell)",killingHitDamage:"killing hit power after attacker bonuses, before target amplification and defenses",killingDotFullDamage:"killing damage-over-time full snapshotted damage",hitElements:"landed hit element identity",spellElements:"spell element tags",actualResourceDamage:"actual damage dealt to all resource layers",burnDamage:"full pooled Burn damage",burnDamagePerTick:"Burn damage per tick",burnDurationSeconds:"Burn full duration",burnTickIntervalSeconds:"Burn tick interval",receivedHealing:"healing received after all increases, before absorption",manaGained:"mana actually gained",manaOffered:"mana offered before the capacity limit",manaOverflow:"excess mana beyond maximum mana",manaGainReason:"mana gain category",hpLost:"HP actually lost (damage, costs or relic consumption)",hpLossReason:"HP loss reason",damageTaken:"damage actually taken by HP or mana (not shields)",castId:"this cast's ID",castOrigin:"this cast's origin",castManaBefore:"your mana immediately before this cast's payment",castMaxManaBefore:"your maximum mana immediately before this cast's payment",castManaPercentBefore:"your mana percentage immediately before this cast's payment",castManaPaid:"mana actually paid for this cast",manaSpendReason:"the mana spending reason",absorbedDamage:"incoming damage actually absorbed",storedAbsorbedPower:"absorbed power actually stored",universalShieldDamage:"universal shield actually lost from the hit",shieldBeforeHit:"your universal shield immediately before the hit",shieldAfterHit:"your universal shield immediately after its shield loss",suppressedHealing:"healing prevented by the source permission",potentialOverheal:"offered healing beyond missing HP before source permission",healingAllowed:"HP restoration permitted flag",incomingDamage:"incoming hit damage before avoidance",targetMaxHp:"the killed enemy’s maximum HP",healing:"HP actually restored by the triggering heal",overheal:"healing beyond full HP",manaSpent:"mana actually spent",hpDamage:"HP actually lost from the hit",shieldDamage:"shield actually lost from the hit",totalDamage:"actual damage dealt",ailmentEffectPercent:"the applied ailment's effective percentage",consumedResource:"resource actually paid for this cast",accumulatedEventAmount:"the consumed event-bank threshold",requestedHealing:"requested healing before Healing Power",effectiveHealing:"healing remaining after increases and absorption",hpBeforeHeal:"HP before the triggering heal",hpAfterHeal:"HP after the triggering heal",maxHpAtHeal:"maximum HP when healed",healReason:"healing source category",healSourceId:"healing source ID",ailmentId:"ailment ID",newApplication:"fresh ailment application flag",effectIncreased:"ailment magnitude increased flag",landed:"landed-hit flag",projectile:"projectile-hit flag",kind:"hit kind",depth:"trigger-chain depth",tags:"trigger-chain tags",elements:"hit elements",phase:"projectile phase",manaDamage:"damage covered by mana"} as Record<string,string>)[event] ?? humanize(event);
}
export function resourceLabel(resource: string) {
  return resource.startsWith("absorbedPower:") ? `${elementLabel(resource.slice(14))} absorbed power` : ({mana:"mana",health:"HP",shield:"shield",spellShields:"spell-shield charges",absorbedPower:"elemental absorbed-power",selectedResource:"the fullest eligible resource pool"} as Record<string,string>)[resource] ?? `${humanize(resource)} (custom resource)`;
}
export function formatAmount(amount: SpellAmount | undefined, context: DescriptionContext = {}): string {
  if (amount === undefined) return "0";
  if (typeof amount === "number") return numberText(amount);
  if (Array.isArray(amount)) return formatLevels(amount,context);
  if (!amount || typeof amount !== "object" || !("percentages" in amount) || !Array.isArray(amount.percentages) || !("stat" in amount || "context" in amount)) return "unsupported amount expression";
  const source = "context" in amount ? eventLabel(amount.context) : `your ${formatStatLabel(amount.stat)}`;
  return `${formatLevels(amount.percentages,context,"%")} of ${source}${amount.flat ? ` + ${formatLevels(amount.flat,context)}` : ""}`;
}
const damageMetricLabels: Record<DamageMetric,string> = {
 actualResourceDamage:"damage actually dealt to enemy resources, including shields and mana",
 incomingDamage:"incoming damage before avoidance and target amplification", hitDamage:"hit damage after empowerment, before mitigation",
 damageTaken:"damage actually taken by HP or mana (excluding shields)", damageDealt:"damage actually dealt to HP and shields", hpDamage:"HP damage actually dealt", shieldDamage:"shield damage actually dealt",
 absorbedDamage:"incoming damage absorbed", storedAbsorbedPower:"absorbed power actually stored",
 reducedDamage:"damage prevented by flat and percentage reduction", flatReducedDamage:"damage prevented by flat reduction", percentReducedDamage:"damage prevented by percentage reduction",
 durabilityMitigated:"damage mitigated by durability", resistanceMitigated:"damage resisted", resistanceAmplified:"extra damage caused by negative resistance", manaDamage:"damage redirected to mana",
};
function formatDamageSelection(selection: DamageSelection) {
 const element = selection.element === "any" ? "all-element" : elementLabel(selection.element);
 return `${selection.nature === "any" ? "" : `${selection.nature} `}${element}`;
}
export function formatDamageAmount(selector: DamageAmountSelector) {
 return `${formatDamageSelection(selector.selection)} ${damageMetricLabels[selector.metric]}`;
}
function formatDamagePredicate(predicate: DamagePredicate, context: DescriptionContext) {
 if (predicate.kind === "composition") return predicate.mode === "only"
  ? `${damageMetricLabels[predicate.metric]} contains only ${formatDamageSelection(predicate.selection)} damage`
  : `${damageMetricLabels[predicate.metric]} contains ${formatDamageSelection(predicate.selection)} damage`;
 const t = predicate.threshold;
 const value = Array.isArray(t.value) ? formatLevels(t.value, context, t.kind === "percent" ? "%" : "") : `${numberText(t.value)}${t.kind === "percent" ? "%" : ""}`;
 const reference = t.kind === "percent" ? ` of ${"stat" in t.of ? t.of.stat === "ownerMaxHp" ? "your current maximum HP" : "the event target's current maximum HP" : formatDamageAmount(t.of)}` : " points";
 return `${formatDamageAmount(predicate.amount)} ${NUMERIC_COMPARISON_SYMBOLS[predicate.op]} ${value}${reference}`;
}
export function formatRuleValue(value: RuleValue, context: DescriptionContext = {}): string {
  if (value === null || typeof value !== "object") return typeof value === "number" ? numberText(value) : typeof value === "string" ? `“${value}”` : String(value);
  if ("resource" in value) {
    const r=value.resource, owner=r.scope==="caster"?"your":"the event target's";
    const pool=r.pool==="absorbedPower"?`${elementLabel(r.element)} absorbed power`:({hp:"HP",mana:"mana",shield:"universal shield",spellShields:"spell-shield charges"})[r.pool];
    const measure=({current:"current",maximum:"maximum",missing:"missing",percent:"current",missingPercent:"missing"})[r.measure];
    return `${owner} ${measure} ${pool}${r.measure==="percent" || r.measure==="missingPercent"?" (% of maximum)":""}`;
  }
  if ("counter" in value) return `${value.counter.scope==="caster"?"your":"the event target's"} ${formatStatLabel(value.counter.id)}`;
  if ("stacks" in value) return `${value.stacks.scope==="caster"?"your":"the event target's"} ${humanize(value.stacks.id)} stacks${value.stacks.relicId?` contributed by ${humanize(value.stacks.relicId)}`:""}`;
  if ("percent" in value) return `(${formatRuleValue(value.percent.value,context)} as % of ${formatRuleValue(value.percent.of,context)})`;
  if ("round" in value) return `${({floor:"round down",ceil:"round up",round:"round to nearest integer",abs:"absolute value"})[value.round]}(${formatRuleValue(value.value,context)})`;
  if ("list" in value) return value.list.map(v=>formatRuleValue(v,context)).join(" or ");
  if ("damageAmount" in value) return formatDamageAmount(value.damageAmount);
  if ("levels" in value) return formatLevels(value.levels,context);
  if ("calc" in value) {
    // A percent expression is rendered algebraically, never from amountDescription prose.
    if (value.calc === "divide" && value.values.length === 2 && value.values[1] === 100) return `${formatRuleValue(value.values[0],context)}%`;
    const values = value.values.map(v=>formatRuleValue(v,context));
    if (value.calc === "min" || value.calc === "max") return `${value.calc}(${values.join(", ")})`;
    const symbols:Record<Extract<RuleValue,{calc:string}>["calc"],string>={add:"+",subtract:"−",multiply:"×",divide:"÷",min:"min",max:"max",modulo:"modulo"};
    const symbol=symbols[value.calc];
    return symbol ? `(${values.join(` ${symbol} `)})` : `unsupported calculation “${String(value.calc)}”`;
  }
  if (value.scope === "event") {
    if (value.path === "markValue" && context.markValues) return formatPrimary(context.markValues,context);
    const status=value.path.match(/^targetStatuses\.([^.]+)\.(.+)$/);
    return status ? `target's ${humanize(status[1])} ${humanize(status[2])}` : eventLabel(value.path);
  }
  if (value.scope !== "caster" && value.scope !== "target") return `unsupported expression scope “${String(value.scope)}”`;
  if(value.path==="shielded")return `${value.scope==="caster"?"you have":"the target has"} any active shield`;
  if(value.path==="attackSpeedIncreasePercent")return `${value.scope==="caster"?"your":"target’s"} increased Attack Speed percentage`;
  const resistance=value.path.match(/^elements\.([^.]+)\.(totalResistance|cappedResistance)$/);
  if(resistance)return `${value.scope==="caster"?"your":"target’s"} ${resistance[2]==="totalResistance"?"total":"capped"} ${elementLabel(resistance[1])} Resistance`;
  return `${value.scope === "caster" ? "your" : "target's"} ${formatStatLabel(value.path)}`;
}
export function formatRule(rule: CombatRule, context: DescriptionContext = {}): string {
  if (!rule || typeof rule !== "object") return "unsupported condition expression";
  if ("exists" in rule) return `${formatRuleValue(rule.exists,context)} is available`;
  if ("damage" in rule) return formatDamagePredicate(rule.damage,context);
  if ("all" in rule) return rule.all.length ? `(${rule.all.map(r=>formatRule(r,context)).join(" AND ")})` : "always (empty AND group)";
  if ("any" in rule) return rule.any.length ? `(${rule.any.map(r=>formatRule(r,context)).join(" OR ")})` : "never (empty OR group)";
  if ("not" in rule) return `NOT ${formatRule(rule.not,context)}`;
  const comparisons:Record<Extract<CombatRule,{op:string}>["op"],string>={lt:"<",lte:"≤",gt:">",gte:"≥",eq:"=",ne:"≠",includes:"contains",in:"is one of"};
  const symbol=comparisons[rule.op] ?? `unsupported operator ${String(rule.op)}`;
  return `${formatRuleValue(rule.left,context)} ${symbol} ${formatRuleValue(rule.right,context)}`;
}
export function unknownFields(node: unknown, fields: readonly string[], path: string): string[] {
  if (!node || typeof node !== "object" || Array.isArray(node)) return [];
  return Object.keys(node).filter(key=>!fields.includes(key)).map(key=>`${path}.${key} has no mechanical-description coverage; check its runtime and add a formatter.`);
}

/** Player-facing semantic contract, shared by creature and relic descriptions. */
export function resistanceRuleText() {
  return `Normal damage uses incoming × (1 − total resistance / 100). Positive resistance is capped at ${damageConfig.maxEffectiveResistancePercent}%; negative resistance has no lower cap and increases damage. True damage ignores resistance.`;
}
