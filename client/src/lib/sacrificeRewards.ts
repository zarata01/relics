import { expireTemporaryShields, getTotalUniversalShield } from "@/lib/temporaryShields";
import contract from "@shared/relicEditorContract.json";
import type { Creature } from "@/lib/creature";
import type { Relic, RelicTier } from "@/lib/relicTypes";
import { spendQuotedMana } from "@/lib/manaSpending";
import { formatStatLabel, statUnit } from "@/lib/descriptions/formatters";

export type SacrificeResource = "health" | "mana" | "shield";
export type SacrificeDefinition = { resource: SacrificeResource; percentOfMaximum: number; minimumRemaining?: number };
export type SacrificeQuote = SacrificeDefinition & { amount: number; current: number; maximum: number; affordable: boolean; minimumRemaining: number };
export type LootContext = { phase: number; layer: number; worldNumber: number; paid: number; maxHp: number; maxMana: number };
export type LootAmount = number | { base: number; perPhase?: number; perLayer?: number; perPaid?: number; perWorld?: number; min?: number; max?: number; precision?: number };
export type LootReward =
  | { kind: "stat"; stat: string; amount: LootAmount }
  | { kind: "currency"; currency: "exp" | "bloodShards" | "soulShards"; amount: LootAmount }
  | { kind: "relic"; tiers?: RelicTier[]; tags?: string[]; relicIds?: string[]; count?: LootAmount };
export type LootChoice = { weight: number; minPhase?: number; maxPhase?: number; rewards: LootReward[] };
export type LootTable = { guaranteed?: LootReward[]; choices?: LootChoice[]; rolls?: number };
export type ResolvedLootReward =
  | { kind: "stat"; stat: string; amount: number }
  | { kind: "currency"; currency: "exp" | "bloodShards" | "soulShards"; amount: number }
  | { kind: "relic"; relicId: string };

/** Deterministic membership rolls; no arbitrary code/eval in structured loot. */
export function createLootRng(seed: string) {
  let state = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619) >>> 0;
  return () => { state += 0x6D2B79F5; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function quoteSacrifice(creature: Creature, definition: SacrificeDefinition): SacrificeQuote {
  if (!["health","mana","shield"].includes(definition.resource)) throw new Error("Unknown sacrifice resource");
  if (definition.resource === "shield") expireTemporaryShields(creature);
  const current = definition.resource === "health" ? creature.stats.currentHp : definition.resource === "mana" ? creature.stats.currentMana : getTotalUniversalShield(creature);
  const maximum = definition.resource === "health" ? creature.stats.maxHp : definition.resource === "mana" ? creature.stats.maxMana : creature.stats.maxShield;
  const minimumRemaining = Math.max(definition.resource === "health" ? 1 : 0, definition.minimumRemaining ?? 0);
  const amount = Math.ceil(maximum * definition.percentOfMaximum / 100);
  const valid = Number.isFinite(amount) && amount > 0 && Number.isFinite(current) && Number.isFinite(minimumRemaining) && definition.percentOfMaximum > 0 && definition.percentOfMaximum <= 100;
  return { ...definition, current, maximum, minimumRemaining, amount, affordable: valid && creature.isAlive() && current - amount >= minimumRemaining };
}
/** Requote at commitment. HP is a direct payment, NOT an incoming hit/HP-damage event. */
export function paySacrifice(creature: Creature, quote: SacrificeQuote) {
  const fresh = quoteSacrifice(creature, quote);
  if (!fresh.affordable || fresh.amount !== quote.amount) return false;
  if (quote.resource === "health") creature.loseHealth(quote.amount, {reason:"cost",sourceId:"sacrifice"});
  else if (quote.resource === "mana") spendQuotedMana(creature, quote.amount, quote.amount, "generic");
  else creature.loseShield(quote.amount);
  return true;
}
export function resolveLootAmount(amount: LootAmount, context: LootContext) {
  const raw = typeof amount === "number" ? amount : amount.base + (amount.perPhase ?? 0) * Math.max(0, context.phase - 1) + (amount.perLayer ?? 0) * context.layer + (amount.perPaid ?? 0) * context.paid + (amount.perWorld ?? 0) * Math.max(0, context.worldNumber - 1);
  if (!Number.isFinite(raw)) throw new Error("Loot amount must be finite");
  const bounded = typeof amount === "number" ? raw : Math.max(amount.min ?? 0, Math.min(amount.max ?? Infinity, raw));
  if (!Number.isFinite(bounded)) throw new Error("Loot amount bounds must be finite");
  const precision = typeof amount === "number" ? 4 : Math.max(0, Math.min(4, Math.floor(amount.precision ?? 0)));
  return Math.round(bounded * 10 ** precision) / 10 ** precision;
}
export function resolveLootTable(table: LootTable, context: LootContext, catalog: readonly Relic[], rng: () => number): ResolvedLootReward[] {
  const declared = [...(table.guaranteed ?? [])];
  const choices = (table.choices ?? []).filter(c => Number.isFinite(c.weight) && c.weight > 0 && context.phase >= (c.minPhase ?? 1) && context.phase <= (c.maxPhase ?? Infinity));
  for (let roll = 0; roll < Math.min(32, Math.max(0, Math.floor(table.rolls ?? (choices.length ? 1 : 0)))); roll++) {
    let value = rng() * choices.reduce((sum, c) => sum + c.weight, 0);
    const choice = choices.find(c => { value -= c.weight; return value < 0; });
    if (choice) declared.push(...choice.rewards);
  }
  return declared.flatMap((reward): ResolvedLootReward[] => {
    if (reward.kind === "stat") { const amount = resolveLootAmount(reward.amount, context); if (amount <= 0 || !contract.statPaths.includes(reward.stat) || /(^current|\.current|\.maxAbsorbedPower$|LastAbsorbedAt$|LastDecayAt$|DecayLevel$|^maxShield$)/.test(reward.stat)) throw new Error("Invalid permanent stat loot"); return [{ kind: "stat", stat: reward.stat, amount }]; }
    if (reward.kind === "currency" && !["exp","bloodShards","soulShards"].includes(reward.currency)) throw new Error("Unknown loot currency");
    if (reward.kind === "currency") return [{ kind: "currency", currency: reward.currency, amount: Math.max(0, Math.floor(resolveLootAmount(reward.amount, context))) }];
    if (reward.kind !== "relic") throw new Error("Unknown structured loot reward kind");
    const pool = catalog.filter(r => r.type === "normal" && !r.dropRestricted && (!reward.tiers?.length || reward.tiers.includes(r.tier)) && (!reward.tags?.length || reward.tags.some(tag => r.tags.includes(tag))) && (!reward.relicIds?.length || reward.relicIds.includes(r.id))).sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    if (!pool.length) throw new Error("No eligible normal relics in this loot pool");
    const count = Math.max(1, Math.min(8, Math.floor(resolveLootAmount(reward.count ?? 1, context))));
    return Array.from({ length: count }, () => ({ kind: "relic" as const, relicId: pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))].id }));
  });
}
export function describeLootRewards(rewards: readonly ResolvedLootReward[], catalog: readonly Relic[]) {
  return rewards.map(r => r.kind === "stat" ? `+${r.amount}${statUnit(r.stat)} ${formatStatLabel(r.stat)} (this run)` : r.kind === "currency" ? `${r.amount} ${r.currency === "exp" ? "BODY EXP" : r.currency === "bloodShards" ? "blood shards" : "soul shards"}` : `Relic: ${catalog.find(item => item.id === r.relicId)?.name ?? r.relicId}`);
}
