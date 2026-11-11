import { getSpellScalingProfile } from "@/lib/spellCategories";
import type { SpellCondition, SpellEffect } from "@/lib/spellSystem";
import type { RelicSpellDefinition, SpellAmount } from "@/lib/relicSpellTypes";
import { elementLabel, eventLabel, formatAmount, formatLevels, formatRule, formatStatLabel, normalizeDescriptionContext, numberText, plainDescriptionText, resourceLabel, statUnit, unknownFields, type DescriptionContext, type RankValueToken } from "@/lib/descriptions/formatters";

export type SpellDescription = { summary: string; details: string[]; conditions: string[]; warnings: string[]; rankValues: RankValueToken[] };
export type SpellEffectDescription = { text: string; warnings: string[]; rankValues: RankValueToken[] };
const spellFields: Record<keyof RelicSpellDefinition,true> = {damageClass:true,secondaryScaling:true,id:true,name:true,description:true,type:true,cooldown:true,modifierPolicy:true,targeting:true,delivery:true,resourceSelection:true,rules:true,damage:true,element:true,damages:true,projectileCount:true,scatterAngleDegrees:true,projectileSpread:true,launchPattern:true,hits:true,hitIntervalSeconds:true,radius:true,distanceUnit:true,animation:true,center:true,aura:true,costs:true,castCondition:true,conditionalBonuses:true,effects:true};
const spellEffectFields: Record<keyof SpellEffect,true> = {act:true,values:true,amount:true,condition:true,bonusEffectForCondition:true,parameters:true};
const spellTypes: Record<RelicSpellDefinition["type"],string> = {projectile:"projectile spell",aoe:"area spell",aura:"aura",instant:"instant spell"};
const targetNames: Record<RelicSpellDefinition["targeting"]["mode"],string> = {self:"yourself",nearestEnemy:"the nearest eligible enemy",randomEnemy:"one random eligible enemy",allEnemies:"all eligible enemies",eventTarget:"the retained event target (must be a living enemy)"};
const spellConditionOperators:Record<SpellCondition["type"],string>={statIsLessThanNumber:"<",statIsGreaterThanNumber:">"};
export function printSpellCondition(condition: SpellCondition | SpellCondition[] | undefined, context: DescriptionContext = {}): string {
  if (!condition) return "always";
  return (Array.isArray(condition)?condition:[condition]).map(c=>c.rules ? formatRule(c.rules,{...context,rankMode:"selected",level:1}) : `${formatStatLabel(c.parameters?.stat)} ${spellConditionOperators[c.type] ?? `unsupported comparison ${c.type}`} ${numberText(c.parameters?.number)}${statUnit(c.parameters?.stat)}`).join(" AND ") || "always";
}
export function amountDescriptionWarnings(amount: SpellAmount | undefined, path: string): string[] {
  if (amount === undefined) return [];
  if (typeof amount === "number") return Number.isFinite(amount)?[]:[`${path} is nonfinite.`];
  if (Array.isArray(amount)) return amount.every(Number.isFinite)?[]:[`${path} contains invalid numeric values.`];
  const warnings=unknownFields(amount,["stat","context","percentages","flat"],path);
  if (!amount || typeof amount !== "object" || !("percentages" in amount) || !Array.isArray(amount.percentages) || !("stat" in amount || "context" in amount)) warnings.push(`${path} is not a supported amount expression.`);
  else {
    if (!amount.percentages.every(Number.isFinite) || amount.flat?.some(n=>!Number.isFinite(n))) warnings.push(`${path} contains nonfinite coefficients.`);
    if ("stat" in amount && "context" in amount) warnings.push(`${path} declares both stat and context; runtime context takes precedence.`);
  }
  return warnings;
}
type EffectFormatter = (effect: SpellEffect, context: DescriptionContext) => string;
const spellEffectFormatters: Record<SpellEffect["act"],EffectFormatter> = {
  gainHealth:(e,c)=>`Restore ${formatAmount(e.amount ?? e.values,c)} HP to the owner (Spell-only healing strength and then Healing Power scale the offer; spell/external healing permission can prevent HP restoration without suppressing other spell effects or healing-offer processing; cannot revive a dead creature)`,
  loseHealth:(e,c)=>`Remove ${formatAmount(e.amount ?? e.values,c)} HP from the owner`,
  gainSpellShields:(e,c)=>`Gain ${formatAmount(e.amount ?? e.values,c)} spell-shield charges, up to capacity; each charge deletes one incoming spell (including echoes), preventing its damage, on-hit effects and return`,
  gainMana:(e,c)=>`Restore ${formatAmount(e.amount ?? e.values,c)} mana to the owner`,
  gainShield:(e,c)=>`Gain ${formatAmount(e.amount ?? e.values,c)} ordinary shield, scaled by shielding-spell strength and limited by shield capacity`,
  gainTemporaryShield:(e,c)=>`Gain ${formatAmount(e.amount ?? e.values,c)} temporary universal shield for ${numberText(e.parameters?.durationSeconds ?? 5)} s (shielding-spell strength and support duration modifiers apply; independent expiring tranches; removing its relic source removes its remaining shield)`,
  gainElementShield:(e,c)=>`Gain ${formatAmount(e.amount ?? e.values,c)} ${elementLabel(e.parameters?.element)}-only barrier for ${numberText(e.parameters?.durationSeconds ?? 5)} s (shielding-spell strength and support duration modifiers apply; same source refreshes; before universal shields; true damage bypasses)`,
  removeDamageStatus:e=>`Remove ${e.parameters?.ailmentId ? `the ${e.parameters.ailmentId} damage status` : "all incoming damage-amplifying statuses"} from the owner (not a universal ailment cleanse)`,
  changeStat:(e,c)=>`Change ${formatStatLabel(e.parameters?.stat)} by ${e.amount !== undefined ? formatAmount(e.amount,c) : formatLevels(e.values,c,statUnit(e.parameters?.stat))} (persistent stat write, not an automatically expiring buff)`,
};
export function describeSpellEffect(effect: SpellEffect, input: DescriptionContext = {}): SpellEffectDescription {
  const context=normalizeDescriptionContext(input), warnings=unknownFields(effect,Object.keys(spellEffectFields),"spellEffect");
  if(context.rankMode==="inline")context.rankTokens ??= [];
  const formatter=spellEffectFormatters[effect.act];
  let text=formatter ? formatter(effect,context) : `Unsupported spell-effect act “${String(effect.act)}”`;
  if (!formatter) warnings.push("Add its formatter and verify that the executor supports this spell-effect act.");
  warnings.push(...unknownFields(effect.parameters,["stat","element","durationSeconds","ailmentId"],"spellEffect.parameters"),...amountDescriptionWarnings(effect.amount ?? effect.values,"spellEffect.amount"));
  if (effect.act === "gainElementShield" && !effect.parameters?.element) warnings.push("No barrier element is declared; the executor does not grant this barrier.");
  if (effect.act === "changeStat" && !effect.parameters?.stat) warnings.push("No destination stat is declared; the executor does not apply this stat change.");
  if (effect.condition) {
    if (effect.bonusEffectForCondition?.length) text+=`. Add ${formatLevels(effect.bonusEffectForCondition,context)} to that amount when ${printSpellCondition(effect.condition,context)}; the base effect is NOT gated by this condition`;
    else text+=". Its condition does not suppress the base effect; no conditional bonus amount is declared";
    if ((Array.isArray(effect.condition)?effect.condition:[effect.condition]).some(c=>!!c.rules)) warnings.push("SpellEffect condition rules evaluate with caster-only context at rank 1, not the relic rank.");
  }
  if (effect.act === "removeDamageStatus" && effect.bonusEffectForCondition?.some(n=>n!==0)) warnings.push("The cleanse ignores its numeric amount/conditional bonus; values are not a cleanse magnitude.");
  return {text,warnings,rankValues:context.rankTokens ?? []};
}
export function describeRelicSpell(spell: RelicSpellDefinition, input: DescriptionContext = {}): SpellDescription {
  const context=normalizeDescriptionContext(input), details:string[]=[],conditions:string[]=[],warnings=unknownFields(spell,Object.keys(spellFields),"spell");
  if(context.rankMode==="inline")context.rankTokens ??= [];
  const profile=getSpellScalingProfile(spell);
  if(spell.damageClass!=="secondary" && !spell.aura?.persistent)details.push("Cooldown uses general Haste plus all matching category Haste points, added once before the ability-haste formula. Haste does not change projectile travel speed, cast time, aura pulse intervals or DoT tick speed.");
  if (spell.damageClass!=="secondary" && profile.type === "projectile") details.push("Projectile-only damage, speed, haste and scatter modifiers apply; projectile count still uses shared count modifiers.");
  if (spell.damageClass!=="secondary" && profile.area) details.push(spell.aura?.periodicDamage?"Area/aura damage and radius bonuses apply. Extra hits/projectiles do not multiply DoT. Tick and owner-hit intervals are fixed, not Haste-scaled.":"Area/aura damage, radius, haste and extra-hit modifiers apply. Extra hits do not repeat owner benefits.");
  if (profile.support) details.push("Healing/shielding spell haste applies once, even when both effects are present. Spell-only healing/shield strength and eligible support duration modifiers apply; general healing permission and Healing Power still apply to HP.");
  if(spell.damageClass==="secondary"){
    details.push("Secondary damage: no outgoing added/increased/Control damage, marked-hit bonuses, crits, ailments, lifesteal or omnivamp. Hits use normal avoidance/defenses and can trigger eligible hit/damage/kill effects. Geometry/count/speed/hits/cooldown use authored values, not ordinary modifiers. Each effect node can activate three times per lineage branch; total depth is not capped.");
    for(const [key,amount] of Object.entries(spell.secondaryScaling??{})){details.push(`Explicit secondary ${key}: ${formatAmount(amount,context)}.`);warnings.push(...amountDescriptionWarnings(amount,`spell.secondaryScaling.${key}`));}
  }
  if(spell.secondaryScaling&&spell.damageClass!=="secondary")warnings.push("secondaryScaling is only used by secondary spells.");
  const mode=spell.targeting?.mode;
  const target=targetNames[mode] ?? `unsupported target mode “${String(mode)}”`;
  if (!targetNames[mode]) warnings.push("The target mode lacks mechanical-description coverage.");
  if (!spellTypes[spell.type]) warnings.push(`Unsupported spell type “${String(spell.type)}”; no type formatter.`);
  warnings.push(...unknownFields(spell.targeting,["mode","range","rules"],"spell.targeting"),...amountDescriptionWarnings(spell.damage,"spell.damage"));
  const radius=formatLevels(Array.isArray(spell.radius)?spell.radius:[spell.radius ?? 150],context,spell.distanceUnit === "meters"?" m":" world units");
  const center=spell.center === "caster" || mode === "self" ? "you" : "the first selected target";
  const explicitDamage=spell.damage !== undefined || !!spell.damages?.length;
  const damages=spell.damages?.map((d,i)=>{warnings.push(...unknownFields(d,["element","amount"],`spell.damages[${i}]`),...amountDescriptionWarnings(d.amount,`spell.damages[${i}].amount`));return `${formatAmount(d.amount,context)} ${elementLabel(d.element)} damage`;}).join(" + ")
    ?? `${formatAmount(spell.damage,context)} ${elementLabel(spell.element)} damage`;
  const costs=spell.costs?.length ? spell.costs.map((c,i)=>{warnings.push(...unknownFields(c,["resource","amount","mode","minimum"],`spell.costs[${i}]`),...(c.mode==="all"?[]:amountDescriptionWarnings(c.amount,`spell.costs[${i}].amount`)));if(c.mode==="all") {
      if(c.minimum!==undefined && (!Number.isFinite(c.minimum) || c.minimum<=0))warnings.push("All-pool cost minimum must be finite and positive.");
      return `all current spendable ${resourceLabel(c.resource)} (at least ${numberText(c.minimum ?? 1)}; not discounted)`;
    }
    if(c.mode!==undefined && c.mode!=="amount")warnings.push(`Unsupported cost mode “${String(c.mode)}”.`);
    if(c.minimum!==undefined)warnings.push("minimum is only supported on an all-pool cost; this cost fails preflight.");
    return `${formatAmount(c.amount,context)} ${resourceLabel(c.resource)}`;}).join(" + ") : "no resource cost";
  const packets=explicitDamage || spell.type === "projectile" || spell.type === "aoe";
  let summary=`${spell.name || spell.id} — ${spellTypes[spell.type] ?? spell.type}; selects ${target}${mode !== "self" && spell.targeting?.range !== undefined ? ` within ${numberText(spell.targeting.range)}${spell.distanceUnit === "meters"?" m":" world units"}` : mode !== "self"?" anywhere on the map":""}. `;
  if (spell.type === "aoe") summary+=`Base area radius: ${radius} around ${center}; hits eligible enemies. `;
  if (packets) summary+=`Base damage: ${damages}${spell.type === "projectile"?" per projectile hit":spell.type === "aura"?" per pulse hit":" per hit"}. `;
  else if(spell.aura?.periodicDamage)summary+=`Fire/elemental DoT: ${formatAmount(spell.aura.periodicDamage.amountPerSecond,context)} ${elementLabel(spell.aura.periodicDamage.element)} damage per second; each tick deals DPS × ${numberText(spell.aura.tickIntervalSeconds)}. No hits, crits, native ailments or on-hit triggers. `;
  else summary+="No offensive damage packets. ";
  if (spell.type === "projectile") summary+=`${formatLevels(spell.projectileCount ?? [1],context)} base projectile(s), ${spell.projectileSpread?.mode==="alternating"?`alternating left/right rays with ${numberText(spell.projectileSpread.stepDegrees)}° neighbor spacing (odd counts include center; even counts use half-step pairs)`:`${numberText(Math.max(0,Math.min(360,spell.scatterAngleDegrees ?? 0)))}° total scatter cone`}. `;
  if (spell.type === "aura") summary+=`Base aura radius ${radius}; ${spell.aura?.persistent?"intrinsic while equipped; no manual toggle":spell.aura?.durationMode==="indefinite"?"indefinite duration":"base duration "+formatLevels(spell.aura?.durationSeconds ?? [1],context," s")}, pulses every ${numberText(spell.aura?.periodicDamage?spell.aura.tickIntervalSeconds:Math.max(0.1,spell.aura?.tickIntervalSeconds ?? 1))} s. `;
  if (packets) summary+=`Base target hits: ${formatLevels(spell.hits ?? [1],context, "",n=>Math.max(1,Math.floor(n)))} hit(s) per target${spell.type === "aura"?" per pulse":""}. `;
  summary+=`Cost: ${costs}.`;
  if(spell.aura?.periodicDamage) {
    details.push("DoT uses spell/area/elemental Control bonuses once at DPS resolution, then partitions into fixed ticks. No dodge, block, resistance, absorption or reduction on DoT; shields/resources and invulnerability still apply. Haste does not change tick speed.");
    if(spell.aura.persistent)details.push("Intrinsic relic-granted skill: no manual cast, loadout slot, activation cost or repeated cast events.");
    details.push(`Only one aura in group ${spell.aura.uniqueGroup??spell.id} per creature. Recasting never duplicates damage or restarts payment/tick clocks.`);
    const upkeep=spell.aura.upkeep;if(upkeep)details.push(`Upkeep: ${formatAmount(upkeep.amount,context)} mana every fixed ${numberText(upkeep.intervalSeconds)} s, first payment one interval after activation. Normal mana-spending modifiers apply. Stops only when a scheduled full payment fails, not merely on reaching zero mana.`);
    const safety=spell.aura.healthSafety;if(safety)details.push(`Aura and owner-hit pause at or below ${numberText(safety.minimumPercent)}% HP; automatically resume above it, with fresh intervals and no paused catch-up.${safety.protectOwnerHit?" After normal defenses and resource routing, its own hit cannot lower HP below this floor; enemy hits remain unrestricted.":""}`);
    if(safety?.restartCooldownSeconds)details.push(`Switching off starts a fixed ${formatLevels(safety.restartCooldownSeconds,context," s")} internal restart cooldown, unaffected by Haste. Resumes only after the deadline AND HP recovery; removal/re-equip cannot bypass the combat lockout. Rank changes do not shorten an already-started deadline.`);
    const motion=spell.aura.visual?.breathing;if(motion)details.push(`Cosmetic breathing fire: outer ${motion.outerDegreesPerSecond.join("–")}°/s, opposite inner ${motion.innerDegreesPerSecond.join("–")}°/s at ${numberText(motion.innerScale*100)}% size; 0–${numberText(motion.sizePulsePercent)}% size pulse and ${motion.glowOpacity.map(n=>numberText(n*100)).join("–")}% glow over ${numberText(motion.periodSeconds)}s. Damage radius and tick speed are unchanged; reduced-motion uses static layers.`);
    const h=spell.aura.ownerHit;if(h)details.push(`Owner takes ${formatAmount(h.amount,context)} ${elementLabel(h.element)} self-hit every fixed ${numberText(h.intervalSeconds)} s, independent of Haste/cooldown modifiers. No outgoing bonuses, crit, ailments or leech. Dodge: ${h.canDodge?"allowed":"bypassed"}; block: ${h.canBlock?"allowed":"bypassed"}; spell-counter shields: ${h.canCounterSpell?"allowed":"bypassed"}. Normal mitigation and protective resource shields apply.`);
  }
  if(!spell.aura?.persistent)details.push(`Declared base cooldown: ${formatLevels(spell.cooldown,context," s")}.${spell.modifierPolicy?.cooldown==="fixed" ? " It scales by relic rank only and ignores haste, flat cooldown reduction and reduced cooldown." : " A castSpell effect schedules this value; normal cooldown modifiers apply."} One-shot threshold/echo casts do not start a second embedded-spell cooldown.`);
  if (packets && spell.damageClass!=="secondary") details.push("Damage packets are creature-owned spells: outgoing spell/elemental modifiers apply, then each impact uses the normal hit/defense pipeline. These base values are not live final damage.");
  if (packets && spell.damageClass!=="secondary") details.push("Matching elemental Control adds increased damage to normal spell components: default +1% per 10 Control points, using that element’s modifiable conversion rate. It adds to global/type increases once; true components, healing and shielding do not receive this Control bonus.");
  if (packets && (spell.hits?.some(n=>n>1))) details.push(`Hits are spaced by ${numberText(Math.max(0,spell.hitIntervalSeconds ?? 0.1))} s.`);
  if (spell.type === "projectile") {
    const scaling=spell.damageClass==="secondary"?undefined:spell.delivery?.speedScaling;
    details.push(`Projectile speed: ${numberText(Number.isFinite(spell.delivery?.speed)?Math.max(1,spell.delivery!.speed!):720)}${scaling?` × (1 + max(0, your ${formatStatLabel(scaling.stat)}) × ${formatLevels(scaling.percentages,context,"%")})`:""} world units/s.`);
    details.push(`Launch ${spell.delivery?.origin === "aboveTarget" ? `from above the target${spell.delivery.height !== undefined?` at height ${numberText(spell.delivery.height)} world units`:""}; target-bound flight` : `from the caster; ${spell.delivery?.flight === "targeted"?"target-bound flight":spell.delivery?.flight === "directional" || spell.projectileSpread?"directional flight":"default flight (one shot target-bound; automatic multi-shot circle directional)"}`}.`);
    const pattern=spell.launchPattern;
    if(spell.damageClass!=="secondary")details.push(spell.modifierPolicy?.projectileCount==="fixed" ? `Projectile count uses the authored rank value ${formatLevels(spell.projectileCount??[1],context)} only; additional and increased spell-projectile modifiers do not apply.` : `Projectile count uses max(1, floor((base + additional spell projectiles) × max(0, 1 + increased spell projectiles / 100))). ${spell.projectileSpread && !pattern?"Explicit alternating spread uses one shared caster origin; additional projectiles widen the stepped fan, not a circle of muzzle positions.":`One shot starts at the center; multiple shots use evenly spaced circle origins, base radius ${numberText(pattern?.radius ?? pattern?.spacing ?? 32)} world units, growing above ${numberText(Math.max(2,Math.floor(pattern?.baseCircleCapacity ?? 8)))} shots.`}`);
    if(spell.projectileSpread){
      warnings.push(...unknownFields(spell.projectileSpread,["mode","stepDegrees"],"spell.projectileSpread"));
      if(spell.projectileSpread.mode!=="alternating" || !Number.isFinite(spell.projectileSpread.stepDegrees) || spell.projectileSpread.stepDegrees<0 || spell.projectileSpread.stepDegrees>180)warnings.push("Spread requires alternating mode and a finite step between 0 and 180 degrees.");
      if(spell.scatterAngleDegrees!==undefined)warnings.push("Choose projectileSpread OR scatterAngleDegrees; runtime step spread wins if both are present.");
      details.push("Spread order: odd counts center, left/right pairs; even counts left/right half-step pairs. Reduced scatter shrinks the neighbor step for primary spells; outermost rays clamp at 180 degrees. Secondary spells keep their authored step.");
    }
    if (pattern && [pattern.points,pattern.separationDistance,pattern.minGroupIntervalMs].some(v=>v!==undefined)) warnings.push("launchPattern.points/separationDistance/minGroupIntervalMs are legacy fields ignored by the current circular launcher; they do not change spacing or batching.");
    warnings.push(...unknownFields(pattern,["pattern","radius","baseCircleCapacity","points","spacing","separationDistance","minGroupIntervalMs"],"spell.launchPattern"));
  } else if (spell.projectileCount || spell.scatterAngleDegrees !== undefined || spell.projectileSpread || spell.launchPattern) warnings.push("Projectile count/scatter/launch fields do not affect a non-projectile spell.");
  warnings.push(...unknownFields(spell.delivery,["origin","height","speed","speedScaling","visual","flight"],"spell.delivery"),...unknownFields(spell.delivery?.speedScaling,["stat","percentages"],"spell.delivery.speedScaling"));
  if (spell.damageClass!=="secondary" && (spell.type === "aoe" || spell.type === "aura" || spell.targeting?.range !== undefined || spell.animation)) details.push("Distances receive flat additional spell range and increased spell range before conversion to arena world units.");
  if (spell.type === "aura") {
    if(!spell.aura?.periodicDamage)details.push(`Aura ${spell.center === "target" && mode !== "self"?"stays at its cast location":"follows the owner"}. ${spell.aura?.stacking === "refresh"?"Recasts refresh this source without stacking or accelerating the pulse clock":"Aura instances stack"}. No missed-pulse catch-up burst.`);
    if(!spell.aura?.periodicDamage)details.push("Beneficial pulse effects affect the owner only; a support-only radius does not heal/protect allies. Damage stat formulas recompute per pulse; event/resource formulas keep the cast receipt.");
    warnings.push(...unknownFields(spell.aura,["durationSeconds","tickIntervalSeconds","persistent","durationMode","uniqueGroup","upkeep","healthSafety","periodicDamage","ownerHit","visual","pulseEffects","stacking","pulseAnimation"],"spell.aura"));
    const effects=spell.aura?.pulseEffects?.map(e=>{const d=describeSpellEffect(e,context);warnings.push(...d.warnings);return d.text;});
    if(effects?.length) summary+=` Each pulse: ${effects.join("; ")}.`;
    if (spell.aura?.pulseAnimation) details.push(`Pulse animation: ${spell.aura.pulseAnimation.id}${spell.aura.pulseAnimation.durationMs!==undefined?` (${numberText(spell.aura.pulseAnimation.durationMs)} ms override)`:""}.`);
  } else if (spell.aura) warnings.push("An aura payload on a non-aura spell is not executed as an aura.");
  if (spell.effects?.length) summary+=` Once on successful cast: ${spell.effects.map(e=>{const d=describeSpellEffect(e,context);warnings.push(...d.warnings);return d.text;}).join("; ")}.`;
  if (spell.resourceSelection) {
    details.push(`Select the fullest eligible ${resourceLabel(spell.resourceSelection.prefix)} pool with at least ${numberText(spell.resourceSelection.minimum)} spendable resource; use it for selectedResource/selectedElement.`);
    warnings.push(...unknownFields(spell.resourceSelection,["prefix","strategy","minimum"],"spell.resourceSelection"));
  }
  if (spell.damageClass!=="secondary" && spell.element === "random" && !spell.damages?.length) details.push("Choose Physical, Cold, Fire or Lightning with equal chance once per successful cast. All its projectiles/hits share that element; echoes retain it. Normal elemental spell modifiers still apply.");
  if (spell.costs?.length) {
    details.push("Costs are checked together before payment. Ordinary mana amount costs use mana efficiency/reduced spending. No cast if a cost is unavailable; pending/periodic casts wait without restarting cooldown.");
    if(spell.costs.some(c=>c.mode==="all"))details.push("All-pool costs consume the full spendable pool at commitment without efficiency/cost discounts. They still publish normal mana-spent events. Empty/under-minimum pools cannot cast; later resource-gain triggers may refill the pool. Do not mix an all-pool cost with another entry for that same resource.");
    if(spell.costs.some(c=>c.resource==="health"))details.push("HP sacrifice is a direct resource payment, bypassing shields and damage reductions; it is not an incoming hit. Payment must leave at least 1 HP. No cast/refund/cooldown reset when unaffordable.");
  }
  if (spell.costs?.some(c=>c.mode!=="all" && c.amount && typeof c.amount==="object" && !Array.isArray(c.amount) && "context" in c.amount)) warnings.push("Event-context cost amounts are not supported by the current cost preflight (damage/effects may use context, costs cannot).");
  if (spell.animation) details.push(`Cast animation: ${spell.animation.id}${spell.animation.durationMs!==undefined?` (${numberText(spell.animation.durationMs)} ms override)`:""}.`);
  if (spell.targeting?.rules) conditions.push(`Enemy selection/area filter: ${formatRule(spell.targeting.rules,context)} (checked when selecting targets, not re-gated at impact)`);
  if (spell.rules) conditions.push(`Cast rule: ${formatRule(spell.rules,context)}`);
  if (spell.castCondition) {conditions.push(`Cast only when ${printSpellCondition(spell.castCondition,context)}`);if((Array.isArray(spell.castCondition)?spell.castCondition:[spell.castCondition]).some(c=>!!c.rules)) warnings.push("Spell castCondition rules use caster-only context at rank 1.");}
  if (spell.conditionalBonuses?.length) summary+=` Additive damage bonuses (each matching condition stacks): ${spell.conditionalBonuses.map(b=>`${formatLevels(b.values,context)} when ${printSpellCondition(b.conditions,context)}`).join("; ")}.`;
  if (spell.conditionalBonuses?.some(b=>b.conditions.some(c=>!!c.rules))) warnings.push("Conditional damage-bonus rules use caster-only context at rank 1.");
  if (mode==="self" && spell.targeting?.rules && spell.type!=="aoe" && spell.type!=="aura") warnings.push("targeting.rules does not gate self selection for this spell type; use spell.rules to gate the caster.");
  if (spell.radius!==undefined && spell.type!=="aoe" && spell.type!=="aura") details.push("This radius does not create area damage on a non-area/non-aura spell; it sizes any declared animation only.");
  if(conditions.length)summary+=` Spell requirements: ${conditions.join("; ")}.`;
  return {summary,details,conditions,warnings:[...new Set(warnings)],rankValues:context.rankTokens ?? []};
}
/** Compatibility text API; fantasy description fields are deliberately not read. */
export function printRelicSpell(spell: RelicSpellDefinition, context: DescriptionContext = {}) {
  const result=describeRelicSpell(spell,context);
  return plainDescriptionText(result.summary,result.rankValues);
}
