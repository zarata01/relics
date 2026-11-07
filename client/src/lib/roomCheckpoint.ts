import type { Run, RunRoom } from "@/lib/runStorage";

/** Saved pools/ranks/owned stacks survive entry; transient combat does not.
 * This operates on a clone and never reapplies equipment or refills resources. */
export function prepareEntrySnapshot(snapshot: Run["playerSnapshot"]): Run["playerSnapshot"] {
  if (!snapshot) return undefined;
  const clean = structuredClone(snapshot);
  clean.relicLevels ??= {};
  if (clean.stats?.elements) {
    for (const element of Object.values(clean.stats.elements) as Array<Record<string, unknown>>) {
      element.currentElementShield = 0;
    }
  }
  if (clean.stackingState?.relics) {
    for (const tracks of Object.values(clean.stackingState.relics)) {
      for (const state of Object.values(tracks)) state.spellCooldowns = {};
    }
  }
  // Temporary shields/statuses/auras/projectiles/queued casts are not serialized
  // by the cleaned snapshot owner. Stack objective reset timers are not buffs.
  return clean;
}

/** Old saves have no true entry state. Keep their encounter identity, but do not
 * pretend that saved survivors/paid choices are the original attempt. */
export function originalRoomSetup(room: RunRoom): RunRoom {
  const clean = structuredClone(room);
  delete clean.altarState;
  delete clean.shrineState;
  delete clean.bossState;
  delete clean.combatState;
  delete clean.cacheState;
  return clean;
}
