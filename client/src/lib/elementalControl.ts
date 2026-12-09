import type { ElementStats } from "@/lib/creature";

/** Relics change these per-element conversion rates through changeStat. */
export const DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT = 20;
export const DEFAULT_CONTROL_SPELL_DAMAGE_PERCENT_PER_POINT = 0.1;
function nonnegative(value: number | undefined, fallback = 0) {
  return Number.isFinite(value) ? Math.max(0, value!) : fallback;
}
export function getControlAbsorptionCapacityBonus(control: number, capacityPerPoint = DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT) {
  return nonnegative(control) * nonnegative(capacityPerPoint, DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT);
}
/** Percentage points, NOT a multiplier: Control 100 => +10% by default. */
export function getControlSpellDamageIncrease(element: Pick<ElementStats, "control" | "controlSpellDamagePercentPerPoint">) {
  return nonnegative(element.control) * nonnegative(element.controlSpellDamagePercentPerPoint, DEFAULT_CONTROL_SPELL_DAMAGE_PERCENT_PER_POINT);
}
