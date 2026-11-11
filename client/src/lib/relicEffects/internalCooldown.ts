import { gameClock } from "@/lib/gameClock";
import { resolveCreatureSpellCooldown } from "@/lib/spellScaling";
import { getSpellLevelValue } from "@/lib/spellSystem";
import type { Creature } from "@/lib/creature";
import type { ActiveRelicEffectState } from "./runtime";

export type EffectCooldownReservation = { readyAt?: number; cooldownMs?: number };

/** Reserve a generic event-effect cooldown before it can synchronously publish
 * another event. `null` means still cooling down; `undefined` means no generic
 * cooldown was authored. */
export function reserveEffectInternalCooldown(creature: Creature, entry: ActiveRelicEffectState, level: number, now = gameClock.wallNow()): EffectCooldownReservation | null | undefined {
  const values = entry.effect.internalCooldownSeconds;
  if (!values?.length) return undefined;
  if (now < (entry.effectReadyAt ?? 0)) return null;
  const base = getSpellLevelValue(values, level);
  const seconds = entry.effect.internalCooldownPolicy === "fixed" ? base : resolveCreatureSpellCooldown(creature, base);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const reservation = { readyAt: entry.effectReadyAt, cooldownMs: entry.effectCooldownMs };
  entry.effectCooldownMs = seconds * 1000;
  entry.effectReadyAt = now + entry.effectCooldownMs;
  return reservation;
}

export function rollbackEffectInternalCooldown(entry: ActiveRelicEffectState, reservation: EffectCooldownReservation | undefined) {
  if (!reservation) return;
  entry.effectReadyAt = reservation.readyAt;
  entry.effectCooldownMs = reservation.cooldownMs;
}
