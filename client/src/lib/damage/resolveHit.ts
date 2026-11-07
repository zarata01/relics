import {effectiveActionDefense} from "@/lib/actionControl";
import {dashEffectiveDodgeChance} from "@/lib/dashSystem";
import { applyMoreDamageMultiplier } from "./moreDamage";
import { publishSpellImpact } from "@/lib/spellImpactEvents";
import { isFrozen } from "@/lib/coldEffects";
import { applyHitColdEffects, cancelOpposingColdFire, tryFrozenShatterOnHit } from "@/lib/coldHitEffects";
import { getAilmentFacts } from "@/lib/ailmentSystem";
import { withDamageMetrics, withDamageMetric, withDamageSnapshot, withDamageDifference, damagePart } from "./facts";
import {publishHit} from "@/lib/combatTelemetry";
import { resetFinalizedDeathIfAlive } from "@/lib/creatureDeath";
import { applyHitDamageStatuses } from "@/lib/damageStatusSystem";
import { counterIncomingSpell } from "./spellShield";
import { applyOmnivamp } from "./lifesteal";
import { damageAmplificationLayer } from "./damageAmplification";
import { calculateMarkedHitDamage, commitMarkedHitDamage } from "@/lib/hitDamageMarks";
import { notifyResolvedHit, notifyAvoidedHit, notifyDamageShieldEnds, getTargetStatusFacts } from "@/lib/structuredRelics";
import { triggerIncomingHitRelics, type ActiveRelicState } from "@/lib/relicEffects/runtime";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import { alignmentLayer } from "./alignment";
import { absorbLayer } from "./absorb";
import { applyDamageLayer } from "./applyDamage";
import { blockLayer } from "./block";
import { dodgeLayer } from "./dodge";
import { durabilityLayer } from "./durability";
import { reduceLayer } from "./reduce";
import { resistanceLayer } from "./resistance";
import { cloneDamages, totalDamage, type HitContext, type HitDamage, type HitResolution } from "./types";

export type HitResolutionOptions = {
  activeRelics?: Record<string, ActiveRelicState>;
  hitPosition?: {x:number;y:number};
  /** Extra live event/ailment facts for JSON calculation expressions. */
  damageCalculationFacts?: Record<string, unknown>;
  // Match actual movement / projectile coordinate units of the combat adapter.
  movementSpeedMultiplier?: number; projectileSpeedMultiplier?: number;
};
export function resolveCreatureHit(projectile: AutoAttackProjectile, target = projectile.target, options: HitResolutionOptions = {}): HitResolution | null {
  const result = resolveCreatureHitCore(projectile, target, options);
  if (result && projectile.spellProgram) publishSpellImpact(projectile, target, result, options.hitPosition);
  return result;
}
function resolveCreatureHitCore(projectile: AutoAttackProjectile, target = projectile.target, options: HitResolutionOptions = {}): HitResolution | null {
  if (projectile.spellLifetime?.cancelled || !target.isAlive() || (target === projectile.attacker && !projectile.hitPolicy?.allowSelf) || target.team !== projectile.targetTeam) return null;

  const healthGate=projectile.hitPolicy?.casterHealthAbovePercent;
  if(healthGate!==undefined && projectile.attacker.stats.currentHp<=projectile.attacker.stats.maxHp*healthGate/100)return null;
  resetFinalizedDeathIfAlive(target);
  const frozenAtHitStart=isFrozen(target);
  const dashDodge=projectile.hitCategory!=="damageOverTime"&&projectile.hitPolicy?.canDodge!==false&&!frozenAtHitStart?Math.max(dashEffectiveDodgeChance(target),effectiveActionDefense(target,"dodgeChance")):0;
  const actionBlock=projectile.hitCategory!=="damageOverTime"&&projectile.hitPolicy?.canBlock!==false&&!frozenAtHitStart?effectiveActionDefense(target,"blockChance"):0;
  const incomingHit = {
    projectile,
    projectileSpeed: projectile.speed * (options.projectileSpeedMultiplier ?? 1),
    ownerMoveSpeed: target.stats.moveSpeed * (options.movementSpeedMultiplier ?? 1),
  };
  let context: HitContext = {
    dodged_hit: false,
    projectileId: projectile.id,
    attacker: projectile.attacker,
    target,
    damages: cloneDamages(projectile.damages),
    originalDamages: cloneDamages(projectile.damages),
    totalOriginalDamage: projectile.totalDamage,
    stage: "incoming",
    data: { minimumHealthPercent:target===projectile.attacker?projectile.hitPolicy?.minimumHealthPercent:undefined, canDodge:projectile.hitPolicy?.canDodge, canBlock:projectile.hitPolicy?.canBlock, hitPosition:options.hitPosition, damageClass:projectile.damageClass ?? "primary", canCrit:projectile.hitCategory!=="damageOverTime" && projectile.damageClass!=="secondary", frozenAtHitStart, hitLineage: projectile.lineage, isDamageOverTime: projectile.hitCategory === "damageOverTime", incomingProjectileSpeed: incomingHit.projectileSpeed, ownerMoveSpeed: incomingHit.ownerMoveSpeed, hitCalculationFacts: { targetStatuses: getTargetStatusFacts(projectile.attacker,target), ...options.damageCalculationFacts } },
  };
  const hitCalculationFacts=context.data.hitCalculationFacts as Record<string,unknown>|undefined;
  const targetStatuses=hitCalculationFacts?.targetStatuses as Record<string,{active?:boolean}>|undefined;
  const statusBonus=Object.entries(projectile.targetStatusDamageBonus??{}).reduce((sum,[id,percent])=>targetStatuses?.[id]?.active?sum+Math.max(0,Number(percent)||0):sum,0);
  if(statusBonus>0){
    const damages=context.damages.map(d=>({...d,amount:d.amount*(1+statusBonus/100)}));
    context={...context,damages,originalDamages:cloneDamages(damages),totalOriginalDamage:totalDamage(damages),data:{...context.data,targetStatusDamageBonusPercent:statusBonus}};
  }

  // Hard spell cancellation precedes marked damage, incoming procs, avoidance,
  // reductions, ailments and any on-hit callbacks. Echoes have separate tokens.
  if (dashDodge<100 && actionBlock<100 && counterIncomingSpell(projectile, target)) {
    context = { ...context, stage: "spell-countered", data: { ...context.data, spellCountered: true } };
    const cancelled=publishHit(projectile,{ status: "blocked", damages: [], totalDamage: 0, shieldDamage: 0, hpDamage: 0,
      manaDamage: 0, manaSpent: 0, absorbedDamage: 0, reducedDamage: 0,
      durabilityMitigated: 0, resistanceMitigated: 0, alignmentApplied: false, context });
    notifyDamageShieldEnds(projectile,target,cancelled);return cancelled;
  }
  const dot = projectile.hitCategory === "damageOverTime";
  const calculation = dot ? undefined : calculateMarkedHitDamage(projectile,context);
  context = applyMoreDamageMultiplier(projectile,calculation?.context ?? context);
  context = withDamageSnapshot(context, "incomingDamage");
  // Interception hooks receive the calculated hit, not a stale base-damage view.
  incomingHit.projectile = { ...projectile, damages: cloneDamages(context.damages), totalDamage: context.totalOriginalDamage };
  const interception = projectile.hitCategory === "damageOverTime" || frozenAtHitStart ? undefined : triggerIncomingHitRelics(target, options.activeRelics ?? {}, incomingHit);
  context = { ...context, dodged_hit:interception?.dodged_hit ?? false, data:{ ...context.data, dodged_hit:interception?.dodged_hit ?? false, forcedDodgeRelicId:interception?.relicId, effectiveDodgeChance:dashDodge>0?Math.max(dashDodge,Number(interception && "effectiveChance" in interception?interception.effectiveChance:target.stats.dodgeChance)||0):interception && "effectiveChance" in interception?interception.effectiveChance:undefined, dashEffectiveDodgeChance:dashDodge, effectiveBlockChance:Math.max(actionBlock,target.stats.blockChance) } };

  const dodged = dodgeLayer(context);
  context = dodged.context;
  if (dodged.dodged) {
    const resolution: HitResolution = { status: "dodged", damages: cloneDamages(context.damages), totalDamage: 0, shieldDamage: 0, hpDamage: 0, manaDamage:0, manaSpent:0, absorbedDamage: 0, reducedDamage: 0, durabilityMitigated: 0, resistanceMitigated: 0, alignmentApplied: false, context };
    resolution.context = withDamageMetrics(context,{actualResourceDamage:[],damageDealt:[],damageTaken:[],hpDamage:[],shieldDamage:[]});
    publishHit(projectile,resolution);
    notifyAvoidedHit(projectile, target, resolution);
    return resolution;
  }

  const blocked = blockLayer(context);
  context = blocked.context;
  if (blocked.blocked) {
    const resolution: HitResolution = { status: "blocked", damages: [], totalDamage: 0, shieldDamage: 0, hpDamage: 0, manaDamage:0, manaSpent:0, absorbedDamage: 0, reducedDamage: 0, durabilityMitigated: 0, resistanceMitigated: 0, alignmentApplied: false, context };
    resolution.context = withDamageMetrics(context,{actualResourceDamage:[],damageDealt:[],damageTaken:[],hpDamage:[],shieldDamage:[]});
    publishHit(projectile,resolution);
    notifyAvoidedHit(projectile, target, resolution);
    return resolution;
  }

  if (calculation) commitMarkedHitDamage(projectile.attacker,calculation);

  context = cancelOpposingColdFire(context);
  if(!dot&&frozenAtHitStart)context={...context,damages:context.damages.map(d=>({...d,amount:d.amount*0.9})),data:{...context.data,frozenHitReductionPercent:10}};
  const amplified = dot ? {context} : damageAmplificationLayer(context); context = withDamageSnapshot(amplified.context, "hitDamage");
  const absorbed = dot ? {context, absorbed:0} : absorbLayer(context); context = withDamageDifference(context, absorbed.context, "absorbedDamage");
  const stored = context.data.storedAbsorbedPowerByElement as Record<string,number> | undefined;
  context = withDamageMetric(context, "storedAbsorbedPower", Object.entries(stored ?? {}).map(([element,amount]) => damagePart({element:element as HitDamage["element"],amount,damageType:"normal"})));
  const reduced = dot ? {context, reduced:0} : reduceLayer(context); context = withDamageDifference(context, reduced.context, "reducedDamage");
  const durability = dot ? {context, mitigated:0} : durabilityLayer(context); context = withDamageDifference(context, durability.context, "durabilityMitigated");
  const resistance = dot ? {context, mitigated:0} : resistanceLayer(context);
  const resistanceInput = context;
  context = withDamageDifference(resistanceInput, resistance.context, "resistanceMitigated");
  context = withDamageDifference(resistanceInput, context, "resistanceAmplified", true);
  const applied = applyDamageLayer(context); context = applied.context;
  const alignment = dot || projectile.damageClass==="secondary" ? {context, applied:false} : alignmentLayer(context); context = alignment.context;

  const finalDamages = context.damages.filter((damage) => damage.amount > 0);
  const dealt = applied.shieldDamage + applied.manaDamage + applied.hpDamage;
  const resolution: HitResolution = {
    status: dealt > 0 ? "hit" : "no-damage",
    damages: finalDamages,
    totalDamage: dealt,
    shieldDamage: applied.shieldDamage,
    hpDamage: applied.hpDamage,
    manaDamage:applied.manaDamage,
    manaSpent:applied.manaSpent,
    absorbedDamage: absorbed.absorbed,
    reducedDamage: reduced.reduced,
    durabilityMitigated: durability.mitigated,
    resistanceMitigated: resistance.mitigated,
    alignmentApplied: alignment.applied,
    context,
  };
  publishHit(projectile,resolution);
  const wasBurning = !!getAilmentFacts(projectile.attacker,target).ignite?.active;
  applyHitDamageStatuses(projectile, target, resolution);
  applyHitColdEffects(projectile, target, resolution);
  tryFrozenShatterOnHit(projectile, target, resolution);
  if((wasBurning||projectile.burnModifiers?.spreadOnApply===true) && projectile.kind==="spell" && resolution.context.originalDamages.some(d=>d.element==="fire"&&d.amount>0)) resolution.context.data.fireSpreadEligible=true;
  if(!dot && projectile.attacker!==target && projectile.damageClass!=="secondary")applyOmnivamp(projectile.attacker, dealt, projectile.lineage);
  notifyResolvedHit(projectile, target, resolution);
  return resolution;
}

export { totalDamage };
