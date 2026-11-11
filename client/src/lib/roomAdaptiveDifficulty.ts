import type {
  MonsterEncounterSpec,
  MonsterRelicAssignment,
} from "@/lib/worlds/types";
import { getEligibleRelics } from "@/lib/worlds";
import { getRelicMaxLevel } from "@/lib/relicTypes";

export type AdaptiveElement = "physical" | "fire" | "cold" | "light";
export type AdaptiveRules = {
  fastClearMs: number;
  fastClearAdvanceMs: number;
  maxSpawnAdvanceMs: number;
  maxStrengthStacks: number;
  levelPerStack: number;
  maxExtraRelics: number;
};
export type AdaptiveRoomState = {
  stacks: number;
  spawnAdvanceMs: number;
  activeBatchStartedAt?: number;
};

export function createAdaptiveRoomState(): AdaptiveRoomState {
  return { stacks: 0, spawnAdvanceMs: 0 };
}

/** A clear only raises pressure when it was genuinely quick; both pacing and power have hard caps. */
export function recordAdaptiveClear(
  state: AdaptiveRoomState,
  elapsedMs: number,
  rules: AdaptiveRules
): AdaptiveRoomState {
  if (elapsedMs > rules.fastClearMs)
    return { ...state, activeBatchStartedAt: undefined };
  return {
    stacks: Math.min(rules.maxStrengthStacks, state.stacks + 1),
    spawnAdvanceMs: Math.min(
      rules.maxSpawnAdvanceMs,
      state.spawnAdvanceMs + rules.fastClearAdvanceMs
    ),
    activeBatchStartedAt: undefined,
  };
}

function preferredRelics(
  monsterId: string,
  element: AdaptiveElement | undefined
) {
  const pool = getEligibleRelics(monsterId);
  // These are the catalog's explicit tank tags: hp supplies health, defense supplies
  // mitigation, and the observed element supplies a counter-resistance/absorption relic.
  return pool.filter(
    relic =>
      relic.tags.includes("health") ||
      relic.tags.includes("defense") ||
      (!!element && relic.tags.includes(element))
  );
}

/** Reinforce only a future finite-room spawn. Altar specs never call this path. */
export function reinforceAdaptiveSpawn(
  spec: MonsterEncounterSpec,
  stacks: number,
  maxExtraRelics: number,
  element?: AdaptiveElement
): MonsterEncounterSpec {
  if (stacks <= 0) return spec;
  const levels = new Map<string, MonsterRelicAssignment>(
    spec.relics.map(relic => [relic.relicId, { ...relic }])
  );
  const candidates = preferredRelics(spec.monsterId, element);
  const desiredExtras = Math.min(Math.max(0, maxExtraRelics), stacks);
  for (const relic of candidates) {
    const current = levels.get(relic.id);
    if (current) {
      current.level = Math.min(getRelicMaxLevel(relic), current.level + stacks);
      continue;
    }
    if (levels.size >= spec.relics.length + desiredExtras) break;
    levels.set(relic.id, {
      relicId: relic.id,
      level: Math.min(getRelicMaxLevel(relic), 1 + Math.floor(stacks / 2)),
      selectedTag: element,
    });
  }
  return {
    ...spec,
    level: spec.level + stacks,
    levelScaling: "endless",
    relics: [...levels.values()],
  };
}
