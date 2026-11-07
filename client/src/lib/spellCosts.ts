import { gameClock } from "@/lib/gameClock";
import { getResourceSpendLineage, getManaCost, spendQuotedMana } from "@/lib/manaSpending";
import { expireTemporaryShields, getTotalUniversalShield } from "@/lib/temporaryShields";
import { CREATURE_ELEMENTS, type Creature } from "@/lib/creature";
import type { SpellResourceCost } from "@/lib/relicSpellTypes";
import { resolveSpellAmount } from "@/lib/spellSystem";
type ResourceAdapter = { quote?: (caster:Creature,amount:number)=>number; read: (caster: Creature) => number; spend: (caster: Creature, amount: number) => number | void; reserve?: number; prepare?: (caster: Creature, now: number) => void };
const resources: Record<string, ResourceAdapter> = {
  mana: { quote:(c,n)=>getManaCost(c,n,"spell"),read:c=>c.stats.currentMana,spend:(c,n)=>spendQuotedMana(c,n,n,"spell") },
  health: { read: c => c.stats.currentHp, spend: (c, n) => { c.loseHealth(n, {reason:"cost",sourceId:"spell-cost"}); }, reserve: 1 },
  shield: { prepare: (c,now) => expireTemporaryShields(c,now), read: c => getTotalUniversalShield(c), spend: (c, n) => { c.loseShield(n,false,{sourceId:"spell-cost",lineage:getResourceSpendLineage(c)}); } },
};
// Elemental stored power is a first-class spell resource, not a hard-coded nova cost.
for (const element of CREATURE_ELEMENTS) resources[`absorbedPower:${element}`] = {
  prepare: (caster, now) => { caster.decayAbsorbedPower(now); },
  read: caster => caster.getElement(element).currentAbsorbedPower,
  spend: (caster, amount) => { caster.consumeAbsorbedPower(amount, element); },
};
/** Custom resources can opt in without changing the spell executor. */
export function registerSpellResource(name: string, adapter: ResourceAdapter) { resources[name] = adapter; }
export function consumeSpellCostsDetailed(caster: Creature, costs: SpellResourceCost[] = [], level = 1, now = gameClock.wallNow(), validate?: (receipt: Record<string,number>) => boolean): Record<string, number> | undefined {
  const groups = new Map<string, { amount: number; all: boolean; minimum: number }>();
  for (const cost of costs) {
    if (cost.mode !== undefined && cost.mode !== "all" && cost.mode !== "amount") return undefined;
    const all = cost.mode === "all";
    // An all-pool entry owns the whole resource: no ambiguous mixed/duplicate
    // costs in the same pool. Its amount marker is intentionally unused.
    const previous = groups.get(cost.resource);
    if (previous && (previous.all || all)) return undefined;
    if (!all && cost.minimum !== undefined) return undefined;
    const minimum = all ? cost.minimum ?? 1 : 0;
    const amount = all ? 0 : resolveSpellAmount(caster, cost.amount, level);
    if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(minimum) || (all && minimum <= 0)) return undefined;
    groups.set(cost.resource, { amount: (previous?.amount ?? 0) + amount, all, minimum });
  }
  const totals: Record<string, number> = {};
  for (const [resource, group] of groups) {
    const adapter = resources[resource]; if (!adapter) return undefined;
    adapter.prepare?.(caster, now);
    const available = adapter.read(caster) - (adapter.reserve ?? 0);
    if (!Number.isFinite(available)) return undefined;
    const amount = group.all ? available : adapter.quote ? adapter.quote(caster, group.amount) : group.amount;
    if (!Number.isFinite(amount) || amount < 0 || available < amount || (group.all && amount < group.minimum)) return undefined;
    totals[resource] = amount;
  }
  // Damage/effects bind to the exact payment proposal before any resource loss.
  if (validate && !validate(totals)) return undefined;
  const paid: Record<string, number> = {};
  for (const [resource, amount] of Object.entries(totals)) {
    const actual = resources[resource].spend(caster, amount);
    // Legacy custom adapters return void and promise exact quoted payment.
    // Mana returns its immutable removed amount, not net change after reactions.
    paid[resource] = typeof actual === "number" && Number.isFinite(actual) ? Math.max(0, actual) : amount;
  }
  return paid;
}

export function consumeSpellCosts(caster: Creature, costs: SpellResourceCost[] = [], level=1,now=gameClock.wallNow()) { return consumeSpellCostsDetailed(caster,costs,level,now) !== undefined; }

export function selectSpellResource(caster: Creature, prefix: string, minimum: number, now=gameClock.wallNow()) {
  const choices=Object.entries(resources).filter(([name])=>name.startsWith(`${prefix}:`)).map(([name,adapter])=> {
    adapter.prepare?.(caster,now);return {name,available:adapter.read(caster)-(adapter.reserve ?? 0)};
  }).filter(c=>Number.isFinite(c.available) && c.available>=minimum);
  return choices.reduce<typeof choices[number] | undefined>((best,c)=>!best || c.available>best.available ? c:best,undefined)?.name;
}

/** Scalar cast facts built from the exact quoted/committed payment receipt.
 * Per-resource values avoid adding unlike HP/mana/shield units in formulas.
 * The legacy consumedResource sum/selected-pool meaning stays compatible. */
export function buildSpellCostFacts(receipt: Record<string, number>, selectedResource?: string): Record<string, number> {
  return { ...Object.fromEntries(Object.entries(receipt).map(([resource, amount]) => [`consumedResource:${resource}`, amount])),
    consumedResource: selectedResource ? receipt[selectedResource] ?? 0 : Object.values(receipt).reduce((sum, amount) => sum + amount, 0) };
}
