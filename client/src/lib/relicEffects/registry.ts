import { actHandlers } from "./acts";
import { triggerHandlers } from "./triggers";

/**
 * The effect architecture is intentionally split into two independent registries:
 * triggers describe WHEN something happens; effects describe WHAT happens.
 * There is no trigger×act combination table anymore.
 */
export const triggers = triggerHandlers;
export const effects = actHandlers;
/** @deprecated Use `effects`; retained for callers using the original runtime name. */
export const acts = effects;

export function isTriggerImplemented(trigger: keyof typeof triggers) {
  return typeof triggers[trigger] === "function";
}

export function isEffectImplemented(effect: keyof typeof effects) {
  return typeof effects[effect] === "function";
}

/** @deprecated Use isEffectImplemented. */
export const isActImplemented = isEffectImplemented;
