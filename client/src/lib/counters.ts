import { gameClock } from "@/lib/gameClock";
/**
 * Counters are game-wide measurements attached to a creature.  They are
 * intentionally generic so future systems can record spells, kills, damage,
 * room events, etc. without creating a new counter implementation.
 */
export const COUNTER_KEYS = [
  "autoAttacksPerformedNumber.thisCreature_all",
  "autoAttacksPerformedNumber.thisRoom",
  "autoAttacksPerformedNumber.thisRun",
  "autoAttacksPerformedNumber.lastSecond",
  "autoAttacksPerformedNumber.last4Seconds",
  "autoAttacksPerformedNumber.last10Seconds",
] as const;

export type CounterKey = typeof COUNTER_KEYS[number];

export type CounterState = {
  all: number;
  thisRoom: number;
  thisRun: number;
  autoAttackTimestamps: number[];
  named: Record<string, number>;
};

export function createCounterState(): CounterState {
  return { all: 0, thisRoom: 0, thisRun: 0, autoAttackTimestamps: [], named: {} };
}

function prune(state: CounterState, now = gameClock.wallNow()) {
  state.autoAttackTimestamps = state.autoAttackTimestamps.filter((time) => now - time <= 10_000);
}

export function recordAutoAttack(state: CounterState, now = gameClock.wallNow()) {
  prune(state, now);
  state.all += 1;
  state.thisRoom += 1;
  state.thisRun += 1;
  state.autoAttackTimestamps.push(now);
}

export function resetRoomCounters(state: CounterState) {
  state.thisRoom = 0;
  state.named = {};
}

export function resetRunCounters(state: CounterState) {
  state.thisRun = 0;
  state.thisRoom = 0;
  state.named = {};
}

export function getCounter(state: CounterState, key: string, now = gameClock.wallNow()): number {
  prune(state, now);
  switch (key) {
    case "autoAttacksPerformedNumber.thisCreature_all": return state.all;
    case "autoAttacksPerformedNumber.thisRoom": return state.thisRoom;
    case "autoAttacksPerformedNumber.thisRun": return state.thisRun;
    case "autoAttacksPerformedNumber.lastSecond": return state.autoAttackTimestamps.filter((time) => now - time <= 1_000).length;
    case "autoAttacksPerformedNumber.last4Seconds": return state.autoAttackTimestamps.filter((time) => now - time <= 4_000).length;
    case "autoAttacksPerformedNumber.last10Seconds": return state.autoAttackTimestamps.length;
    default: return Number(state.named?.[key]) || 0;
  }
}

/** Counters which have been implemented and are safe to reference in data. */
export const COUNTER_IMPLEMENTATION_STATUS = {
  "autoAttacksPerformedNumber.thisCreature_all": true,
  "autoAttacksPerformedNumber.thisRoom": true,
  "autoAttacksPerformedNumber.thisRun": true,
  "autoAttacksPerformedNumber.lastSecond": true,
  "autoAttacksPerformedNumber.last4Seconds": true,
  "autoAttacksPerformedNumber.last10Seconds": true,
} as const;

/** Shared modulo logic for legacy auto counters and scoped landed-hit counters. */
export function counterMatchesModulo(value: number, divisor: number, remainder = 0) {
  const every = Math.floor(Number(divisor));
  return Number.isFinite(value) && every > 0 && Number.isFinite(every) && value % every === Number(remainder);
}
export function setCounter(state: CounterState, key: string, value: number) {
  state.named ??= {};
  const safe = Number.isFinite(value) ? Math.max(0,Math.floor(value)) : 0;
  if (safe === 0) delete state.named[key]; else state.named[key] = safe;
  return safe;
}
