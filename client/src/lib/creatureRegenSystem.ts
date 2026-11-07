import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";

export const DEFAULT_HP_REGEN_INTERVAL_MS = 1000;
export const DEFAULT_MANA_REGEN_INTERVAL_MS = 1000;
export const MIN_REGEN_INTERVAL_MS = 50;
export const REGEN_POLL_INTERVAL_MS = 25;
export type CreatureRegenOptions = {
  hpIntervalMs?: number; manaIntervalMs?: number;
  onHealthGained?: (amount: number) => void; onManaGained?: (amount: number) => void;
};
type RegenClock = { elapsedMs: number; intervalMs: number };
export type CreatureRegenState = { hp: RegenClock; mana: RegenClock };
export function createCreatureRegenState(): CreatureRegenState {
  return { hp: { elapsedMs: 0, intervalMs: 0 }, mana: { elapsedMs: 0, intervalMs: 0 } };
}
/** Optional adapter base intervals keep their legacy override role. Creature
 * interval stats are live multipliers of that base (default baseline=1 second). */
export function getCreatureRegenIntervalMs(creature: Creature, resource: "hp" | "mana", options: CreatureRegenOptions = {}) {
  const value = resource === "hp" ? creature.stats.hpRegenIntervalSeconds : creature.stats.manaRegenIntervalSeconds;
  const base = resource === "hp" ? options.hpIntervalMs ?? DEFAULT_HP_REGEN_INTERVAL_MS : options.manaIntervalMs ?? DEFAULT_MANA_REGEN_INTERVAL_MS;
  const interval = base * value;
  return Number.isFinite(interval) && interval > 0 ? Math.max(MIN_REGEN_INTERVAL_MS, interval) : MIN_REGEN_INTERVAL_MS;
}
/** Shared timed tick logic for browser adapters and Creature.tick. Rates remain
 * HP/mana per SECOND; the actual pulse amount is rate × live tick duration.
 * One pulse maximum per step; no paused-tab/offline catch-up avalanche. */
export function advanceCreatureRegen(creature: Creature, state: CreatureRegenState, deltaMs: number, options: CreatureRegenOptions = {}) {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
  if (!creature.isAlive()) { state.hp.elapsedMs = 0; state.mana.elapsedMs = 0; return; }
  for (const resource of ["hp", "mana"] as const) {
    const clock = state[resource], interval = getCreatureRegenIntervalMs(creature, resource, options);
    // Preserve fractional tick progress when a live modifier changes interval.
    if (clock.intervalMs > 0 && clock.intervalMs !== interval) clock.elapsedMs *= interval / clock.intervalMs;
    clock.intervalMs = interval; clock.elapsedMs += deltaMs;
    if (clock.elapsedMs < interval) continue;
    clock.elapsedMs %= interval;
    if (resource === "hp") {
      if (!(creature.stats.can_regenerate_health > 0)) continue;
      if (creature.stats.currentHp >= creature.stats.maxHp && !(creature.stats.regen_when_full_health > 0)) continue;
      const rate = Number(creature.stats.hpRegen);
      if (!Number.isFinite(rate) || rate <= 0) continue;
      const gained = creature.gainHealth(rate * interval / 1000, { reason: "regen", source: creature, sourceId: "hp-regeneration" });
      if (gained > 0) options.onHealthGained?.(gained);
    } else {
      // Skip the whole offer at full mana unless a mechanic explicitly allows
      // it. The elapsed pulse was consumed above: no deferred overflow bank.
      if (creature.stats.currentMana >= creature.stats.maxMana && !(creature.stats.regen_mana_at_full_mana > 0)) continue;
      const rate = Number(creature.stats.manaRegen);
      if (!Number.isFinite(rate) || rate <= 0) continue;
      const gained = creature.gainMana(rate * interval / 1000, {reason:"regen",sourceId:"mana-regeneration"});
      if (gained > 0) options.onManaGained?.(gained);
    }
  }
}
type RegenRegistration = { creature: Creature; options: CreatureRegenOptions; state: CreatureRegenState; previous: number };
const regenRegistrations = new Set<RegenRegistration>();
let sharedRegenTimer: ReturnType<typeof gameClock.setInterval> | undefined;
/** Shared wake-up only: every creature retains its own elapsed clocks, live
 * intervals, amounts and callbacks. No coarser gameplay tick or lost fractions. */
export function startCreatureRegen(creature: Creature, options: CreatureRegenOptions = {}) {
  const registration: RegenRegistration = { creature, options, state: createCreatureRegenState(), previous: gameClock.wallNow() };
  regenRegistrations.add(registration);
  if (sharedRegenTimer === undefined) {
    sharedRegenTimer = gameClock.setInterval(() => {
      const now = gameClock.wallNow();
      // New/removed registrations during a callback must not perturb this pulse.
      for (const entry of [...regenRegistrations]) {
        if (!regenRegistrations.has(entry)) continue;
        const elapsed = Math.max(0, now - entry.previous); entry.previous = now;
        try { advanceCreatureRegen(entry.creature, entry.state, elapsed, entry.options); }
        catch (error) { queueMicrotask(() => { throw error; }); }
      }
    }, REGEN_POLL_INTERVAL_MS);
  }
  return () => {
    regenRegistrations.delete(registration);
    if (!regenRegistrations.size) { gameClock.clearInterval(sharedRegenTimer); sharedRegenTimer = undefined; }
  };
}
