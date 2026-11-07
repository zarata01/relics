import { gameClock } from "@/lib/gameClock";
import type { Creature, ElementStats } from "@/lib/creature";

/** Percentage points, flat power, and a linear multiplier increase per second.
 * Every element owns its own copy, so relics can modify one element independently.
 */
export const DEFAULT_ABSORBED_POWER_SETTINGS = {
  absorbedPowerDecayPercent: 1,
  absorbedPowerDecayFlat: 1,
  absorbedPowerDecayBaseLevel: 1,
  absorbedPowerDecayLevelIncreasePerSecond: 1,
  absorbedPowerDecayIntervalSeconds: 1,
  absorbedPowerDecayDelaySeconds: 3,
} as const;

const nonNegative = (value: number, fallback = 0) => Number.isFinite(value) ? Math.max(0, value) : fallback;

export function resetElementAbsorptionDecay(element: ElementStats, now = 0) {
  element.absorbedPowerDecayLevel = nonNegative(element.absorbedPowerDecayBaseLevel, 1);
  element.absorbedPowerLastDecayAt = now;
}

/** Store only accepted power. Failed/full-pool attempts never reset the clock. */
export function storeAbsorbedPower(element: ElementStats, amount: number, now = gameClock.wallNow()) {
  const capacity = nonNegative(element.maxAbsorbedPower);
  const current = Math.min(nonNegative(element.currentAbsorbedPower), capacity);
  element.currentAbsorbedPower = current;
  const accepted = Math.min(nonNegative(amount), Math.max(0, capacity - current));
  if (accepted <= 0) return 0;
  element.currentAbsorbedPower += accepted;
  element.absorbedPowerLastAbsorbedAt = now;
  resetElementAbsorptionDecay(element, now);
  return accepted;
}

export function getAbsorbedPowerDecayAmount(element: ElementStats) {
  const percent = nonNegative(element.absorbedPowerDecayPercent, 1);
  const flat = nonNegative(element.absorbedPowerDecayFlat, 1);
  const level = nonNegative(element.absorbedPowerDecayLevel, 1);
  return (nonNegative(element.currentAbsorbedPower) * percent / 100 + flat) * level;
}

/** Wait three seconds after absorption, then decay at x1, x2, x3, etc.
 * Wall-clock deadlines are per element and survive UI remounts / saved snapshots.
 * Catch-up uses the remaining power on EACH tick rather than a frozen initial value.
 */
export function decayElementAbsorbedPower(element: ElementStats, now = gameClock.wallNow()): boolean {
  const capacity = nonNegative(element.maxAbsorbedPower);
  const before = element.currentAbsorbedPower;
  element.currentAbsorbedPower = Math.min(nonNegative(before), capacity);
  if (element.currentAbsorbedPower <= 0) {
    const previousLevel = element.absorbedPowerDecayLevel;
    resetElementAbsorptionDecay(element);
    return before !== 0 || previousLevel !== element.absorbedPowerDecayLevel;
  }
  // An interval of zero intentionally pauses decay, allowing later relic effects.
  const intervalSeconds = nonNegative(element.absorbedPowerDecayIntervalSeconds, 1);
  if (intervalSeconds === 0) {
    element.absorbedPowerLastDecayAt = now;
    return before !== element.currentAbsorbedPower;
  }
  const intervalMs = Math.max(1, intervalSeconds * 1000);
  const increasePerSecond = nonNegative(element.absorbedPowerDecayLevelIncreasePerSecond, 1);
  if (!Number.isFinite(element.absorbedPowerLastDecayAt) || element.absorbedPowerLastDecayAt <= 0 || element.absorbedPowerLastDecayAt > now) {
    element.absorbedPowerLastDecayAt = now;
    return before !== element.currentAbsorbedPower;
  }
  const delayMs = nonNegative(element.absorbedPowerDecayDelaySeconds, 3) * 1000;
  // Backfill ONE stable origin for older/custom positive pools, rather than
  // accidentally restarting the grace period after every decay tick.
  if (!Number.isFinite(element.absorbedPowerLastAbsorbedAt) || element.absorbedPowerLastAbsorbedAt <= 0) {
    element.absorbedPowerLastAbsorbedAt = element.absorbedPowerLastDecayAt;
  }
  const graceEndsAt = element.absorbedPowerLastAbsorbedAt + delayMs;
  if (now < graceEndsAt) return before !== element.currentAbsorbedPower;
  // First decay is due at the end of the grace period (t=3s by default),
  // not after another full second. Idle grace time never raises the multiplier.
  element.absorbedPowerLastDecayAt = Math.max(element.absorbedPowerLastDecayAt, graceEndsAt - intervalMs);
  const ticks = Math.floor((now - element.absorbedPowerLastDecayAt) / intervalMs);
  if (ticks <= 0) return before !== element.currentAbsorbedPower;
  // Zero-rate configurations should not loop over a long offline interval.
  if (element.absorbedPowerDecayPercent <= 0 && element.absorbedPowerDecayFlat <= 0) {
    element.absorbedPowerDecayLevel += ticks * increasePerSecond * intervalSeconds;
    element.absorbedPowerLastDecayAt += ticks * intervalMs;
    return true;
  }
  if (element.absorbedPowerDecayLevel <= 0 && increasePerSecond === 0) {
    element.absorbedPowerLastDecayAt += ticks * intervalMs;
    return before !== element.currentAbsorbedPower;
  }
  for (let tick = 0; tick < ticks; tick += 1) {
    const decay = getAbsorbedPowerDecayAmount(element);
    element.currentAbsorbedPower = Math.max(0, element.currentAbsorbedPower - decay);
    element.absorbedPowerLastDecayAt += intervalMs;
    if (element.currentAbsorbedPower === 0) {
      resetElementAbsorptionDecay(element);
      break;
    }
    element.absorbedPowerDecayLevel += increasePerSecond * intervalSeconds;
  }
  return true;
}

/** Separate from HP/mana regeneration; runs once per creature, not per relic.
 * Fast polling does NOT multiply decay: the per-element deadline gates each tick.
 */
export function startCreatureAbsorptionDecay(creature: Creature, onChanged?: () => void) {
  if (typeof window === "undefined") return () => undefined;
  const update = () => { if (creature.decayAbsorbedPower(gameClock.wallNow())) onChanged?.(); };
  update();
  const timer = gameClock.setInterval(update, 100);
  return () => gameClock.clearInterval(timer);
}
