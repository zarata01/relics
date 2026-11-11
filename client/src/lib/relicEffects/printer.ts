import { isFormulaResourceTrigger, COMPLETED_BATTLE_TRIGGERS, NUMERIC_COMPARISON_SYMBOLS, isCompletedResourceGain, isCompletedBattleTrigger, resourceGainStat } from "@shared/relicBattleCapabilities";
import { isCompatibleEffectPath } from "@shared/effectDefinitionRegistry";
import { dynamicStatSourcePath, isBonusFlatStatSource } from "@shared/relicStatSources";
import { STACK_BASED_RESOURCE_TRIGGERS } from "@/lib/relicTypes";
import type { RelicAct, RelicCondition, RelicConditionType, RelicEffect, RelicTrigger } from "@/lib/relicTypes";
import type { StructuredRelicMechanic } from "@/lib/structuredRelicTypes";
import { describeRelicSpell, amountDescriptionWarnings } from "@/lib/relicSpellPrinter";
import { STAT_INFO, resistanceRuleText, elementLabel, eventLabel, formatAmount, formatLevels, formatPrimary, formatRule, formatRuleValue, formatStatLabel, normalizeDescriptionContext, numberText, plainDescriptionText, resourceLabel, statInfoFor, statUnit, unknownFields, type DescriptionContext, type RankValueToken } from "@/lib/descriptions/formatters";
import { PERCENT_STAT_TARGETS } from "@/lib/statSystem";
export { STAT_INFO, formatStatLabel, statInfoFor } from "@/lib/descriptions/formatters";
export type { DescriptionContext } from "@/lib/descriptions/formatters";

export type RelicEffectDescription = { summary: string; timing: string; action: string; conditions: string[]; bonuses: string[]; details: string[]; warnings: string[]; stat?: string; level?: number; rankValues: RankValueToken[] };
type PrintContext = { effect: RelicEffect; options: DescriptionContext; details: string[]; warnings: string[] };
const effectFields: Record<keyof RelicEffect,true> = {trigger:true,act:true,periodicIntervalSeconds:true,periodicIntervalPolicy:true,internalCooldownSeconds:true,internalCooldownPolicy:true,condition:true,parameters:true,values:true,amount:true,hitDamage:true,spell:true,rules:true,mechanic:true,conditionalBonuses:true,meta:true};
const parameterFields: Record<keyof RelicEffect["parameters"],true> = {healingMode:true,stat:true,statGiven:true,statBased:true,stackId:true,stackRelicId:true,operation:true,operationParameter:true,spellTarget:true,spell:true,step:true,amountMode:true};
export const TRIGGER_DESCRIPTIONS: Record<RelicTrigger,string> = {
  onDeath:"When your death finalizes (not prevented death or removal)",
  onShieldPointsLost:"When you actually lose non-decaying shield points",
  onBeforeDeath:"Before fatal damage finalizes your death",
  onDamageTaken:"After damage removes your HP or mana and you survive (not shields)",
  onHpLost:"After you lose HP to damage, a cost or a relic and survive",
  onManaOffered:"When you receive a mana offer, including at full mana",
  onManaGained:"When you actually gain mana from any source",
  onManaRegenerated:"When your normal regeneration restores mana",
  onManaGainedNonRegen:"When you actually gain mana other than regeneration",
  onDamageAbsorbed:"After you absorb incoming damage and survive",
  onDamageReduced:"After flat or percentage reduction prevents damage and you survive",
  onEquipe:"While equipped",onDelete:"When removed",onDisactivate:"When deactivated",onDestroy:"When destroyed",onActivate:"When activated",onUpgrade:"When upgraded",onAutoAttack:"When you perform an auto attack",onDodge:"When you dodge a hit",onDash:"When you perform a dash",onBlock:"When you block a hit",onKill:"When you kill an enemy",onIncomingHit:"For an incoming hit",onSpellCast:"On an emitted offensive spell volley",onSuccessfulSpellCast:"After a successful spell cast",onSpellHit:"When an offensive spell hit resolves",onDamageDealt:"When you deal actual damage (including ailment ticks)",onShieldDamageTaken:"After surviving a hit that removes shield",onShieldBroken:"When one of your shields is depleted by damage or expires",onHpDamageTaken:"After surviving a hit that removes HP",onManaSpent:"When you actually spend mana",onAilmentApplied:"When you apply or refresh Burn or Shock",onAilmentReceived:"When Shock is applied or refreshed on you",onHealingAttempt:"When you receive a healing offer (even if HP restoration is blocked)",onHeal:"When you actually regain HP",onOverheal:"When a heal exceeds full HP",periodically:"Periodically",
};
function primary(c: PrintContext,unit="",transform=(n:number)=>n) { return formatPrimary(c.effect.values,c.options,unit,transform); }
function ordinal(n:number) { const a=Math.abs(Math.floor(n)),m=a%100;return `${a}${m>=11&&m<=13?"th":a%10===1?"st":a%10===2?"nd":a%10===3?"rd":"th"}`; }
function movementSpeedPhrase(power:number) {
  if (power === 1) return "your movement speed";
  if (power === 2) return "your movement speed squared";
  if (power === 3) return "your movement speed cubed";
  return `your movement speed raised to the ${numberText(power)} power`;
}
const conditions: Record<RelicConditionType,(condition:RelicCondition,options:DescriptionContext)=>string|null> = {
  rule:(c,o)=>c.parameters.rule ? formatRule(c.parameters.rule,o) : "missing condition rule",
  always:()=>null,
  statComparison:c=>`${formatStatLabel(c.parameters.stat)} ${c.parameters.operator ? NUMERIC_COMPARISON_SYMBOLS[c.parameters.operator] ?? "unsupported comparison" : "missing comparison"} ${numberText(c.parameters.number ?? 0)}${statUnit(c.parameters.stat)}`,
  statIsLessThanNumber:c=>`${formatStatLabel(c.parameters.stat)} < ${numberText(c.parameters.number ?? 0)}${statUnit(c.parameters.stat)}`,
  counterModulo:c=>`${formatStatLabel(c.parameters.counter)} count modulo ${numberText(Math.floor(Number(c.parameters.divisor)))} = ${numberText(c.parameters.remainder ?? 0)}`,
  spellProjectileSpeedBelowMoveSpeedRatio:c=>`Spell projectiles only: projectile speed < max(0, your move speed in arena units) × ${numberText(c.parameters.speedRatio ?? .5)}; exclude auto attacks and direct area/aura hits`,
  spellProjectileSpeedBelowMoveSpeedFormula:(c,o)=>{
    const scale=Number(c.parameters.speedScale ?? 100);
    const power=Number(c.parameters.moveSpeedPower ?? 2);
    return `Only incoming spell projectiles moving slower than ${formatLevels(c.parameters.percentages ?? [80],o,"%")} of a movement-based limit can be dodged. That limit is ${numberText(scale)} times ${movementSpeedPhrase(power)}. Auto attacks and direct area or aura hits cannot be dodged this way`;
  },
};
const actionParameterFields:Record<RelicAct,readonly string[]> = {
  addFlatStat:["stat","statGiven"],gainFlatAmountStat:["stat"],extraAutoAttack:[],
  giveStatsBasedOnStat:["statGiven","statBased","operation","operationParameter","step"],
  grantStacks:["stackId","stackRelicId"],
  modifyHealingBasedOnStack:["stackId","healingMode"],
  giveStatsBasedOnStack:["statGiven","stackId","stackRelicId","operation"],
  reduceCooldown:["spellTarget","spell","amountMode"],castSpell:[],dodgeHit:[],structured:[],addHitDamageMark:[],
};
const conditionParameterFields:Record<RelicConditionType,readonly string[]> = {
  rule:["rule"],statComparison:["stat","number","operator"],always:[],statIsLessThanNumber:["stat","number"],counterModulo:["counter","divisor","remainder"],
  spellProjectileSpeedBelowMoveSpeedRatio:["speedRatio"],spellProjectileSpeedBelowMoveSpeedFormula:["speedScale","moveSpeedPower","percentages"],
};
/** Shared condition formatter for stack generators; no action timing is inferred. */
export function describeRelicCondition(condition:RelicCondition, options:DescriptionContext = {}) {
 const warnings=unknownFields(condition,["type","parameters"],"condition");
 warnings.push(...unknownFields(condition.parameters,conditionParameterFields[condition.type] ?? [],"condition.parameters"));
 const formatter=conditions[condition.type];
 if(!formatter)warnings.push("Unsupported stack generator condition.");
 return {text:formatter?.(condition,options) ?? null,warnings};
}
function basicCondition(effect:RelicEffect,options:DescriptionContext) {
  const condition=effect.condition;
  if(!condition)return null;
  return conditions[condition.type]?.(condition,options) ?? (condition.type === "always" ? null : `Unsupported condition “${String(condition.type)}”`);
}
const structuredTriggers = new Set<RelicTrigger>(COMPLETED_BATTLE_TRIGGERS);
function rulesAreUsed(effect:RelicEffect) { return (effect.act==="structured" && ["firstHitDodge","maintainStatFormula","modifyEnemyReward","preventDeath","grantInvulnerability"].includes(effect.mechanic?.kind??"")) || (effect.act==="structured" && effect.mechanic?.kind==="gainResourceByFormula" && isFormulaResourceTrigger(effect.trigger)) || isCompletedResourceGain(effect) || effect.act==="grantStacks" || effect.act==="modifyHealingBasedOnStack" || effect.act==="giveStatsBasedOnStack" || (["gainFlatAmountStat","reduceCooldown"].includes(effect.act) && isCompatibleEffectPath(effect.trigger,effect)) || (effect.trigger === "periodically" && ["giveStatsBasedOnStat","addFlatStat"].includes(effect.act)) || effect.act === "addHitDamageMark" || (effect.act === "castSpell" && (effect.trigger === "periodically" || structuredTriggers.has(effect.trigger))) || (effect.act === "structured" && (structuredTriggers.has(effect.trigger) || (effect.trigger==="onDeath" && ["grantAlliesResource","grantAlliesTimedBuff","curseKiller","sequence"].includes(effect.mechanic?.kind??"")))); }
export function effectPresentationStat(effect:RelicEffect):string|undefined {
  const m=effect.mechanic;
  if (effect.act === "giveStatsBasedOnStat" || effect.act === "giveStatsBasedOnStack") return effect.parameters.statGiven;
  if (effect.act === "castSpell") {
    const element=effect.spell?.damages?.[0]?.element ?? effect.spell?.element ?? "light";
    if(effect.spell?.damage !== undefined || effect.spell?.damages?.length)return ["physical","cold","fire","light"].includes(element) ? `elements.${element}.flatDamage` : "additionalSpellDamage";
    const benefit=[...(effect.spell?.effects ?? []),...(effect.spell?.aura?.pulseEffects ?? [])].find(e=>["gainHealth","gainMana","gainShield","gainTemporaryShield","gainSpellShields","gainElementShield","changeStat"].includes(e.act));
    if(benefit?.act==="gainSpellShields")return "currentSpellShields";
    if(benefit?.act==="gainMana")return "currentMana";
    if(benefit?.act==="gainHealth")return "currentHp";
    if(benefit?.act==="gainShield" || benefit?.act==="gainTemporaryShield")return "currentShield";
    if(benefit?.act==="gainElementShield")return `elements.${benefit.parameters?.element ?? element}.currentElementShield`;
    if(benefit?.act==="changeStat")return benefit.parameters?.stat;
    return "additionalSpellDamage";
  }
  if (effect.act === "addHitDamageMark") return `elements.${effect.hitDamage?.element ?? "physical"}.flatDamage`;
  if (effect.act === "dodgeHit") return "increasedMoveSpeed";
  if (effect.act === "reduceCooldown") return "haste";
  if (m?.kind === "gainResourceByFormula") return m.resource === "absorbedPower" ? `elements.${m.element}.currentAbsorbedPower` : ({health:"currentHp",mana:"currentMana",shield:"currentShield",spellShields:"currentSpellShields"})[m.resource];
  if (m?.kind === "refundManaCost") return "currentMana";
  if (m?.kind === "absorbHitDamage") return "elementalAbsorbedPower";
  if (m?.kind === "gainResource") return ({health:"currentHp",mana:"currentMana",shield:"currentShield",spellShields:"currentSpellShields"} as Record<string,string>)[m.resource];
  if (m?.kind === "gainResourceFromEvent") return m.resource.startsWith("absorbedPower:")?`elements.${m.resource.slice(14)}.currentAbsorbedPower`:({health:"currentHp",mana:"currentMana",shield:"currentShield",spellShields:"currentSpellShields"} as Record<string,string>)[m.resource];
  if (m?.kind === "grantTemporaryShield") return "currentShield";
  if (m?.kind === "grantElementalShield") return `elements.${m.element}.currentElementShield`;
  if (m?.kind === "addStatus") return `elements.${m.status.element}.flatDamage`;
  if (m?.kind === "accumulateEvent") return m.event === "healing" || m.event === "overheal"?"currentHp":"additionalSpellDamage";
  return effect.parameters.stat ?? effect.parameters.statGiven;
}
function attachSpell(c:PrintContext,spell:NonNullable<RelicEffect["spell"]>) {
  const d=describeRelicSpell(spell,c.options);
    c.details.push(...d.details);c.warnings.push(...d.warnings);
  return d.summary;
}
function mechanicCooldown(m:StructuredRelicMechanic,c:PrintContext) {
  return "cooldown" in m ? `Internal cooldown ${formatLevels(m.cooldown,c.options," s")}, scaled by haste and spell cooldown modifiers${"onThreshold" in m || m.kind==="castFormulaSpell" ? "; general and matching category haste points add once for its embedded spell" : "; general haste applies, without inferred spell categories"}.` : "";
}
function cooldownDetails(m:StructuredRelicMechanic,c:PrintContext) { const text=mechanicCooldown(m,c);if(text)c.details.push(text); }
type MechanicFormatter = (mechanic:StructuredRelicMechanic,context:PrintContext)=>string;
/** Exhaustive: adding a mechanic kind forces adding its mechanical formatter. */
export const MECHANIC_DESCRIPTION_FORMATTERS: Record<StructuredRelicMechanic["kind"],MechanicFormatter> = {
 firstHitDodge:()=>"Make the first eligible incoming hit each room use 100% effective dodge chance. Consume this guarantee on that hit; do not change your dodge stat.",
 grantTimedBuff:(m,c)=>m.kind==="grantTimedBuff"?`Gain ${formatLevels(m.levelsPerApplication,c.options)} level(s) of ${m.name} for ${formatLevels(m.durationSeconds,c.options," s")}, up to ${formatLevels(m.maxLevels,c.options)} levels. Each level grants ${m.stats.map(s=>`${formatLevels(s.values,c.options,statUnit(s.stat))} ${formatStatLabel(s.stat)}`).join(" and ")}. Reapplication refreshes all levels together; expiration removes the whole buff.`:"Invalid buff",
 maintainStatFormula:(m,c)=>m.kind==="maintainStatFormula"?`While equipped, maintain ${formatRuleValue(m.amount,c.options)} as ${formatStatLabel(m.stat)}. Updates during active combat and disappears on removal.`:"Invalid formula",
 applyDamageStatus:(m,c)=>m.kind==="applyDamageStatus"?`Apply Shock to the event target: ${m.effectPercent?formatLevels(m.effectPercent,c.options,"% increased hit damage taken"):"your snapshotted Shock strength"}, for ${m.durationSeconds?formatLevels(m.durationSeconds,c.options," s"):"your full Shock duration"}. Keep the stronger strength and longer remaining duration on refresh.`:"Invalid status",
 spreadDamageStatus:(m)=>m.kind==="spreadDamageStatus"?`Spread the enemy’s Shock to up to ${m.targets} nearest other enemies within ${m.rangeMeters} m. Copy stored strength and full duration, not remaining time.`:"Invalid spread",
 grantAlliesResource:(m,c)=>{if(m.kind!=="grantAlliesResource")return "Invalid ally grant";return `Grant ${formatAmount(m.amount,c.options)} ${resourceLabel(m.resource)} to living allies within ${numberText(m.rangeMeters)} m${m.includeSelf?", including yourself if alive":", excluding yourself"}${m.resource==="shield"?". Shield points do not decay and retain each recipient’s 5 × maximum HP cap":""}.`;},
 grantAlliesTimedBuff:(m,c)=>m.kind==="grantAlliesTimedBuff"?`Grant living allies within ${numberText(m.rangeMeters)} m${m.includeSelf?", including yourself if alive":", excluding yourself"} ${formatLevels(m.levelsPerApplication,c.options)} level(s) of ${m.name} for ${formatLevels(m.durationSeconds,c.options," s")}, up to ${formatLevels(m.maxLevels,c.options)} levels. Each level grants ${m.stats.map(s=>`${formatLevels(s.values,c.options,statUnit(s.stat))} ${formatStatLabel(s.stat)}`).join(" and ")}.`:"Invalid ally buff",
 curseKiller:(m,c)=>m.kind==="curseKiller"?`Apply Shock to the living killer for ${m.durationSeconds?formatLevels(m.durationSeconds,c.options," s"):"the killer's normal Shock duration"}, at ${m.effectPercent?formatLevels(m.effectPercent,c.options,"% increased hit damage taken"):"the relic owner's Shock strength"}.`:"Invalid killer curse",
  sequence:(m,c)=>m.kind==="sequence"?`Execute ${numberText(m.steps.length)} structured step${m.steps.length===1?"":"s"} in listed order: ${m.steps.map(step=>`${step.id} (${step.mechanic.kind}${step.rules?", conditional":""})`).join(", ")}. Every step receives this trigger's event context; nested sequences are limited to four levels.`:"Invalid sequence",
 consumeStacksAndCast:(m,c)=>{if(m.kind!=="consumeStacksAndCast")return "Invalid stack release";c.details.push("Consume only this relic's identified bank and its partial objective progress before queueing; no internal cooldown. No eligible enemy still consumes the bank. Finalized death/removal cancels pending casts. Normal spell damage, element, projectile and trigger modifiers apply once.");return `Consume all of this relic's ${m.stackId} stacks and cast ${m.spell.name}: base ${elementLabel(m.spell.element??"physical")} damage equals stacks consumed. Base ${formatLevels(m.spell.projectileCount??[1],c.options)} projectile(s), nearest enemy within ${numberText(m.spell.targeting.range??0)} ${m.spell.distanceUnit==="meters"?"m":"world units"}.`;},
 castFormulaSpell:(m,c)=>{if(m.kind!=="castFormulaSpell")return "Invalid formula spell";cooldownDetails(m,c);return `Cast ${m.spell.name}: ${formatRuleValue(m.amount,c.options)} base ${elementLabel(m.spell.element ?? "physical")} damage${m.spell.type==="aoe" ? ` in a ${Array.isArray(m.spell.radius)?formatLevels(m.spell.radius,c.options):m.spell.radius ?? 0} ${m.spell.distanceUnit==="meters"?"m":"world-unit"} radius around the ${m.spell.center ?? "target"}` : " on the event target"}. This is a new triggered spell, not an echo.`;},
 armAutoChain:m=>m.kind==="armAutoChain"?`Gain 1 charge, up to ${m.charges}. At ${m.charges}, your next performed auto-attack consumes them and bounces up to ${m.bounces} times within ${m.rangeMeters} m per bounce. Each impact retains full attack damage and all elements. Choose the nearest enemy except the previous target; older targets can be revisited. A dodge ends the chain. Bounces trigger landed auto-hit effects, not performed-auto events.`:"Invalid chain",
 gainRoomReward:(m,c)=>m.kind==="gainRoomReward"?`Earn ${formatRuleValue(m.amount,c.options)} ${m.currency==="soulShards"?"Soul Shards":"Blood Shards"} in the pending room rewards, without reducing damage. Fractional Soul Shards accumulate; room exit commits them.`:"Invalid reward",
 modifyEnemyReward:(m,c)=>m.kind==="modifyEnemyReward"?`Qualifying enemies grant ${formatLevels(m.percentages,c.options,"%")} additional ${m.currency==="soulShards"?"Soul Shards":"Blood Shards"} to whoever receives their kill reward. Add bonuses from multiple sources; check conditions at death before status cleanup.`:"Invalid reward modifier",
  preventDeath:(m,c)=>{
    if(m.kind!=="preventDeath")return "Invalid death-prevention payload";
    cooldownDetails(m,c);
    c.details.push("Only the first eligible ready relic in this rescue group activates. Other relics retain their charges/cooldowns. Only finalized death clears combat state. Protection is source-owned and ends on removal or room reconstruction; its lifetime freezes on pause.");
    return `Prevent death, revive at ${m.healthPercent?formatLevels(m.healthPercent,c.options,"% maximum HP"):"1 HP"}${m.manaPercent?` and restore mana to ${formatLevels(m.manaPercent,c.options,"% maximum mana")}`:""}, then become invulnerable for ${formatLevels(m.invulnerabilitySeconds,c.options," s")}.`;
  },
  grantInvulnerability:(m,c)=>{
    if(m.kind!=="grantInvulnerability")return "Invalid invulnerability payload";
    cooldownDetails(m,c);
    c.details.push("Damage reduction and absorption calculations still happen, but damage consumes no HP, mana, shield points, defensive charges or absorbed power. This is not immunity to alignments or ordinary negative effects. Spell costs still apply. Hit and damage-over-time protection uses active game time. Source removal or upgrade ends its current protection duration; upgrade preserves cooldown readiness. Periodic conditions can reactivate when cooldown is ready while still true; no threshold recrossing is required.");
    return `Become invulnerable for ${formatLevels(m.durationSeconds,c.options," s")}.`;
  },
  gainResourceByFormula:(m,c)=>{
    if(m.kind!=="gainResourceByFormula")return "Invalid resource formula payload";
    cooldownDetails(m,c);
    c.details.push("Reads this formula once at execution using the live owner, actual event target/facts and current relic level. Missing/non-numeric/nonpositive results do nothing. Restores your pool, never changes its maximum or consumes a resource. Full pools do not bank a reward or start cooldown. Branch-local effect-node visits are limited to three activations; total chain depth is not capped.");
    if(m.resource==="health")c.details.push("This is an HP healing offer: Healing Power, healing permission, absorption and actual-restoration/on-heal processing still apply. The formula amount is not guaranteed HP restored.");
    if(m.resource==="shield")c.details.push("Gains ordinary, non-decaying universal shield points, not temporary shields or spell-block charges. Ordinary capacity is 5 × maximum HP. Temporary shields use a separate timed pool; this gain does not create or refresh temporary entries. Excess beyond shield capacity is discarded.");
    if(m.resource==="spellShields")c.details.push("Uses existing spell-shield capacity and fractional charge accounting; no implicit rounding. Use round down in the formula when whole charges are intended.");
    if(m.resource==="absorbedPower")c.details.push("Stores generated power within this element's capacity/decay rules. This does not mitigate damage or emit a damage-absorption receipt.");
    if (m.resource === "shield" && m.amount !== null && typeof m.amount === "object" && "scope" in m.amount && m.amount.scope === "event" && m.amount.path === "manaOverflow") {
      c.details.push("Uses the triggering offer's frozen excess: offered mana minus mana actually restored, never a later live balance. Includes refunds, spells, other mana gains and permitted regeneration offers. Normal regeneration at full mana is disabled unless regeneration-at-full-mana permission is enabled. No extra mana is spent. Offers that fit completely grant no shield. No decay or deferred overflow bank is added; ordinary damage/reset/restore rules still apply.");
      return "Convert excess mana from any source into non-decaying shield points at 1:1, up to 5 × your maximum HP.";
    }
    return `Restore ${formatRuleValue(m.amount,c.options)} ${m.resource==="absorbedPower"?`${elementLabel(m.element)} absorbed power`:resourceLabel(m.resource)} to yourself.`;
  },
  refundManaCost:(m,c)=>{
    if(m.kind!=="refundManaCost")return "Invalid mana refund payload";
    c.details.push("Uses mana actually paid for this original cast, after cost reductions and before refunds. Each source refunds independently; their combined refunds may exceed100% of payment. Free casts and echoes refund0. Mana still cannot exceed maximum mana. Failed attempts and aura pulses do not trigger this action.");
    return `Refund ${formatLevels(m.percentages,c.options,"%")} of the mana actually paid for this original cast.`;
  },
  absorbHitDamage:(m,c)=>{
    if(m.kind!=="absorbHitDamage")return "Invalid per-hit absorption payload";
    c.details.push("Uses the hit’s original calculated damage, separately for each matching element. Does not change your absorption percentage or flat absorption stats. Values above 100% generate extra stored power; each pool still has its capacity and decay. True damage is not absorbed. A full pool does not save a later reward.");
    return `Store ${formatLevels(m.percentages,c.options,"%")} of each normal damage component from this hit as that element’s absorbed power.`;
  },
  gainResource:(m,c)=>{
    if(m.kind!=="gainResource")return "Invalid resource payload";
    cooldownDetails(m,c);c.warnings.push(...amountDescriptionWarnings(m.amount,"mechanic.amount"));
    if(m.resource==="health")c.details.push("Healing Power increases the offered HP. This relic effect cannot restore HP while spell/external healing permission is disabled, but healing-attempt effects can still run, but blocked healing creates no overheal. Actual HP gains can trigger on-heal effects.");
    if(m.resource==="mana")c.details.push("Mana cannot exceed your maximum mana.");
    if(m.resource==="shield")c.details.push("Shield cannot exceed your available shield capacity.");
    if(m.resource==="spellShields")c.details.push("Each full charge deletes one incoming spell, including an echo. Countered spells cannot hit, return or apply on-hit effects. Does not counter auto attacks or ongoing ailment ticks.");
    c.details.push("Only a positive accepted gain starts cooldown; full pools do not save a reward for later.");
    return `Gain ${formatAmount(m.amount,c.options)} ${resourceLabel(m.resource)}.`;
  },
  echoSpell:(m,c)=>{
    if(m.kind!=="echoSpell")return "Invalid echo payload";
    cooldownDetails(m,c);
    c.details.push("Only non-direct projectiles are copied. Copies preserve resolved damage/count, pay no extra cost, and do not apply outgoing damage/count modifiers again. Echo-tagged volleys do not echo. Removed source cancels queued echoes.");
    return `Echo the resolved projectile volley after ${numberText(m.delaySeconds)} s at ${formatLevels(m.percentages,c.options,"%")} of its resolved component damage.`;
  },
  addStatus:(m,c)=>{
    if(m.kind!=="addStatus")return "Invalid status payload";
    c.details.push(`Marks expire after ${numberText(m.status.durationSeconds)} s; hits refresh duration. This relic's own trigger-chain burst cannot mark again. Threshold casts are one-shot queued casts; failed casts are dropped.`);
    return `Add ${numberText(Math.max(0,m.status.stacksPerHit))} ${m.status.name} stack(s) to the event target. At ${numberText(m.status.threshold)} stacks consume ${numberText(Math.max(1,m.status.consume))} and queue: ${attachSpell(c,m.onThreshold)}`;
  },
  grantTemporaryShield:(m,c)=>{
    if(m.kind!=="grantTemporaryShield")return "Invalid temporary shield payload";
    cooldownDetails(m,c);c.details.push("Uses the declared event scalar: actual gains/losses unless the payload explicitly selects an offered or suppressed healing amount. Each grant is an independent expiring shield tranche in a separate pool, not non-decaying shield points. Its expiry/removal never subtracts ordinary shield points; removing this source removes only its remaining timed tranches. Zero gain does not proc or restart cooldown.");
    return `Gain ${formatLevels(m.amount.percentages,c.options,"%")} of ${eventLabel(m.amount.event)} as temporary shield lasting ${numberText(m.durationSeconds)} s.`;
  },
  grantElementalShield:(m,c)=>{
    if(m.kind!=="grantElementalShield")return "Invalid elemental shield payload";
    cooldownDetails(m,c);c.details.push("Same source refreshes its barrier; different sources stack. Matching-element damage consumes the barrier before universal shields. True damage bypasses it. Zero accepted gain does not restart cooldown.");
    return `Gain ${formatLevels(m.amount.percentages,c.options,"%")} of ${eventLabel(m.amount.event)} as a ${elementLabel(m.element)}-only barrier for ${numberText(m.durationSeconds)} s.`;
  },
  gainResourceFromEvent:(m,c)=>{
    if(m.kind!=="gainResourceFromEvent")return "Invalid resource conversion payload";
    if(m.amount.event==="overheal")c.details.push("Only genuine post-prevention overhealing qualifies. Each relic independently reads the full overflow; it does not consume a shared budget.");
    cooldownDetails(m,c);c.details.push("Only an accepted positive resource gain starts cooldown/shows a proc. A full destination drops the event; it does not queue a later reward.");
    if(m.resource==="health")c.details.push("Healing Power increases the healing offer. Spell/external healing permission gates actual HP restoration, not healing-attempt processing. Actual gains can trigger on-heal relics; this source cannot keep triggering itself.");
    if(m.resource==="mana")c.details.push("Mana cannot exceed your maximum mana.");
    if(m.resource==="shield")c.details.push("Shield cannot exceed your available shield capacity.");
    if(m.resource==="spellShields")c.details.push("Uses existing spell-shield charge capacity; fractional results are retained, not rounded into free full charges.");
    if(m.resource.startsWith("absorbedPower:"))c.details.push("Accepted generated absorbed power uses pool capacity and resets that element's decay clock.");
    return `Gain ${formatLevels(m.amount.percentages,c.options,"%")} of ${eventLabel(m.amount.event)} as ${resourceLabel(m.resource)}.`;
  },
  accumulateEvent:(m,c)=>{
    if(m.kind!=="accumulateEvent")return "Invalid event bank payload";
    cooldownDetails(m,c);c.warnings.push(...amountDescriptionWarnings(m.threshold,"mechanic.threshold"));
    c.details.push("Threshold uses live stats on each qualifying event. Collection pauses on cooldown. One burst per event; consume the bank and discard surplus. Cooldown starts when queued, not when the hit lands; failed queued casts drop without refund. Bank clears on death/reset/re-equip and is not saved.");
    return `Bank ${eventLabel(m.event)} until ${formatAmount(m.threshold,c.options)}. Then queue one burst: ${attachSpell(c,m.onThreshold)}`;
  },
  modifyProjectiles:(m,c)=>{
    if(m.kind!=="modifyProjectiles")return "Invalid returning projectile payload";
    c.details.push("Applies only to non-direct projectiles without an existing return behavior. Each enemy is hit at most once per phase; no second return. Damage/count modifiers are not applied twice. Source death removes its returning projectiles.");
    return `Make projectile spells return after their first landed hit or ${numberText(m.returning.maxTravelSeconds)} s outward travel. Return hits deal ${formatLevels(m.returning.percentages,c.options,"%")} of resolved outward damage.`;
  },
};
function describeDynamic(c:PrintContext) {
  const e=c.effect,p=e.parameters,stat=p.statGiven;
  if(!stat || !p.statBased)c.warnings.push("Dynamic effect needs statGiven and statBased to describe/apply its calculation.");
  if (/^elements\.[^.]+\.(control|increasedControl)$/.test(stat ?? "")) c.details.push("Matching Control adds absorption storage capacity and matching normal spell damage. Defaults: +20 capacity per point; +1% spell damage per 10 points. Each element’s conversion rates can be changed; this does not change absorption percentage, auto attacks, healing or shields.");
  c.details.push("Re-evaluated every 100 ms by remove → calculate → replace. The previous contribution is not added repeatedly; same-stat/flat-bonus amplifiers use a cleaned source excluding amplifier contributions. Negative computed base bonuses clamp to zero.");
  const operation=p.operation ?? "multiply", parameter=p.operationParameter ?? 0;
  const factor=typeof parameter === "number"?parameter:undefined;
  const factorText=factor!==undefined?numberText(factor):isBonusFlatStatSource(String(parameter))?`your bonus ${formatStatLabel(dynamicStatSourcePath(String(parameter)))} from other sources`:`your ${formatStatLabel(dynamicStatSourcePath(String(parameter)))}`;
  const source=p.statBased==="totalBonusFlatDamage"?"your total bonus flat damage from other sources":isBonusFlatStatSource(p.statBased ?? "")?`your bonus ${formatStatLabel(dynamicStatSourcePath(p.statBased!))} from other sources`:p.statBased==="constant"?"1":`your ${formatStatLabel(dynamicStatSourcePath(p.statBased ?? ""))}`;
  if(operation==="perMissingStatStep")return `Add ${factor!==undefined?primary(c,statUnit(stat),n=>factor*n/100):`${factorText} × ${primary(c,"%")}`} ${formatStatLabel(stat)} per full ${numberText(Math.max(1,p.step ?? 100))} ${source}.`;
  if(operation!=="multiply") {c.warnings.push(`Dynamic operation “${String(operation)}” is not implemented by the current calculator.`);return `Calculated base bonus is 0 (unsupported dynamic operation).`;}
  if(p.statBased==="constant" && factor!==undefined)return `Add ${primary(c,statUnit(stat),n=>Math.max(0,factor*n/100))} ${formatStatLabel(stat)} as the base dynamic contribution.`;
  if(factor!==undefined) {
    const largeMultiplier = e.values.some(n=>Math.abs(factor*n/100)>1) && !isBonusFlatStatSource(p.statBased ?? "");
    return `Add max(0, ${largeMultiplier ? `${primary(c,"",n=>factor*n/100)} × ${source}` : `${primary(c,"%",n=>factor*n)} of ${source}`}) as bonus ${formatStatLabel(stat)}.`;
  }
  return `Add max(0, ${source} × ${factorText} × ${primary(c,"%")}) as bonus ${formatStatLabel(stat)}.`;
}
/** Exhaustive act vocabulary; no lookup of relic id/name/fantasy description. */
export const ACT_DESCRIPTION_FORMATTERS: Record<RelicAct,(context:PrintContext)=>string> = {
  addFlatStat:c=>{
    const p=c.effect.parameters,stat=p.stat ?? p.statGiven;
    if(!stat)c.warnings.push("addFlatStat has no destination stat.");
    const unit=statUnit(stat),negative=c.options.value !== undefined ? typeof c.options.value==="number" && c.options.value<0 : c.options.level!==undefined && c.options.rankMode!=="inline" ? (c.effect.values[Math.min(c.effect.values.length-1,c.options.level-1)] ?? 0)<0 : c.effect.values.every(n=>n<=0)&&c.effect.values.some(n=>n<0);
    const amount=c.effect.amount ? formatRuleValue(c.effect.amount,c.options) : primary(c,unit,negative?Math.abs:n=>n);
    if (["onDelete","onDisactivate","onDestroy"].includes(c.effect.trigger)) return `Reverse this source's recorded ${formatStatLabel(stat)} contribution; nominal rank value ${primary(c,unit)} (fallback subtracts this value if no tracked contribution exists).`;
    if (stat === "projectiles_auto_aim") {
      c.details.push("Numeric permission: above 0 enables homing for travelling auto-attack and spell projectiles; default 0 is off. Source removal reverses its own contribution. No instant/direct delivery or return-to-caster change.");
      return c.effect.values.every(value => value > 0) ? "Enable projectile auto-aim while equipped." : `Add ${primary(c)} projectile auto-aim permission (enabled above 0).`;
    }
    if (stat === "projectiles_auto_aim_rotating_speed") {
      c.details.push("Degrees per active second, additive across sources. Requires auto-aim permission. Turn by the shortest angle without overshooting; an exact 180° tie turns clockwise. Preserve the intended target despite scatter; a dead/missing target is replaced by the nearest enemy. Free-aim shots seek the nearest enemy to the projectile. Return flight, travel speed, damage and lifetime stay separate; Haste does not increase this rate.");
      return `Projectiles turn toward enemies at up to ${primary(c,"°/s")}.`;
    }
    const categoryNotes: Record<string,string> = {"haste": "General ability-haste points. Add once to every matching projectile, area/aura and healing/shielding spell haste source, plus explicit elemental cooldown conversion. Shortens existing haste-scaled spell/effect cooldowns; does not speed projectile travel, cast time, aura pulses, buffs or DoT ticks.", "increasedHaste": "Percentage increase of your general Haste stat, not additional haste points. The resulting general Haste then adds once to matching specialized haste points at cooldown resolution; this does not multiply category haste.", "increasedProjectileSpellDamage": "Applies only to projectile-spell damage. Adds to global increased spell damage before its damage multiplier; does not strengthen auto attacks, area hits or Ignite a second time.", "increasedProjectileSpellSpeed": "Speeds up spell projectiles after their data-defined speed scaling. Does not change auto-attack speed or direct area/ailment hits.", "projectileSpellHaste": "Ability-haste points for projectile spells only. Adds to global haste and any independently matching support haste; not a flat percentage cooldown reduction.", "reducedProjectileSpellScatter": "Reduces the total projectile scatter cone by this percentage (total reduction capped at 100%). A single projectile stays centered; circle launch origins still separate multiple shots.", "additionalAoeSpellRadius": "Adds meters to area/aura radius before global and area radius percentages. Does not increase projectile targeting range or turn owner-only support auras into allied healing.", "increasedAoeSpellRadius": "Adds to global increased spell range when calculating area/aura radius. Does not increase ordinary target-search range.", "increasedAoeSpellDamage": "Applies to area/aura offensive packets only; adds to global increased spell damage. Does not empower owner healing/shield amounts or re-scale ongoing Ignite.", "aoeSpellHaste": "Ability-haste points for area/aura spells. Adds to global haste and matching support haste; does not affect projectile spells or aura pulse intervals.", "additionalAoeSpellHits": "Adds target hits to area spells and offensive aura pulses, with a minimum total of one. Owner effects still happen once per cast or pulse, not once per extra hit.", "increasedHealingSpellEffect": "Increases HP offered by ordinary/relic spell effects, including aura pulses, before general Healing Power. Does not empower regeneration, lifesteal or direct relic resource conversions; healing permission still applies.", "increasedShieldingSpellEffect": "Increases spell-granted ordinary, temporary and elemental shield amounts. Does not multiply hard spell-counter charges or non-spell shield conversions.", "supportSpellHaste": "Ability-haste points for spells with a healing or numeric-shield effect (including aura effects). Adds to general haste and the matching projectile/area category once, even if the spell both heals and shields.", "increasedSupportSpellDuration": "Lengthens healing/shielding aura lifetimes and spell-created timed temporary/elemental shields. Does not change pulse interval, ordinary untimed shield lifetime, hard-counter charges or cosmetic animation duration."};
    if (/^elements\.[^.]+\.(control|increasedControl)$/.test(stat ?? "")) c.details.push("Matching elemental Control raises stored-power capacity and matching normal spell damage. Default conversion: +20 capacity per Control point and +1% spell damage per 10 points; each element’s conversion rates can be modified. It does not raise absorption percentage, auto-attack damage or healing/shield amounts.");
    if (/^elements\.[^.]+\.(resistance|increasedResistance)$/.test(stat ?? "")) c.details.push(resistanceRuleText());
    if (stat?.endsWith(".controlAbsorptionCapacityPerPoint")) c.details.push("Changes how much extra matching absorption capacity each positive Control point gives (default 20). It changes storage capacity, not damage absorption percentage.");
    if (stat?.endsWith(".controlSpellDamagePercentPerPoint")) c.details.push("Changes matching normal spell-damage percentage points per positive Control point (default 0.1). A value of 0.2 means +2% damage per 10 Control points. It adds to global/category increased spell damage once per component.");
    if (stat && categoryNotes[stat]) c.details.push(categoryNotes[stat]);
    if (stat === "can_regenerate_health") c.details.push("Normal HP regeneration is disabled while permission is 0 or below. This does not block healing spells, automatic relic healing, lifesteal or the healing caused by increased maximum HP.");
    if (stat === "maxHp" || stat === "increasedMaxHp") c.details.push("A genuine maximum-HP increase offers healing equal to the increase, using normal healing modifiers/prevention. A decrease only clamps HP above the new maximum; that assignment is not HP loss or damage. Reconstruction does not replay healing.");
    if (stat === "can_heal_by_spells") c.details.push("Non-regeneration healing can restore HP only while the total permission is above 0. At 0 or below, spells (including relic spells), direct relic effects, lifesteal and other external offers cannot restore HP; regeneration is unaffected. Healing offers are still processed for other effects.");
    if (stat === "regen_when_full_health") c.details.push("Above 0 allows HP-regeneration offers at full HP, producing overheal. At 0 or below, full-HP regeneration ticks are skipped entirely; no healing offer or excess is generated.");
    if (stat === "regen_mana_at_full_mana") c.details.push("Above 0 allows mana-regeneration offers at full mana. Default 0 (false) skips the whole full-mana pulse: no offer or overflow is generated. Other mana sources still offer normally; a pulse starting below maximum may overflow.");
    if (stat === "increasedHpRegenInterval" || stat === "increasedManaRegenInterval") c.details.push("Negative interval percentages make ticks faster; positive percentages make ticks slower. Default interval 1 s, minimum 0.05 s. Regeneration remains a per-second rate, so each pulse uses rate × actual interval.");
    if (stat === "hpRegen" || stat === "manaRegen" || stat === "increasedHpRegen" || stat === "increasedManaRegen") c.details.push("Regeneration is a rate per second, not an unscaled fixed amount each tick. Pulse amount uses the live tick duration; HP regeneration is then scaled by Healing Power.");
    if (stat === "soulShardDropChance") c.details.push("Requires the character’s Soul sight. On each credited enemy kill, roll the bonus chance independently for one extra Soul Shard, even if the ordinary drop is zero. The global Soul drop-chance multiplier applies; effective chance is capped at 100%.");
    if (stat === "omnivamp") c.details.push("Heal for this percentage of actual damage dealt by auto attacks, spells and ailment ticks. Healing Power applies; auto-attack lifesteal adds separately.");
    if(c.effect.trigger === "onEquipe") {
      const target=stat?PERCENT_STAT_TARGETS[stat]:undefined;
      const receivesPercent=Object.values(PERCENT_STAT_TARGETS).includes(stat ?? "");
      c.details.push(target
        ? `Adds to other percentage bonuses to ${formatStatLabel(target)}. The total percentage is calculated after flat bonuses.`
        : receivesPercent
          ? "Adds to other flat bonuses of the same type. Percentage bonuses are calculated afterward."
          : unit==="%"
            ? "Adds to other bonuses of the same type, in percentage points."
            : "Adds to other bonuses of the same type.");
      c.details.push("Removing this relic removes only the bonus it gives.");
    } else if(c.effect.trigger === "periodically") {
      c.details.push("This is one active flat modifier, not a repeated gain. Rechecked every 100 ms; its previous amount is removed and replaced. When its condition fails or the relic is removed, only this effect's contribution is removed.");
      if(unit==="%")c.details.push("The values are actual percentage points: 100 gives 100%, not 1%. Matching separate modifiers add together.");
    } else c.details.push("This stat change stays after the relic is removed.");
    if(c.effect.amount)c.details.push("The amount is resolved from this effect's safe formula using the selected trigger facts, current resources, or registered counters.");
    return `${negative?"Reduce":"Add"} ${formatStatLabel(stat)} by ${amount}${c.effect.amount ? "" : c.effect.values.some(n=>n<0)&&c.effect.values.some(n=>n>0)?" (signed changes by rank)":""}.`;
  },
  gainFlatAmountStat:c=>{
    const stat=c.effect.parameters.stat,resource=({hp:"HP",health:"HP",currentHp:"HP",mana:"mana",currentMana:"mana",shield:"shield",currentShield:"shield",spellShields:"spell shields",currentSpellShields:"spell shields"} as Record<string,string>)[stat ?? ""];
    if(!stat)c.warnings.push("gainFlatAmountStat has no destination stat.");
    if(resource==="HP")c.details.push("HP cannot exceed your maximum HP. Healing Power scales the offer. This relic effect cannot restore HP while spell/external healing permission is disabled; healing-attempt processing still runs, but blocked healing creates no overheal.");
    else if(resource==="mana")c.details.push("Mana cannot exceed your maximum mana.");
    else if(resource==="shield")c.details.push("Shield cannot exceed your available shield capacity.");
    else if(resource==="spell shields")c.details.push("Spell shields cannot exceed your maximum spell shields.");
    else c.details.push("This stat change stays after the relic is removed.");
    const amount=c.effect.amount ? formatRuleValue(c.effect.amount,c.options) : primary(c,"",n=>Math.max(0,n));
    if(c.effect.amount)c.details.push("The amount is resolved from this effect's safe formula using the current trigger facts; rank values inside the formula scale by relic level.");
    return resource?`Restore ${amount} ${resource}.`:`Increase ${formatStatLabel(stat)} by ${amount}${c.effect.amount ? "" : statUnit(stat)}.`;
  },
  extraAutoAttack:c=>{c.details.push("This action queues exactly one extra auto attack after 50 ms. Its values array is not used as an attack count; the extra attack uses the ordinary attack pipeline/counter rules.");return "Queue one extra auto attack after 50 ms.";},
  grantStacks:c=>`Grant ${primary(c)} ${c.effect.parameters.stackId ?? "named"} stacks to ${c.effect.parameters.stackRelicId ?? "the recipient relic"}, up to its contribution cap; keep its objective progress.`,
  modifyHealingBasedOnStack:c=>{
    c.details.push("Evaluated before HP is restored. Reads the current creature-wide stack pool in effect order. Absorption is capped at100%; actual healing and overheal are computed afterward. Reading does not consume stacks.");
    return `${c.effect.parameters.healingMode==="absorb"?"Absorb":"Increase"} received healing by ${primary(c,"%")} per ${(c.effect.parameters.stackId ?? "named").replace(/[-_]/g," ")} stack.`;
  },
  giveStatsBasedOnStat:describeDynamic,
  giveStatsBasedOnStack:c=>{
    const p=c.effect.parameters,stat=p.statGiven,source=`${(p.stackId ?? "named").replace(/[-_]/g," ")} stack${p.stackRelicId ? ` from ${p.stackRelicId}` : ""}`;
    if(!p.stackId || !stat || p.operation!=="multiply")c.warnings.push("Stack-based action requires stackId, statGiven and operation:multiply.");
    c.details.push("Reads the creature-wide identified stack pool; an optional stackRelicId selects one contributor. Progress and display names are not stacks. Values are literal units per stack, not divided by100. Reading never consumes stacks. Removing a contributor subtracts only its own stacks and refreshes remaining effects.");
    if(c.effect.trigger==="onEquipe"){
      if((stat ?? "").split(".").some(k=>k.startsWith("current")))c.warnings.push("Equip stack-based effects cannot maintain a current resource pool; use a completed-event resource trigger.");
      c.details.push("One live, relic-owned contribution: recalculate on stack changes, equip/removal, restore and upgrade; conditions/rules are also refreshed every 100 ms in active combat. Apply only the delta, not another cumulative grant. Removing either this effect's owner or its referenced stack owner removes/recalculates the contribution. Rank upgrades rebase the entire stack-derived bonus to the new coefficient; genuine maximum-HP increases offer normal healing equal to the increase, while maximum-mana increases do not refill mana; reconstruction does not replay heals.");
      if(stat==="attackDamage")c.details.push("Adds to the Physical base component of basic attacks, not implicitly to spells.");
      if(/^elements\.[^.]+\.flatDamage$/.test(stat ?? ""))c.details.push("Adds matching normal attack damage and follows existing elemental increased-flat scaling/capacity consumers. Ordinary spells do not implicitly add this stat; explicit stat/totalBonusFlatDamage formulas may read it.");
      return `Each ${source} grants ${primary(c,statUnit(stat))} ${formatStatLabel(stat)}.`;
    }
    if(stat==="currentMana")c.details.push("Restore current mana, never maximum mana. Cannot exceed your maximum; a full pool wastes this event's restoration but keeps all completed stacks.");
    else if(stat==="currentHp")c.details.push("Direct relic healing uses Healing Power, not spell-only healing strength. Healing permission/capacity apply; restoration cannot revive the dead. Per-effect-node lineage counters bound resource-action replay to three activations per branch. Stack objectives still observe genuine self-generated heals; a comprehensive cross-relic loop policy remains deferred.");
    else if(stat==="currentShield")c.details.push("Gain untimed universal shield up to available capacity. Already gained resources are not undone on relic removal.");
    else if(stat==="currentSpellShields")c.details.push("Gain spell-counter charges up to capacity; fractional values follow the existing charge-pool handler.");
    else c.warnings.push("Event stack-based actions only restore supported current resource pools; use onEquipe for reversible stats.");
    c.details.push("Generators/objectives run first; this event then reads the newly completed count. Each performed auto attack, including delayed extra attacks, triggers this action exactly once. Already-restored resources are not reversed on removal. No extra resource grant is replayed on equip, restore or recalculation.");
    return `Restore ${primary(c)} ${formatStatLabel(stat)} per ${source}.`;
  },
  reduceCooldown:c=>{
    const p=c.effect.parameters,target=p.spellTarget ?? (p.spell==="last"?"lastSpellUsed":p.spell&&p.spell!=="all"?"specificSpell":"allSpells");
    const name=target==="lastSpellUsed"?"the exact last-used spell slot":target==="specificSpell"?`spell “${p.spell ?? "unspecified"}”`:"all ordinary and relic spells with active timers";
    if(target==="specificSpell"&&!p.spell)c.warnings.push("A specific-spell target is selected without a spell id.");
    c.details.push("Only active cooldowns are reduced; expired timers are unchanged, duplicate timer keys are handled once, and unused reduction is not banked.");
    if(c.effect.amount)c.details.push("The reduction amount is resolved from this effect's safe formula using the current trigger facts; rank values inside the formula scale by relic level.");
    const amount=c.effect.amount ? formatRuleValue(c.effect.amount,c.options) : p.amountMode === "baseCooldownPercent" ? `${primary(c,"%",n=>Math.min(100,Math.max(0,n)))} of its BASE cooldown (before haste/modifiers)` : primary(c," s",n=>Math.max(0,n)/1000);
    return `Reduce the remaining cooldown of ${name} by ${amount}.`;
  },
  castSpell:c=>c.effect.spell?attachSpell(c,c.effect.spell):"Cannot describe castSpell: embedded spell payload is missing.",
  dodgeHit:c=>{c.details.push("Sets dodged_hit = true for this one eligible incoming hit; does not set dodge chance to 100%, grant future invulnerability, or affect unrelated hits.");return "Dodge this specific incoming hit.";},
  structured:c=>{
    const m=c.effect.mechanic;
    if(!m){c.warnings.push("structured action has no mechanic payload.");return "Missing structured mechanic.";}
    const formatter=MECHANIC_DESCRIPTION_FORMATTERS[m.kind];
    if(!formatter){c.warnings.push(`Unsupported mechanic kind “${String(m.kind)}”; add its runtime and mechanical formatter.`);return `Unsupported structured mechanic “${String(m.kind)}”.`;}
    return formatter(m,c);
  },
  addHitDamageMark:c=>{
    const m=c.effect.hitDamage;
    if(!m){c.warnings.push("Hit-damage mark payload is missing.");return "Missing hit-time damage calculation.";}
    const counter=m.counter;
    const timing=counter?(counter.remainder??0)===0?`Every ${ordinal(counter.divisor)} landed ${counter.scope==="sameTarget"?"consecutive hit on the same target":"hit across targets"}`:`When landed-hit count modulo ${numberText(counter.divisor)} = ${numberText(counter.remainder ?? 0)}`:"On each eligible landed hit";
    const opts={...c.options,markValues:c.effect.values};
    c.details.push(`Applies to ${m.appliesTo==="any"?"auto attacks and spells":m.appliesTo==="spell"?"spells only":"auto attacks only"}. Amount is calculated from live caster/target/event state at impact BEFORE defensive mechanics, not snapshotted target HP at cast time. Incoming composition is checked once before this addition; later additions do not retroactively invalidate it.`);
    if(counter)c.details.push(`${counter.scope==="sameTarget"?"Switching landed targets resets this counter. ":""}Dodge/block do not advance its landed-hit counter; counter state is per source/effect.`);
    if(m.damageType==="true")c.details.push("True damage bypasses Shock amplification, absorption, damage reduction, durability, resistance and elemental barriers. It does NOT bypass dodge/block, universal shields or mana-before-life routing in the current runtime.");
    if(m.rules)c.details.push(`Additional hit-time rule: ${formatRule(m.rules,opts)}.`);
    return `${timing}, add max(0, ${formatRuleValue(m.formula,opts)}) as ${m.damageType==="true"?"true":elementLabel(m.element)} damage${m.rules?` only if ${formatRule(m.rules,opts)}`:""}.`;
  },
};
function mechanicFields(m:StructuredRelicMechanic):string[] {
  const fields:Record<StructuredRelicMechanic["kind"],string[]>={grantAlliesResource:["kind","resource","amount","rangeMeters","includeSelf","animation"],grantAlliesTimedBuff:["kind","id","name","durationSeconds","maxLevels","levelsPerApplication","stats","rangeMeters","includeSelf"],curseKiller:["kind","statusId","effectPercent","durationSeconds"],consumeStacksAndCast:["kind","stackId","spell"],firstHitDodge:["kind"],grantTimedBuff:["kind","id","name","durationSeconds","maxLevels","levelsPerApplication","stats"],maintainStatFormula:["kind","stat","amount"],applyDamageStatus:["kind","statusId","to","effectPercent","durationSeconds"],spreadDamageStatus:["kind","statusId","rangeMeters","targets"],castFormulaSpell:["kind","amount","spell","cooldown"],armAutoChain:["kind","charges","bounces","rangeMeters"],gainRoomReward:["kind","currency","amount"],modifyEnemyReward:["kind","currency","percentages"],preventDeath:["kind","group","invulnerabilitySeconds","cooldown","healthPercent","manaPercent"],grantInvulnerability:["kind","durationSeconds","cooldown"],gainResourceByFormula:["kind","resource","element","amount","cooldown"],refundManaCost:["kind","percentages"],absorbHitDamage:["kind","percentages"],gainResource:["kind","resource","amount","cooldown"],echoSpell:["kind","delaySeconds","cooldown","percentages","maxDepth"],addStatus:["kind","status","onThreshold","maxDepth"],grantTemporaryShield:["kind","amount","durationSeconds","cooldown"],grantElementalShield:["kind","element","amount","durationSeconds","cooldown"],gainResourceFromEvent:["kind","resource","amount","cooldown"],accumulateEvent:["kind","event","threshold","onThreshold","cooldown","maxDepth"],modifyProjectiles:["kind","returning"],sequence:["kind","steps"]};
  return fields[m.kind] ?? [];
}
export function describeRelicEffect(effect:RelicEffect,input:DescriptionContext = {}):RelicEffectDescription {
  const options=normalizeDescriptionContext(input),details:string[]=[],warnings=unknownFields(effect,Object.keys(effectFields),"effect");
  if(options.rankMode==="inline")options.rankTokens=[];
  warnings.push(...unknownFields(effect.parameters,Object.keys(parameterFields),"effect.parameters"));
  const usedParameters=new Set(actionParameterFields[effect.act] ?? []);
  if(effect.condition){
    warnings.push(...unknownFields(effect.condition,["type","parameters"],"effect.condition"));
    warnings.push(...unknownFields(effect.condition.parameters,conditionParameterFields[effect.condition.type] ?? [],"effect.condition.parameters"));
  }
  for(const key of Object.keys(effect.parameters ?? {}))if(key in parameterFields && !usedParameters.has(key))warnings.push(`effect.parameters.${key} is not used by this action/condition; it is not included as an active effect.`);
  if(!Array.isArray(effect.values) || !effect.values.length || !effect.values.every(Number.isFinite))warnings.push("effect.values must be a nonempty finite rank array; incomplete data must not be presented as a verified effect.");
  const context:PrintContext={effect,options,details,warnings},formatter=ACT_DESCRIPTION_FORMATTERS[effect.act];
  const action=formatter?formatter(context):`Unsupported action “${String(effect.act)}”.`;
  if(!formatter)warnings.push(`No mechanical formatter for action “${String(effect.act)}”.`);
  let timing=TRIGGER_DESCRIPTIONS[effect.trigger] ?? `Unsupported trigger “${String(effect.trigger)}”`;
  if(!TRIGGER_DESCRIPTIONS[effect.trigger])warnings.push("This trigger has no registered mechanical formatter; its runtime dispatch must be checked.");
  // This action modifies the offer; actual-HP objectives remain a separate onHeal track.
  if(effect.trigger==="onHealingAttempt" && effect.act==="modifyHealingBasedOnStack")timing="When you receive a healing offer";
  if(effect.mechanic?.kind==="refundManaCost" && effect.trigger==="onSuccessfulSpellCast")timing="After you successfully cast an original spell";
  if(effect.trigger==="periodically" && effect.mechanic?.kind==="gainResourceByFormula")timing="On each active 1-second periodic update";
  if(effect.trigger==="periodically" && ["giveStatsBasedOnStat","addFlatStat"].includes(effect.act))timing="Continuously while equipped";
  if(effect.trigger==="periodically" && ["gainFlatAmountStat","reduceCooldown"].includes(effect.act) && effect.periodicIntervalSeconds?.length) {
    timing=`Every ${formatLevels(effect.periodicIntervalSeconds,options," s")}`;
    details.push(effect.periodicIntervalPolicy==="fixed" ? "This periodic trigger scales by relic rank but ignores Haste and all spell cooldown-reduction stats." : "This periodic trigger scales by relic rank and is shortened by Haste only. Spell cooldown-reduction stats do not affect it.");
  }
  if(effect.internalCooldownSeconds?.length) {
    details.push(effect.internalCooldownPolicy==="fixed"
      ? `After a successful activation, this effect waits ${formatLevels(effect.internalCooldownSeconds,options," s")} before it can run again. The cooldown is fixed and ignores Haste and cooldown reduction.`
      : `After a successful activation, this effect waits ${formatLevels(effect.internalCooldownSeconds,options," s")} before it can run again. The cooldown scales with normal Haste and cooldown modifiers.`);
  }
  if(effect.act==="castSpell" && effect.spell && !effect.spell.aura?.persistent) {
    timing=effect.trigger==="periodically"?`Automatically, every ${formatLevels(effect.spell.cooldown,options," s")} base cooldown`:`${timing} (base cooldown ${formatLevels(effect.spell.cooldown,options," s")})`;
    details.push(effect.spell.modifierPolicy?.cooldown==="fixed" ? "Spell cooldown scales only by this relic's rank and ignores haste, flat cooldown reduction and reduced cooldown; the automatic cast scheduler has a 0.1 s minimum." : "Spell cooldown is scaled by haste, flat cooldown reduction and reduced cooldown; the automatic cast scheduler has a 0.1 s minimum. Rank values are base definition values, not live adjusted timers.");
    if(structuredTriggers.has(effect.trigger))details.push("The first qualifying event is retained while pending; new events on cooldown or while pending are ignored. A failed pending cast waits for live targets/costs/conditions.");
  }
  if(effect.act==="castSpell" && effect.spell?.aura?.persistent)timing=effect.spell.aura.healthSafety?"Intrinsic while equipped; automatically pauses at its HP safety threshold":"Continuously while equipped (intrinsic skill; cannot toggle off)";
  const damageRule = effect.rules && (JSON.stringify(effect.rules).includes('"damage"') || JSON.stringify(effect.rules).includes('"damageAmount"'));
  if (damageRule) {
    details.push("Damage conditions select a calculation phase, element and normal/true nature explicitly. Reduced means flat/percentage reduction only. Percentage thresholds name their reference. Unavailable phases fail, including under NOT; only explicit zero-valued available phases compare as zero.");
    if (effect.act!=="addHitDamageMark" && (!structuredTriggers.has(effect.trigger) || ["onSuccessfulSpellCast","onSpellCast","onManaSpent","onAilmentApplied","onHealingAttempt","onHeal","onOverheal"].includes(effect.trigger))) warnings.push("This trigger does not supply a resolved damage snapshot to ordinary effect rules. A damage condition cannot infer one from another event.");
  }
  if(effect.trigger==="onSuccessfulSpellCast" && effect.mechanic && !["grantTimedBuff","castFormulaSpell","grantInvulnerability","refundManaCost","gainResource","gainResourceByFormula","gainResourceFromEvent","grantTemporaryShield","grantElementalShield","accumulateEvent"].includes(effect.mechanic.kind))warnings.push("Successful-cast actions have a payment receipt, not a projectile volley or resolved hit.");
  if(effect.mechanic?.kind==="refundManaCost" && (effect.act!=="structured" || effect.trigger!=="onSuccessfulSpellCast"))warnings.push("Mana-cost refunds require the successful-cast payment receipt, not a volley/hit/pulse trigger.");
  const baseCondition=basicCondition(effect,options),conditionLines:string[]=[];
  const ignoresBase=effect.act==="addFlatStat" && ["onEquipe","onDelete","onDisactivate","onDestroy"].includes(effect.trigger);
  if(baseCondition) {
    if(ignoresBase)warnings.push(`Declared condition is NOT checked by this addFlatStat lifecycle path: ${baseCondition}.`);
    else conditionLines.push(baseCondition);
  }
  if(effect.rules) {
    if(rulesAreUsed(effect))conditionLines.push(formatRule(effect.rules,options));
    else warnings.push(`effect.rules is not evaluated by this action/trigger path: ${formatRule(effect.rules,options)}.`);
  }
  const bonuses=(effect.conditionalBonuses ?? []).map(b=>{
    const virtual:RelicEffect={...effect,condition:b.condition,parameters:effect.parameters,values:b.values,rules:undefined};
    return `${effect.act==="giveStatsBasedOnStat"?"Independently add":"Declared but NOT applied:"} ${formatLevels(b.values,options,statUnit(effect.parameters.statGiven ?? effect.parameters.stat))} ${formatStatLabel(effect.parameters.statGiven ?? effect.parameters.stat)} when ${basicCondition(virtual,options) ?? "always"}`;
  });
  if(bonuses.length) {
    if(effect.act!=="giveStatsBasedOnStat")warnings.push("conditionalBonuses are only implemented by giveStatsBasedOnStat; they are not applied by this action.");
    else details.push("Matching conditional bonuses add together independently; they can apply even when the base condition fails. Base condition gates the base calculation only.");
  }
  if(effect.act==="castSpell"&&!effect.spell)warnings.push("castSpell requires an embedded spell JSON definition.");
  if(isCompletedResourceGain(effect))details.push("Restores only your resource pool after this completed event. Conditions and event rules use the real event context; per-effect-node counters allow up to three activations per branch. Full pools do not bank a later gain.");
  if(!isCompatibleEffectPath(effect.trigger,effect))warnings.push(`The current runtime has no listed ${effect.trigger} → ${effect.act} execution path. This text describes declared data, not an activated mechanic.`);
  const presentationStat=effectPresentationStat(effect);
  if (/^elements\.[^.]+\.(resistance|increasedResistance)$/.test(presentationStat ?? "")) details.push(resistanceRuleText());
  if(presentationStat && !["constant","missingMana","totalBonusFlatDamage"].includes(presentationStat) && !presentationStat.startsWith("autoAttacksPerformedNumber.") && !Object.prototype.hasOwnProperty.call(STAT_INFO,presentationStat))warnings.push(`Stat “${presentationStat}” has no registered presentation metadata; its unit is not assumed.`);
  if(effect.spell && effect.act!=="castSpell")warnings.push("The embedded spell field is not executed by this action; structured threshold spells belong in mechanic.onThreshold.");
  if(effect.hitDamage && effect.act!=="addHitDamageMark")warnings.push("hitDamage is ignored because act is not addHitDamageMark.");
  const m=effect.mechanic;
  if(m) {
    warnings.push(...unknownFields(m,mechanicFields(m),"mechanic"));
    if(effect.act!=="structured")warnings.push("mechanic payload is not used because act is not structured.");
    if(!structuredTriggers.has(effect.trigger) && !(["maintainStatFormula","modifyEnemyReward"].includes(m.kind)&&effect.trigger==="periodically") && !(m.kind==="firstHitDodge"&&effect.trigger==="onIncomingHit") && !(m.kind==="gainResourceByFormula" && isFormulaResourceTrigger(effect.trigger)) && !(m.kind==="preventDeath" && effect.trigger==="onBeforeDeath") && !(m.kind==="grantInvulnerability" && effect.trigger==="periodically") && !(["grantAlliesResource","grantAlliesTimedBuff","curseKiller","sequence"].includes(m.kind)&&effect.trigger==="onDeath"))warnings.push("Structured mechanics are not dispatched by this trigger in the current runtime.");
    if("amount" in m && !["gainResource","grantAlliesResource","gainResourceByFormula","maintainStatFormula","gainRoomReward","castFormulaSpell"].includes(m.kind))warnings.push(...unknownFields(m.amount,["event","percentages"],"mechanic.amount"));
    if(effect.trigger==="onDeath" && !["grantAlliesResource","grantAlliesTimedBuff","curseKiller","sequence"].includes(m.kind))warnings.push("Finalized death only executes immediate living-ally resource grants, ally buffs, or killer curses; normal dead-caster spells and self restoration do not execute.");
    if(m.kind==="grantAlliesResource")warnings.push(...amountDescriptionWarnings(m.amount,"mechanic.amount"));
    if(m.kind==="consumeStacksAndCast" && (m.spell.type!=="projectile" || m.spell.damageClass==="secondary"))warnings.push("Bank release requires a primary projectile spell.");
    if(m.kind==="absorbHitDamage" && !["onBlock","onDodge","onSpellHit","onDamageDealt","onDamageAbsorbed","onDamageReduced","onShieldDamageTaken","onShieldBroken","onHpDamageTaken"].includes(effect.trigger))warnings.push("This mechanic needs a per-hit result, which this event does not provide.");
    if(m.kind==="addStatus")warnings.push(...unknownFields(m.status,["id","name","element","durationSeconds","stacksPerHit","threshold","consume"],"mechanic.status"));
    if(m.kind==="modifyProjectiles")warnings.push(...unknownFields(m.returning,["percentages","maxTravelSeconds"],"mechanic.returning"));
    if(m.kind!=="modifyProjectiles")details.push("Each unique owner/relic/effect node may activate three times per descendant branch. Different nodes have independent counters; no global depth cutoff. Legacy maxDepth fields are retained for compatibility but do not override this policy.");
  }
  if(effect.act==="addHitDamageMark" && effect.hitDamage) {
    warnings.push(...unknownFields(effect.hitDamage,["id","appliesTo","element","damageType","formula","rules","counter","valueUnit","amountDescription"],"hitDamage"),...unknownFields(effect.hitDamage.counter,["key","scope","divisor","remainder"],"hitDamage.counter"));
    if(effect.hitDamage.counter && effect.hitDamage.counter.divisor<=0)warnings.push("The mark counter divisor is invalid; do not rely on the described cadence.");
  }
  if(["onActivate","onDisactivate","onUpgrade"].includes(effect.trigger))warnings.push("This lifecycle trigger is declared but has no general combat dispatch; describing it does not activate it.");
  if(effect.trigger==="onDestroy")warnings.push("The death handler currently checks only meta.cancelDeath; it does not dispatch a general onDestroy action.");
  if(effect.meta && Object.keys(effect.meta).length)warnings.push(`Metadata is not automatically an effect: ${Object.keys(effect.meta).join(", ")}. Verify the runtime consumer.`);
  if(options.value!==undefined && options.level===undefined && (effect.spell || m))warnings.push("Legacy scalar override is not a rank; nested values remain all-rank values. Pass level for a complete rank description.");
  return {summary:`${timing}: ${action}`,timing,action,conditions:conditionLines,bonuses,details:[...new Set(details)],warnings:[...new Set(warnings)],stat:presentationStat,level:options.level,rankValues:options.rankTokens ?? []};
}
/** Backward-compatible text APIs; new callers should pass an explicit rank context. */
export function printRelicEffect(effect:RelicEffect,input?:DescriptionContext|number|"X") {const d=describeRelicEffect(effect,normalizeDescriptionContext(input));return plainDescriptionText(d.summary,d.rankValues);}
export function printRelicCondition(effect:RelicEffect,input:DescriptionContext = {}) {const d=describeRelicEffect(effect,input);return d.conditions.length?plainDescriptionText(`Condition: ${d.conditions.join(" AND ")}`,d.rankValues):null;}
export function printRelicConditionalBonuses(effect:RelicEffect,input:DescriptionContext = {}) {const d=describeRelicEffect(effect,input);return d.bonuses.map(text=>plainDescriptionText(text,d.rankValues));}
/** Deprecated: only primary-value units; never use as a full multi-field rank description. */
export function relicEffectLevelSuffix(effect:RelicEffect) {
  if(effect.act==="castSpell")return effect.spell?.aura?.persistent?" (intrinsic skill)":" s base cooldown";
  if(effect.act==="reduceCooldown")return effect.parameters.amountMode==="baseCooldownPercent"?"% of base cooldown":" ms reduction";
  // Ranked condition thresholds are independent from the primary effect unit.
  if(effect.act==="dodgeHit")return " (dodge marker; see condition threshold)";
  if(effect.act==="addHitDamageMark")return effect.hitDamage?.valueUnit==="percent"?"% formula coefficient":"";
  if(effect.act==="structured")return " (primary marker; see mechanical description)";
  if(effect.act==="giveStatsBasedOnStat")return "% formula coefficient";
  return statInfoFor(effect.parameters.stat ?? effect.parameters.statGiven).unit;
}
