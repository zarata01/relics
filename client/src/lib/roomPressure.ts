import type { Creature } from "@/lib/creature";
import { getEligibleRelics } from "@/lib/worlds";
import type { MonsterRelicAssignment } from "@/lib/worlds/types";
import { getRelicMaxLevel } from "@/lib/relicTypes";

export const ROOM_PRESSURE = {
  entryDeadlineMs: 240_000, clearDelayMs: 30_000, intervalMs: 20_000,
  livingCap: 10, firstCount: 3, countIncrease: 3,
  grantsMin: 3, grantsMax: 5, levelMin: 1, levelMax: 2, healthRefillFraction: 0.5,
} as const;
export type RoomPressureState = { elapsedMs: number; initialClearAtMs?: number; nextWaveAtMs: number; waveCount: number };
export function createRoomPressureState(): RoomPressureState {
  return { elapsedMs: 0, nextWaveAtMs: ROOM_PRESSURE.entryDeadlineMs, waveCount: 0 };
}
/** Initial-clear time is latched once. One due event per pulse, never a catch-up burst. */
export function advanceRoomPressure(state: RoomPressureState, dt: number, initialClear: boolean): { state: RoomPressureState; due: boolean } {
  const next = { ...state, elapsedMs: state.elapsedMs + Math.max(0, dt) };
  if (initialClear && next.initialClearAtMs === undefined) next.initialClearAtMs = next.elapsedMs;
  if (next.waveCount === 0) next.nextWaveAtMs = Math.min(ROOM_PRESSURE.entryDeadlineMs,
    next.initialClearAtMs === undefined ? Infinity : next.initialClearAtMs + ROOM_PRESSURE.clearDelayMs);
  const due = next.elapsedMs >= next.nextWaveAtMs;
  if (due) { next.waveCount += 1; next.nextWaveAtMs = next.elapsedMs + ROOM_PRESSURE.intervalMs; }
  return { state: next, due };
}
export function pressureSpawnCount(wave: number, livingCount: number): number {
  return Math.min(Math.max(0, ROOM_PRESSURE.livingCap - livingCount),
    Math.min(ROOM_PRESSURE.livingCap, ROOM_PRESSURE.firstCount + Math.max(0, wave - 1) * ROOM_PRESSURE.countIncrease));
}
export function pressureGrantCount(): number {
  return ROOM_PRESSURE.grantsMin + Math.floor(Math.random() * (ROOM_PRESSURE.grantsMax - ROOM_PRESSURE.grantsMin + 1));
}
/** Preserve equipment; distribute each grant's 1–2 rank units, including overflow.
 * All loops are bounded by finite pool rank capacity, even for long room stays. */
export function growPressureRelics(monsterId: string, current: readonly MonsterRelicAssignment[], grants: number): MonsterRelicAssignment[] {
  const pool = getEligibleRelics(monsterId);
  const levels = new Map(current.map(item => [item.relicId, { ...item }]));
  const capacity = pool.reduce((sum, relic) => sum + Math.max(0, getRelicMaxLevel(relic) - (levels.get(relic.id)?.level ?? 0)), 0);
  const count = Math.min(capacity, Math.max(0, Math.floor(grants)));
  for (let grant = 0; grant < count; grant += 1) {
    let units = ROOM_PRESSURE.levelMin + Math.floor(Math.random() * (ROOM_PRESSURE.levelMax - ROOM_PRESSURE.levelMin + 1));
    while (units > 0) {
      const available = pool.filter(relic => (levels.get(relic.id)?.level ?? 0) < getRelicMaxLevel(relic));
      if (!available.length) return [...levels.values()];
      const relic = available[Math.floor(Math.random() * available.length)];
      const old = levels.get(relic.id);
      const amount = Math.min(units, getRelicMaxLevel(relic) - (old?.level ?? 0));
      levels.set(relic.id, { ...old, relicId: relic.id, level: (old?.level ?? 0) + amount });
      units -= amount;
    }
  }
  return [...levels.values()];
}
/** Pressure's HP refill is a pool adjustment, not a spell/regen healing offer.
 * No mana/shield refill, dead-actor revival or healing-power multiplier. */
export function refillPressureHealth(creature: Creature): number {
  if (!creature.isAlive() || !Number.isFinite(creature.stats.maxHp)) return 0;
  const before = creature.stats.currentHp;
  creature.stats.currentHp = Math.min(creature.stats.maxHp, before + creature.stats.maxHp * ROOM_PRESSURE.healthRefillFraction);
  return Math.max(0, creature.stats.currentHp - before);
}
