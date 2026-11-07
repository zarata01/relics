import { damagePart } from "@/lib/damage/facts";
import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { ActiveRelicState } from "@/lib/relicEffects/runtime";
import type { HitContext } from "@/lib/damage/types";
import type { HitDamageMark } from "@/lib/hitDamageMarkTypes";
import { readRuleValue, evaluateCombatRule } from "@/lib/combatRules";
import { conditionIsMet } from "@/lib/relicEffects/conditions";
import { counterMatchesModulo } from "@/lib/counters";
import { emitRelicProc } from "@/lib/relicProcEvents";

type Source = { active: ActiveRelicState; version: string; targets: Map<number, Creature>; seen: Set<string> };
const sources = new WeakMap<Creature, Map<string, Source>>();
const counterKey = (mark: Pick<HitDamageMark, "sourceRelicId" | "effectIndex">, key: string) => `hitMarks.${mark.sourceRelicId}.${mark.effectIndex}.${key}`;
function clearCounters(creature: Creature, source: Source) {
  source.active.effects.forEach((entry,index) => {
    const counter = entry.effect.hitDamage?.counter;
    if (counter) creature.setCounter(counterKey({ sourceRelicId: source.active.relic.id, effectIndex: index }, counter.key), 0);
  });
  source.targets.clear(); source.seen.clear();
}
export function registerHitDamageRelic(creature: Creature, active: ActiveRelicState) {
  if (!active.effects.some(entry => entry.effect.act === "addHitDamageMark" && entry.effect.hitDamage)) return;
  let registry = sources.get(creature); if (!registry) { registry = new Map(); sources.set(creature, registry); }
  const previous = registry.get(active.relic.id); if (previous) clearCounters(creature, previous);
  const version = globalThis.crypto?.randomUUID?.() ?? `${gameClock.wallNow()}-${Math.random()}`;
  registry.set(active.relic.id, { active, version, targets: new Map(), seen: new Set() });
}
export function unregisterHitDamageRelic(creature: Creature, active: ActiveRelicState) {
  const registry = sources.get(creature), source = registry?.get(active.relic.id);
  if (!source || source.active !== active) return;
  clearCounters(creature, source); registry?.delete(active.relic.id);
}
export function resetHitDamageCombat(creature: Creature) {
  for (const source of sources.get(creature)?.values() ?? []) clearCounters(creature, source);
}
/** Called by the shared projectile factories, including extra auto attacks. */
export function attachOutgoingHitDamageMarks<T extends AutoAttackProjectile>(projectile: T): T {
  if(projectile.damageClass === "secondary")return projectile;
  const marks: HitDamageMark[] = [];
  for (const source of sources.get(projectile.attacker)?.values() ?? []) source.active.effects.forEach((entry,index) => {
    const effect=entry.effect, definition=effect.hitDamage;
    if (effect.act !== "addHitDamageMark" || !definition || (definition.appliesTo !== "any" && definition.appliesTo !== projectile.kind)) return;
    const trigger = projectile.kind === "auto-attack" ? "onAutoAttack" : "onSpellCast";
    if (effect.trigger !== trigger) return;
    const level=source.active.level;
    marks.push({ ...structuredClone(definition), rules: effect.rules && definition.rules ? { all: [effect.rules,definition.rules] } : effect.rules ?? definition.rules, sourceRelicId: source.active.relic.id, sourceVersion: source.version,
      effectIndex:index, level, markValue:effect.values[Math.max(0,Math.min(effect.values.length-1,level-1))] ?? 0 });
  });
  if (marks.length) projectile.hitDamageMarks = [...(projectile.hitDamageMarks ?? []), ...marks];
  return projectile;
}
type CounterPlan = { source: Source; mark: HitDamageMark; key?: string; nextCount?: number; target: Creature; seenKey: string; bonus: number };
export type MarkedHitCalculation = { context: HitContext; plans: CounterPlan[] };
/** Stage zero: evaluate additions before incoming-hit effects or defensive mechanics.
 * Counters are only PREVIEWED here. Dodge/block must never consume a third hit.
 */
export function calculateMarkedHitDamage(projectile: AutoAttackProjectile, context: HitContext): MarkedHitCalculation {
  if(projectile.damageClass === "secondary")return {context,plans:[]};
  const damages = context.damages.map(damage => ({ ...damage }));
  const plans: CounterPlan[] = [], calculations: Record<string, unknown>[] = [];
  for (const mark of projectile.hitDamageMarks ?? []) {
    const source=sources.get(projectile.attacker)?.get(mark.sourceRelicId);
    if (!source || source.version !== mark.sourceVersion || (mark.appliesTo !== "any" && mark.appliesTo !== projectile.kind)) continue;
    const effect=source.active.effects[mark.effectIndex]?.effect;
    if (!effect) continue;
    const seenKey=`${projectile.id}:${projectile.phase ?? "outward"}:${context.target.id}:${mark.effectIndex}`;
    if (source.seen.has(seenKey)) continue;
    const facts={ ...(context.data.hitCalculationFacts as Record<string, unknown> | undefined), markValue:mark.markValue,
      damage:{metrics:{incomingDamage:damages.map(d=>damagePart(d))}},
      spellElements:projectile.spellElements ?? [],
      hitElements:projectile.kind==="spell" ? projectile.spellElements ?? [] : [...new Set(damages.filter(d=>d.amount>=1).map(d=>d.element))],
      projectileKind:projectile.kind, projectileSpeed:projectile.speed, originalDamage:context.totalOriginalDamage, phase:projectile.phase ?? "outward" };
    const ruleContext={ caster:projectile.attacker, target:context.target, event:facts, level:mark.level };
    if (!conditionIsMet(projectile.attacker,effect,undefined,mark.level,{target:context.target,event:facts}) || !evaluateCombatRule(mark.rules,ruleContext)) continue;
    let key: string | undefined, nextCount: number | undefined;
    let triggered=true;
    if (mark.counter) {
      key=counterKey(mark,mark.counter.key);
      const changed = mark.counter.scope === "sameTarget" && source.targets.get(mark.effectIndex) !== context.target;
      nextCount=(changed ? 0 : projectile.attacker.getCounter(key))+1;
      triggered=counterMatchesModulo(nextCount,mark.counter.divisor,mark.counter.remainder ?? 0);
    }
    const evaluated = triggered ? Number(readRuleValue(mark.formula,ruleContext)) : 0;
    const bonus=Number.isFinite(evaluated) ? Math.max(0,evaluated) : 0;
    if (bonus>0) damages.push({ element:mark.element, amount:bonus, damageType:mark.damageType,
      sourceRelicId:mark.sourceRelicId, calculationMarkId:mark.id });
    plans.push({ source, mark, key, nextCount, target:context.target, seenKey, bonus });
    calculations.push({ markId:mark.id, sourceRelicId:mark.sourceRelicId, level:mark.level, nextCount, triggered,
      markValue:mark.markValue, amount:bonus, damageType:mark.damageType });
  }
  return { plans, context:{ ...context, damages, originalDamages:damages.map(damage=>({...damage})),
    totalOriginalDamage:damages.reduce((sum,damage)=>sum+Math.max(0,damage.amount),0), stage:"hit-calculations",
    data:{...context.data,hitDamageCalculations:calculations} } };
}
/** Called only after avoidance passes. Commits one landed-hit count and proc. */
export function commitMarkedHitDamage(attacker: Creature, calculation: MarkedHitCalculation) {
  const emitted=new Set<string>();
  for (const plan of calculation.plans) {
    const current=sources.get(attacker)?.get(plan.mark.sourceRelicId);
    if (!current || current!==plan.source || current.version!==plan.mark.sourceVersion || current.seen.has(plan.seenKey)) continue;
    if (plan.key && plan.nextCount !== undefined) attacker.setCounter(plan.key,plan.nextCount);
    current.targets.set(plan.mark.effectIndex,plan.target);
    current.seen.add(plan.seenKey);
    // Keep duplicate protection bounded over long sessions.
    if (current.seen.size>2048) current.seen.delete(current.seen.values().next().value!);
    if (plan.bonus>0 && !emitted.has(plan.mark.sourceRelicId)) { emitted.add(plan.mark.sourceRelicId); emitRelicProc(attacker,current.active.relic); }
  }
}
