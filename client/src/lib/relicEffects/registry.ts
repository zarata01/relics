import { actHandlers } from "./acts";
import { triggerHandlers } from "./triggers";

/**
 * The effect architecture is intentionally split into two independent registries:
 * triggers describe WHEN something happens; acts describe WHAT happens.
 * There is no trigger×act combination table anymore.
 */
export const triggers = triggerHandlers;
export const acts = actHandlers;

export function isTriggerImplemented(trigger: keyof typeof triggers) {
  return typeof triggers[trigger] === "function";
}

export function isActImplemented(act: keyof typeof acts) {
  return typeof acts[act] === "function";
}
