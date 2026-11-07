import dashDefaults from "@/config/dash.json";
import type { LucideIcon } from "lucide-react";
import { Clock3, Droplets, Heart, Shield, Sparkles, Zap, Snowflake, Sword, Sun, Mountain, Flame } from "lucide-react";
import { describeSpellEffect as describeMechanicalSpellEffect, printSpellCondition } from "@/lib/relicSpellPrinter";
import { formatAmount, formatLevels, elementLabel, resourceLabel, formatStatLabel, numberText, plainDescriptionText, type DescriptionContext } from "@/lib/descriptions/formatters";
import type { SpellAmount } from "@/lib/relicSpellTypes";

export const SPELL_META: Record<string, { icon: LucideIcon; tone: string }> = {
  "alpha-strike": {icon:Sword,tone:"spell-light"},
  "wuju-style": {icon:Zap,tone:"spell-light"},
  "meditate": {icon:Heart,tone:"spell-heal"},
  "yeti-ice-hurl": { icon: Snowflake, tone: "spell-cold" },
  "yeti-avalanche": { icon: Snowflake, tone: "spell-cold" },
  "yeti-glacial-refuge": { icon: Shield, tone: "spell-barrier" },
  "scorpion-lightning-spears": { icon: Zap, tone: "spell-light" },
  "scorpion-volt-sting": { icon: Zap, tone: "spell-light" },
  "scorpion-royal-tempest": { icon: Zap, tone: "spell-light" },
  "scorpion-storm-carapace": { icon: Shield, tone: "spell-barrier" },
  "turtle-stone-spit": { icon: Mountain, tone: "spell-physical" },
  "turtle-bedrock-rupture": { icon: Mountain, tone: "spell-physical" },
  "turtle-obsidian-bastion": { icon: Shield, tone: "spell-barrier" },
  "charging-rush": {icon:Mountain,tone:"spell-physical"},
  "dash-step": {icon:Sparkles,tone:"spell-light"},
  "small-curse": {icon:Sparkles,tone:"spell-curse"},
  "multi-curse": {icon:Sparkles,tone:"spell-curse"},
  "earthen-self-shield": {icon:Shield,tone:"spell-barrier"},
  "energy-absorption": {icon:Zap,tone:"spell-light"},
  "canopy-renewal": {icon:Heart,tone:"spell-heal"},
  "heal": { icon: Heart, tone: "spell-heal" },
  "barrier": { icon: Shield, tone: "spell-barrier" },
  "last-stand": { icon: Sparkles, tone: "spell-last-stand" },
  "fire-ring": { icon: Flame, tone: "spell-fire" },
  "fireball": { icon: Flame, tone: "spell-fire" },
  "arc-of-light": { icon: Zap, tone: "spell-light" },
  "ice-storm": { icon: Snowflake, tone: "spell-cold" },
  "elemental-hit": { icon: Zap, tone: "spell-elemental" },
  "fire-bolt": { icon: Zap, tone: "spell-fire" },
  "frost-bolt": { icon: Snowflake, tone: "spell-cold" },
  "heavy-strike": { icon: Sword, tone: "spell-physical" },
  "lightning-bolt": { icon: Zap, tone: "spell-light" },
  "arcane-strike": { icon: Sparkles, tone: "spell-light" },
  "inferno-crush": { icon: Zap, tone: "spell-fire" },
  "glacial-lance": { icon: Snowflake, tone: "spell-cold" },
  "radiant-smite": { icon: Sun, tone: "spell-light" },
  "seismic-crush": { icon: Mountain, tone: "spell-physical" },
  "dragon-breath": { icon: Flame, tone: "spell-fire" },
  "dragon-scale": { icon: Shield, tone: "spell-barrier" },
};

export function formatSpellCooldown(seconds:number|number[],context:DescriptionContext={level:1}) { return `${formatAmount(seconds,context)}s`; }
export function formatSpellCost(costs: Array<{resource:string; amount:SpellAmount}> = [], context: DescriptionContext = {level:1}) {
  if (!costs.length) return "No cost";
  return costs.map(c => `${formatAmount(c.amount,context)} ${resourceLabel(c.resource)}`).join(" · ");
}

/** Ordinary skill effects use the same mechanical SpellEffect renderer as relic spells. */
export function describeSpellEffect(effect: any, context: DescriptionContext = {level:1}) {
  const model=describeMechanicalSpellEffect(effect,context);
  return plainDescriptionText(model.text,model.rankValues);
}
export function spellEffectLines(spell: any, context: DescriptionContext = {level:1}) {
  const lines: string[] = (spell.effects ?? []).map((effect:any)=>describeSpellEffect(effect,context));
  if(spell.spatialProgram?.type==="strikeSequence"){
    const p=spell.spatialProgram;
    lines.push(`${formatLevels(p.strikes,context)} direct strikes. Cast range ${formatLevels(p.castRangeMeters,context)}m; bounce range ${formatLevels(p.bounceRangeMeters,context)}m; repeats deal ${p.repeatDamageMultiplier*100}% damage. ${p.hasteScalesInterval?"Haste shortens the interval.":"The interval is fixed."}`);
  }
  if(spell.spatialProgram?.type==="targetedStrikes"){
    const p=spell.spatialProgram;
    lines.push(`Channels for ${numberText(p.channelMs)} ms while moving at ${numberText(p.movementSpeedMultiplier*100)}% speed, then auto-targets ${formatLevels(p.targetCount,context)} nearby enemy/enemies within ${formatLevels(p.rangeMeters,context)} m. Selected targets receive target locks, then every direct, dodgeable hit and Solar Judgment impact resolves simultaneously; unique targets are preferred.`);
  }
  if(spell.spatialProgram?.type==="timedStats"){
    const p=spell.spatialProgram;
    lines.push(`Timed caster buff for ${formatLevels(p.durationSeconds,context)}s: ${p.stats.map((g:any)=>`${g.stat} +${formatAmount(g.amount,context)}`).join("; ")}. Recast refreshes/replaces same source, no duplicate stacking or charge consumption.`);
  }
  if(spell.spatialProgram?.type==="healingChannel"){
    const p=spell.spatialProgram;
    lines.push(`Channel for ${formatLevels(p.durationSeconds,context)}s; heal each ${p.tickIntervalSeconds}s for ${formatLevels(p.healingPerSecond.flat,context)} + ${formatLevels(p.healingPerSecond.percentages,context)}% missing HP. Gain ${p.stats.map((g:any)=>`${formatStatLabel(g.stat)} +${formatAmount(g.amount,context)}`).join("; ")} while channeling.`);
  }
  if(spell.spatialProgram?.type==="dash")lines.push(`Dash ${dashDefaults.movement.distanceMeters}m in ${dashDefaults.movement.durationSeconds}s. ${dashDefaults.charges.maximum} shared charge recharges in ${dashDefaults.charges.rechargeSeconds}s; Haste improves recharge. Pass through creatures, stop at walls, and dodge direct hits while moving.`);
  if(spell.spatialProgram?.type==="targetRelic"){
    const p=spell.spatialProgram;
    const curseLevel=formatLevels(p.curseLevelPerApplication,context);
    lines.push(`Cast within ${formatLevels(p.rangeMeters,context)}m. The nearest living enemy inside the ${formatLevels(p.attachmentRangeMeters,context)}m attachment area receives ${formatLevels(p.applicationsPerCast,context)} random ${p.pool.tier} ${p.pool.type} application(s) at curse level ${curseLevel}; an empty area fades harmlessly. ${p.applicationMode==="setMinimumLevel"?"An owned curse is raised to at least that level.":"Owned uncapped curses gain the listed level amount."} Capped curses reroll.`);
  }
  if(spell.spatialProgram?.type==="charge"){
    const p=spell.spatialProgram;
    lines.push(`Channel for ${p.channelSeconds}s, then charge ${p.distanceMeters}m at ${p.moveSpeedMultiplier}× speed. Recover for ${p.recoverySeconds}s afterward; each enemy can be hit once and walls stop the charge.`);
  }
  if(spell.spatialProgram?.type==="allyHeal"){
    const p=spell.spatialProgram;
    lines.push(`Targeted ally heal: ${formatAmount(p.amount,context)} HP per selection, ${formatLevels(p.targetCount,context)} selections, ${formatLevels(p.rangeMeters,context)} m range. Living allies including self; lowest HP percentage first. Unique recipients before repeats; re-evaluate health after every heal. Direct green light from above, no projectile or on-hit event.`);
  }
  if(spell.spatialProgram?.type==="summon"){
    const p=spell.spatialProgram;
    lines.push(`Summons ${formatLevels(p.skill.wolvesPerCast,context)} ${p.skill.creatureId} minion(s) at the chosen point. Living-minion limit: ${formatLevels(p.skill.maximumLiving,context)} for this summon skill. Spawn warning: ${numberText(p.spawnWarningMs ?? 0)} ms; spawn offset: ${numberText(p.spawnOffsetMeters ?? 0)} m. Minions inherit the caster's team and spawn-time level.`);
  }
  if(spell.targeting?.mode === "self")lines.unshift("Self-cast: affects the caster, not the selected enemy.");
  if(spell.aura?.periodicDamage)lines.push(`Full-disc aura: ${formatLevels(spell.radius,context)} m; ${formatAmount(spell.aura.periodicDamage.amountPerSecond,context)} Fire DPS; ticks every ${spell.aura.tickIntervalSeconds}s ${spell.aura.durationMode==="indefinite"||spell.aura.persistent?"indefinitely":`for ${formatLevels(spell.aura.durationSeconds,context)} s`}. Scales with Fire Control and spell/area bonuses. True DoT: no on-hit triggers or native Burn. One aura per type; recasting never duplicates it or resets upkeep.`);
  if(spell.aura?.upkeep)lines.push(`Upkeep: ${formatAmount(spell.aura.upkeep.amount,context)} mana every ${spell.aura.upkeep.intervalSeconds}s, starting one interval after activation. Stops on a failed payment; zero mana between payments does not stop it. Normal mana-spending modifiers apply.`);
  if(spell.damage != null)lines.push(`Base damage: ${formatAmount(spell.damage,context)} ${elementLabel(spell.element)} damage${spell.type === "projectile" ? " per projectile" : ""}.`);
  for(const bonus of spell.conditionalBonuses ?? [])lines.push(`Add ${formatLevels(bonus.values,context)} damage when ${printSpellCondition(bonus.conditions,context)}; matching bonuses stack.`);
  if(spell.type === "projectile" && (!spell.deliveryProgram || spell.deliveryProgram.travelToFirstTarget)) lines.push(`${formatLevels(spell.projectileCount ?? [1],context)} base projectile(s), ${spell.projectileSpread?.mode==="alternating"?`alternating ${numberText(spell.projectileSpread.stepDegrees)}° neighbor spacing; odd counts include center, even counts are half-step symmetric`:`${numberText(spell.scatterAngleDegrees ?? 0)}° total fan (center first, then symmetric left/right pairs)`}; base speed ${numberText(spell.projectileSpeed ?? 720)}. Live projectile-count/speed/scatter modifiers apply; a fan is not a guaranteed multi-hit.`);
  if(spell.onImpact)lines.push(`Impact explosion: ${formatAmount(spell.onImpact.damage,context)} ${elementLabel(spell.onImpact.element)} damage; radius ${formatLevels(spell.onImpact.radiusMeters,context)} m. Same cast; separate hits.`);
  if(spell.pierce !== undefined)lines.push(`Pierces ${formatLevels(spell.pierce,context)} additional enemy/enemies per shard. Each landed pierce is a full direct hit and independently rolls its supported ailments.`);
  if(spell.returning)lines.push(`Returns at ${formatAmount(spell.returning.damagePercent ?? 100,context)}% damage after its final pierce or ${formatAmount(spell.returning.maxTravelSeconds,context)}s outward travel; wall contact reverses it immediately. Return hits can strike the same enemies again.`);
  if(spell.frozenShatterChance !== undefined)lines.push(`${formatLevels(spell.frozenShatterChance,context)}% chance to consume an existing Freeze and trigger Frozen Shatter on a Physical hit.`);
  if(spell.targetStatusDamageBonus)for(const [id,values] of Object.entries(spell.targetStatusDamageBonus))lines.push(`Deals ${formatLevels(values as number[],context)}% extra direct damage to targets already affected by ${id}.`);
  if(spell.deliveryProgram?.type==="chainBeam"&&spell.deliveryProgram.moreDamagePerBouncePercent!==undefined)lines.push(`Each extra bounce deals ${formatAmount(spell.deliveryProgram.moreDamagePerBouncePercent,context)}% MORE damage: a separate multiplicative factor after caster empowerment, before target defenses. Compounds per bounce; first hit has no bounce bonus.`);
  if(spell.deliveryProgram?.type==="chainBeam"&&spell.deliveryProgram.travelToFirstTarget)lines.push(`A fast travelling bolt strikes first, then chains in short hops. A target may be hit again after the chain visits another enemy; every landing independently refreshes or reapplies Shock.`);
  if(spell.elementalHit)lines.push(`Physical hits deal ${formatAmount((spell.elementalHit.physicalDamageMultiplier ?? [1]).map((value:number)=>value*100),context)}% damage; Cold hits deal ${formatAmount((spell.elementalHit.coldDamageMultiplier ?? [1]).map((value:number)=>value*100),context)}% damage. Physical and Cold projectiles pierce ${formatLevels(spell.elementalHit.pierce ?? [0],context)} additional target(s). Each performed auto attack reduces Elemental Hit's active cooldown by ${formatAmount(spell.elementalHit.autoAttackCooldownReductionPercent ?? [0],context)}%.`);
  if(spell.burnModifiers)lines.push(`This skill's Burns gain ${formatLevels(spell.burnModifiers.increasedDamagePercent ?? [0],context)}% increased damage and ${formatLevels(spell.burnModifiers.increasedDurationPercent ?? [0],context)}% increased duration. A Burn applied by this skill has ${formatLevels(spell.burnModifiers.spreadChance ?? [0],context)}% chance to spread to nearby enemies.`);
  if(spell.radiusMeters)lines.push(`Radius: ${formatLevels(spell.radiusMeters,context)} m; 0.8s damage window, once per creature.`);
  if(spell.deliveryProgram?.extraBounces)lines.push(`Extra bounces: ${formatLevels(spell.deliveryProgram.extraBounces,context)}; 0.05s delay, ${formatLevels(spell.deliveryProgram.chainRangeMeters,context)} m bounce range; exclude current and previous enemy.`);
  for(const [id,values] of Object.entries(spell.ailmentChanceBonus ?? {}))lines.push(`Additional ${id === "ignite" ? "Burn" : id} chance: ${formatLevels(values as number[],context)} percentage points; adds to caster, capped at 100%.`);
  for(const [id,values] of Object.entries(spell.ailmentEffectBonus ?? {}))lines.push(`Additional ${id === "shock" ? "Shock" : id} effect: ${formatLevels(values as number[],context)} percentage points on this skill's applications.`);
  return lines;
}

/** Preserve each formula/field instead of flattening percentage amounts to marker0. */
/**
 * Lists the values that vary by rank. With a selected level it emits that
 * level's actual values; without one it preserves the archive's all-ranks
 * notation for compact callers such as monster tooltips.
 */
export function spellRankValueLines(spell:any, input:DescriptionContext={rankMode:"inline"}):string[] {
  const context:DescriptionContext=input.level===undefined&&input.rankMode===undefined?{...input,rankMode:"inline"}:input;
  const labels:Record<string,string>={gainHealth:"HP restored",loseHealth:"HP removed",gainMana:"Mana restored",gainShield:"Non-decaying shield points",gainTemporaryShield:"Temporary universal shield",gainElementShield:"Elemental barrier",gainSpellShields:"Spell-counter charges",removeDamageStatus:"Damage status removal",changeStat:"Stat change"};
  const lines:string[]=[];
  if(Array.isArray(spell.cooldown))lines.push(`Cooldown (s): ${formatLevels(spell.cooldown,context)}`);
  if(spell.type === "projectile" && (!spell.deliveryProgram || spell.deliveryProgram.travelToFirstTarget))lines.push(`Base projectiles: ${formatLevels(spell.projectileCount ?? [1],context)}`);
  for(const effect of spell.effects ?? []) {
    if(effect.act === "removeDamageStatus") continue;
    const label=effect.act === "changeStat" ? formatStatLabel(effect.parameters?.stat) : effect.act === "gainElementShield" ? `${elementLabel(effect.parameters?.element)} barrier` : labels[effect.act] ?? `Unsupported effect ${effect.act}`;
    lines.push(`${label}: ${formatAmount(effect.amount ?? effect.values,context)}`);
    if(effect.bonusEffectForCondition?.length)lines.push(`Conditional extra: ${formatLevels(effect.bonusEffectForCondition,context)} when ${printSpellCondition(effect.condition,context)}`);
  }
  if(spell.spatialProgram?.type==="allyHeal")lines.push(`Healing per selection: ${formatAmount(spell.spatialProgram.amount,context)}; selections ${formatLevels(spell.spatialProgram.targetCount,context)}; range ${formatLevels(spell.spatialProgram.rangeMeters,context)} m`);
  if(spell.spatialProgram?.type==="targetedStrikes")lines.push(`Auto-targets: ${formatLevels(spell.spatialProgram.targetCount,context)}; range ${formatLevels(spell.spatialProgram.rangeMeters,context)} m; Channel ${numberText(spell.spatialProgram.channelMs)} ms at ${numberText(spell.spatialProgram.movementSpeedMultiplier*100)}% movement speed; each strike is dodgeable`);
  if(spell.spatialProgram?.type==="targetRelic")lines.push(`Curse applications: ${formatLevels(spell.spatialProgram.applicationsPerCast,context)}; curse level: ${formatLevels(spell.spatialProgram.curseLevelPerApplication,context)}; cast range ${formatLevels(spell.spatialProgram.rangeMeters,context)} m; attachment radius ${formatLevels(spell.spatialProgram.attachmentRangeMeters,context)} m`);
  if(spell.spatialProgram?.type==="summon"){
    const p=spell.spatialProgram;
    lines.push(`Summoned creature: ${p.skill.creatureId}`);
    lines.push(`Minions per cast: ${formatLevels(p.skill.wolvesPerCast,context)}`);
    lines.push(`Maximum living minions for this skill: ${formatLevels(p.skill.maximumLiving,context)}`);
    lines.push(`Spawn warning: ${numberText(p.spawnWarningMs ?? 0)} ms; spawn offset: ${numberText(p.spawnOffsetMeters ?? 0)} m`);
  }
  if(spell.aura?.periodicDamage)lines.push(`DPS: ${formatAmount(spell.aura.periodicDamage.amountPerSecond,context)}; radius ${formatLevels(spell.radius,context)} m; ${spell.aura.durationMode==="indefinite"||spell.aura.persistent?"indefinite duration":`duration ${formatLevels(spell.aura.durationSeconds,context)} s`}`);
  if(spell.aura?.upkeep)lines.push(`Mana upkeep per ${spell.aura.upkeep.intervalSeconds}s: ${formatAmount(spell.aura.upkeep.amount,context)}`);
  if(spell.damage != null)lines.push(`${elementLabel(spell.element)} damage${spell.type === "projectile" ? " per projectile" : ""}: ${formatAmount(spell.damage,context)}`);
  for(const bonus of spell.conditionalBonuses ?? [])lines.push(`Conditional damage: ${formatLevels(bonus.values,context)} when ${printSpellCondition(bonus.conditions,context)}`);
  if(spell.onImpact)lines.push(`Impact explosion: ${formatAmount(spell.onImpact.damage,context)} ${elementLabel(spell.onImpact.element)}; radius ${formatLevels(spell.onImpact.radiusMeters,context)} m`);
  if(spell.pierce !== undefined)lines.push(`Additional pierces: ${formatLevels(spell.pierce,context)}`);
  if(spell.returning)lines.push(`Return damage (%): ${formatAmount(spell.returning.damagePercent ?? 100,context)}; maximum outward travel (s): ${formatAmount(spell.returning.maxTravelSeconds,context)}`);
  if(spell.frozenShatterChance !== undefined)lines.push(`Frozen Shatter chance: ${formatLevels(spell.frozenShatterChance,context)}%`);
  if(spell.targetStatusDamageBonus)for(const [id,values] of Object.entries(spell.targetStatusDamageBonus))lines.push(`Damage vs. ${id}: +${formatLevels(values as number[],context)}%`);
  if(spell.deliveryProgram?.type==="chainBeam"&&spell.deliveryProgram.moreDamagePerBouncePercent!==undefined)lines.push(`MORE damage per extra bounce (%): ${formatAmount(spell.deliveryProgram.moreDamagePerBouncePercent,context)}; compounded, not additive increased damage`);
  if(spell.deliveryProgram?.type==="chainBeam")lines.push(`Bounce range (m): ${formatLevels(spell.deliveryProgram.chainRangeMeters,context)}`);
  if(spell.ailmentEffectBonus)for(const [id,values] of Object.entries(spell.ailmentEffectBonus))lines.push(`${id} effect bonus: ${formatLevels(values as number[],context)} percentage points`);
  if(spell.elementalHit){
    lines.push(`Physical damage (%): ${formatAmount((spell.elementalHit.physicalDamageMultiplier ?? [1]).map((value:number)=>value*100),context)}`);
    lines.push(`Cold damage (%): ${formatAmount((spell.elementalHit.coldDamageMultiplier ?? [1]).map((value:number)=>value*100),context)}`);
    lines.push(`Physical/Cold pierce: ${formatLevels(spell.elementalHit.pierce ?? [0],context)} additional target(s)`);
    lines.push(`Auto-attack cooldown reduction (%): ${formatAmount(spell.elementalHit.autoAttackCooldownReductionPercent ?? [0],context)}`);
  }
  if(spell.burnModifiers) {
    lines.push(`This-skill Burn damage increase (%): ${formatLevels(spell.burnModifiers.increasedDamagePercent ?? [0],context)}`);
    lines.push(`This-skill Burn duration increase (%): ${formatLevels(spell.burnModifiers.increasedDurationPercent ?? [0],context)}`);
    lines.push(`Burn spread chance (%): ${formatLevels(spell.burnModifiers.spreadChance ?? [0],context)}`);
  }
  if(spell.radiusMeters)lines.push(`Radius (m): ${formatLevels(spell.radiusMeters,context)}`);
  if(spell.deliveryProgram?.extraBounces)lines.push(`Extra bounces: ${formatLevels(spell.deliveryProgram.extraBounces,context)}`);
  for(const [id,values] of Object.entries(spell.ailmentChanceBonus ?? {}))lines.push(`Additional ${id === "ignite" ? "Burn" : id} chance: ${formatLevels(values as number[],context)} percentage points`);
  return lines;
}

/** Legacy numeric-only API; archive mechanics use spellRankValueLines. */
export function spellLevelValues(spell: any) {
  const all: number[] = [];
  for (const effect of spell.effects ?? []) {
    for (const v of effect.values ?? []) all.push(v);
    for (const v of effect.bonusEffectForCondition ?? []) all.push(v);
  }
  return all.length ? all : (spell.damage != null ? (Array.isArray(spell.damage) ? spell.damage : [spell.damage]) : []);
}

export function SpellMetaIcon({ spellId, size = 18 }: { spellId: string; size?: number }) {
  const Icon = SPELL_META[spellId]?.icon ?? Zap;
  return <Icon size={size} strokeWidth={1.7} />;
}
