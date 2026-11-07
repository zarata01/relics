import {
  queueDeferredPersistence,
  registerDeferredPersistenceProducer,
  flushDeferredPersistence,
} from "@/lib/deferredPersistence";
import spellDefinitions from "@/config/spells/index";
import {
  getMonsterSpellEntries,
  getMonsterSpellKillRequirements,
  isDeveloperSpell,
  isMonsterSpell,
  isUniqueMonsterSpell,
  getDeveloperSpellIds,
} from "@/lib/monsterSpellCatalog";
import { isBossExclusiveSpell } from "@/lib/bossSystem";
import {
  getActiveCharacterId,
  getCharacters,
  getDeveloperMode,
} from "@/lib/gameStorage";
import { enqueueProgressionNotice } from "@/lib/progressionNotices";
import { flagArchiveAlert } from "@/lib/archiveAlerts";
export const SPELL_SLOT_COUNT = 5;
export const DEFAULT_UNLOCKED_SPELL_SLOTS = 2;
export const DEFAULT_SPELL_ID = "elemental-hit";
export const STARTER_SPELL_IDS = [
  "fire-ring",
  "alpha-strike",
  "wuju-style",
  "meditate",
] as const;
export const SPELL_SLOT_BODY_LEVELS = [1, 1, 10, 20, 50] as const;
export function getUnlockedSpellSlotCount(characterId = activeCharacterKey()) {
  const bodyLevel =
    getCharacters().find(character => character.id === characterId)
      ?.bodyLevel ?? 1;
  return SPELL_SLOT_BODY_LEVELS.filter(
    requiredLevel => bodyLevel >= requiredLevel
  ).length;
}
export function getSpellSlotUnlockText(slotIndex: number) {
  return `Requires Body Level ${SPELL_SLOT_BODY_LEVELS[slotIndex] ?? 50}`;
}

export type SpellAchievementCounter =
  | "healingRegeneratedThisRun"
  | "damageTakenThisRun"
  | "lowHealthKillsThisRun"
  | "fireDamageDealtThisRun"
  | "coldDamageDealtThisRun"
  | "fireDamageDealtTotal"
  | "coldDamageDealtTotal"
  | "physicalDamageDealtThisRoom"
  | "lightDamageDealtThisRun"
  | "lightDamageDealtTotal"
  | "manaSpentThisRun"
  | "healthLostThisRun"
  | "healingGainedThisRoom"
  | "shieldDamageTakenThisRoom"
  | "fireDamageDealtThisRoom"
  | "coldDamageDealtThisRoom"
  | "lightDamageDealtThisRoom";
export type SpellAchievementState = Record<SpellAchievementCounter, number> & {
  unlockedSpellIds: string[];
  creatureKillsAllRuns: Record<string, number>;
  unlockRequirementsVersion: number;
};
const ACHIEVEMENTS_KEY = "relics.spell-achievements.v2";
const ACHIEVEMENTS_MIGRATION_KEY = `${ACHIEVEMENTS_KEY}.per-character`;
const ELEMENTAL_CORE_UNLOCK_VERSION = 2;
const ELEMENTAL_CORE_SPELL_IDS = ["fireball", "arc-of-light", "ice-storm"] as const;
function activeCharacterKey() {
  return getActiveCharacterId() ?? "no-character";
}
function achievementsKey(characterId = activeCharacterKey()) {
  return `${ACHIEVEMENTS_KEY}.${characterId}`;
}
function loadoutKey(id = activeCharacterKey()) {
  return `relics.spell-loadout.${id}.v2`;
}
export const SPELL_UNLOCK_REQUIREMENTS: Record<
  string,
  { label: string; counter: SpellAchievementCounter; target: number }
> = {
  fireball: {
    label: "Deal 1,000 fire damage in total",
    counter: "fireDamageDealtTotal",
    target: 1000,
  },
  "arc-of-light": {
    label: "Deal 1,000 lightning damage in total",
    counter: "lightDamageDealtTotal",
    target: 1000,
  },
  "ice-storm": {
    label: "Deal 1,000 cold damage in total",
    counter: "coldDamageDealtTotal",
    target: 1000,
  },
  heal: {
    label: "Regenerate 40 health in one run",
    counter: "healingRegeneratedThisRun",
    target: 40,
  },
  barrier: {
    label: "Take 80 damage in one run",
    counter: "damageTakenThisRun",
    target: 80,
  },
  "last-stand": {
    label: "Kill 1 monster while below 50% HP in one run",
    counter: "lowHealthKillsThisRun",
    target: 1,
  },
  "fire-bolt": {
    label: "Deal 60 fire damage in one run",
    counter: "fireDamageDealtThisRun",
    target: 60,
  },
  "frost-bolt": {
    label: "Deal 60 cold damage in one run",
    counter: "coldDamageDealtThisRun",
    target: 60,
  },
  "heavy-strike": {
    label: "Deal 100 physical damage in one room",
    counter: "physicalDamageDealtThisRoom",
    target: 100,
  },
  "lightning-bolt": {
    label: "Deal 60 light damage in one run",
    counter: "lightDamageDealtThisRun",
    target: 60,
  },
  "arcane-strike": {
    label: "Spend 500 mana in one run",
    counter: "manaSpentThisRun",
    target: 500,
  },
  "blood-pact": {
    label: "Lose 200 health in one run",
    counter: "healthLostThisRun",
    target: 200,
  },
  "inferno-crush": {
    label: "Deal 120 fire damage in one room",
    counter: "fireDamageDealtThisRoom",
    target: 120,
  },
  "glacial-lance": {
    label: "Deal 120 cold damage in one room",
    counter: "coldDamageDealtThisRoom",
    target: 120,
  },
  "radiant-smite": {
    label: "Deal 120 lightning damage in one room",
    counter: "lightDamageDealtThisRoom",
    target: 120,
  },
  "seismic-crush": {
    label: "Deal 200 physical damage in one room",
    counter: "physicalDamageDealtThisRoom",
    target: 200,
  },
};
export const SPELL_COMPLEX_UNLOCK_REQUIREMENTS: Record<
  string,
  {
    label: string;
    checks: Array<{ counter: SpellAchievementCounter; target: number }>;
  }
> = {
  "second-wind": {
    label: "Heal 30 health and take 50 shield damage in one room",
    checks: [
      { counter: "healingGainedThisRoom", target: 30 },
      { counter: "shieldDamageTakenThisRoom", target: 50 },
    ],
  },
};
/** These spells are ordinary player skills even when a monster also uses them. */
export function isStandardPlayerSpell(spellId: string) {
  return (
    spellId === DEFAULT_SPELL_ID ||
    STARTER_SPELL_IDS.includes(spellId as (typeof STARTER_SPELL_IDS)[number]) ||
    spellId in SPELL_UNLOCK_REQUIREMENTS ||
    spellId in SPELL_COMPLEX_UNLOCK_REQUIREMENTS
  );
}
export function getMonsterSpellUnlockRequirements(spellId: string) {
  return getMonsterSpellKillRequirements(spellId);
}
function hasMonsterSpellUnlock(state: SpellAchievementState, spellId: string) {
  return (
    isUniqueMonsterSpell(spellId) &&
    !isStandardPlayerSpell(spellId) &&
    getMonsterSpellUnlockRequirements(spellId).some(
      req =>
        Number(state.creatureKillsAllRuns?.[req.creatureId] ?? 0) >= req.target
    )
  );
}
export function defaultAchievementState(): SpellAchievementState {
  return {
    healingRegeneratedThisRun: 0,
    damageTakenThisRun: 0,
    lowHealthKillsThisRun: 0,
    fireDamageDealtThisRun: 0,
    coldDamageDealtThisRun: 0,
    fireDamageDealtTotal: 0,
    coldDamageDealtTotal: 0,
    physicalDamageDealtThisRoom: 0,
    lightDamageDealtThisRun: 0,
    lightDamageDealtTotal: 0,
    manaSpentThisRun: 0,
    healthLostThisRun: 0,
    healingGainedThisRoom: 0,
    shieldDamageTakenThisRoom: 0,
    fireDamageDealtThisRoom: 0,
    coldDamageDealtThisRoom: 0,
    lightDamageDealtThisRoom: 0,
    unlockedSpellIds: [DEFAULT_SPELL_ID, ...STARTER_SPELL_IDS],
    creatureKillsAllRuns: {},
    unlockRequirementsVersion: ELEMENTAL_CORE_UNLOCK_VERSION,
  };
}
function normalize(
  raw: Partial<SpellAchievementState> | null
): SpellAchievementState {
  const next = {
    ...defaultAchievementState(),
    ...raw,
    unlockedSpellIds: Array.isArray(raw?.unlockedSpellIds)
      ? raw!.unlockedSpellIds!
      : [DEFAULT_SPELL_ID],
  };
  // These were previously starter spells. Remove only the legacy grants so a
  // spell earned in a completed run remains permanent after counters reset.
  if (
    Number(raw?.unlockRequirementsVersion ?? 1) <
    ELEMENTAL_CORE_UNLOCK_VERSION
  ) {
    next.unlockedSpellIds = next.unlockedSpellIds.filter(
      spellId =>
        !ELEMENTAL_CORE_SPELL_IDS.includes(
          spellId as (typeof ELEMENTAL_CORE_SPELL_IDS)[number]
        )
    );
  }
  next.unlockRequirementsVersion = ELEMENTAL_CORE_UNLOCK_VERSION;
  // Preserve current-run elemental progress when upgrading older saves, then
  // keep the new totals across future run resets.
  if (!Number.isFinite(Number(raw?.fireDamageDealtTotal)))
    next.fireDamageDealtTotal = Math.max(0, Number(next.fireDamageDealtThisRun) || 0);
  if (!Number.isFinite(Number(raw?.coldDamageDealtTotal)))
    next.coldDamageDealtTotal = Math.max(0, Number(next.coldDamageDealtThisRun) || 0);
  if (!Number.isFinite(Number(raw?.lightDamageDealtTotal)))
    next.lightDamageDealtTotal = Math.max(0, Number(next.lightDamageDealtThisRun) || 0);
  for (const [id, req] of Object.entries(SPELL_UNLOCK_REQUIREMENTS))
    if (
      Number(next[req.counter]) >= req.target &&
      !next.unlockedSpellIds.includes(id)
    )
      next.unlockedSpellIds.push(id);
  for (const [id, req] of Object.entries(SPELL_COMPLEX_UNLOCK_REQUIREMENTS))
    if (
      req.checks.every(check => Number(next[check.counter]) >= check.target) &&
      !next.unlockedSpellIds.includes(id)
    )
      next.unlockedSpellIds.push(id);
  for (const { spellId } of getMonsterSpellEntries())
    if (
      hasMonsterSpellUnlock(next, spellId) &&
      !next.unlockedSpellIds.includes(spellId)
    )
      next.unlockedSpellIds.push(spellId);
  for (const id of STARTER_SPELL_IDS)
    if (!next.unlockedSpellIds.includes(id)) next.unlockedSpellIds.push(id);
  if (!next.unlockedSpellIds.includes(DEFAULT_SPELL_ID))
    next.unlockedSpellIds.unshift(DEFAULT_SPELL_ID);
  return next;
}
type AchievementBatch = {
  depth: number;
  characterId: string;
  state?: SpellAchievementState;
  dirty: boolean;
};
let achievementBatch: AchievementBatch | undefined;
function readAchievements(): SpellAchievementState {
  if (typeof window === "undefined") return defaultAchievementState();
  try {
    const characterId = activeCharacterKey();
    const key = achievementsKey(characterId);
    let serialized = localStorage.getItem(key);
    // Earlier saves shared one achievement record between every character.
    // Preserve it for the oldest established character once, but never grant
    // that progress to a newly created character.
    if (!serialized && !localStorage.getItem(ACHIEVEMENTS_MIGRATION_KEY)) {
      const oldestCharacterId = [...getCharacters()]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]?.id;
      const legacy = localStorage.getItem(ACHIEVEMENTS_KEY);
      if (legacy && oldestCharacterId === characterId) {
        serialized = legacy;
        localStorage.setItem(key, legacy);
        localStorage.setItem(ACHIEVEMENTS_MIGRATION_KEY, "1");
      }
      if (!legacy) localStorage.setItem(ACHIEVEMENTS_MIGRATION_KEY, "1");
    }
    return normalize(
      JSON.parse(serialized || "null")
    );
  } catch {
    return defaultAchievementState();
  }
}
let pendingAchievements:
  | { characterId: string; state: SpellAchievementState }
  | undefined;
function writeAchievements(state: SpellAchievementState, characterId: string) {
  if (typeof window !== "undefined")
    localStorage.setItem(achievementsKey(characterId), JSON.stringify(state));
}
function stageAchievements(state: SpellAchievementState, characterId = activeCharacterKey()) {
  if (typeof window === "undefined") return;
  // Isolated snapshot, serialized outside the collision callback. Last state wins,
  // not additive replay: retries never award counters a second time.
  pendingAchievements = {
    characterId,
    state: {
      ...state,
      unlockedSpellIds: [...state.unlockedSpellIds],
      creatureKillsAllRuns: { ...state.creatureKillsAllRuns },
    },
  };
  const snapshot = pendingAchievements;
  queueDeferredPersistence(achievementsKey(characterId), () => {
    writeAchievements(snapshot.state, characterId);
    if (pendingAchievements === snapshot) pendingAchievements = undefined;
  });
}
registerDeferredPersistenceProducer(() => {
  if (achievementBatch?.dirty && achievementBatch.state) {
    stageAchievements(achievementBatch.state, achievementBatch.characterId);
    achievementBatch.dirty = false;
  }
});
export function flushSpellAchievements() {
  flushDeferredPersistence();
}
/** Synchronous read-your-writes transaction; disk serialization is coalesced to a microtask. */
export function beginSpellAchievementBatch() {
  const batch =
    achievementBatch ??
    (achievementBatch = {
      depth: 0,
      dirty: false,
      characterId: activeCharacterKey(),
    });
  batch.depth++;
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    if (--batch.depth > 0) return;
    achievementBatch = undefined;
    if (batch.dirty && batch.state) stageAchievements(batch.state);
  };
}
export function getSpellAchievements(): SpellAchievementState {
  const characterId = activeCharacterKey();
  if (achievementBatch?.characterId === characterId)
    return (
      achievementBatch.state ??
      (achievementBatch.state =
        pendingAchievements?.characterId === characterId
          ? pendingAchievements.state
          : readAchievements())
    );
  return pendingAchievements?.characterId === characterId
    ? pendingAchievements.state
    : readAchievements();
}
export function saveSpellAchievements(state: SpellAchievementState) {
  const next = normalize(state);
  if (achievementBatch?.characterId === activeCharacterKey()) {
    achievementBatch.state = next;
    achievementBatch.dirty = true;
  } else stageAchievements(next);
}
export function recordSpellAchievement(
  counter: SpellAchievementCounter,
  amount = 1
) {
  const state = getSpellAchievements();
  saveSpellAchievements({
    ...state,
    [counter]: Number(state[counter]) + amount,
  });
  return getSpellAchievements();
}
export function resetRoomSpellCounters() {
  const state = getSpellAchievements();
  saveSpellAchievements({
    ...state,
    physicalDamageDealtThisRoom: 0,
    healingGainedThisRoom: 0,
    shieldDamageTakenThisRoom: 0,
    fireDamageDealtThisRoom: 0,
    coldDamageDealtThisRoom: 0,
    lightDamageDealtThisRoom: 0,
  });
}
export function resetRunSpellCounters() {
  const s = getSpellAchievements();
  saveSpellAchievements({
    ...s,
    healingRegeneratedThisRun: 0,
    damageTakenThisRun: 0,
    lowHealthKillsThisRun: 0,
    fireDamageDealtThisRun: 0,
    coldDamageDealtThisRun: 0,
    physicalDamageDealtThisRoom: 0,
    lightDamageDealtThisRun: 0,
    manaSpentThisRun: 0,
    healthLostThisRun: 0,
    healingGainedThisRoom: 0,
    shieldDamageTakenThisRoom: 0,
    fireDamageDealtThisRoom: 0,
    coldDamageDealtThisRoom: 0,
    lightDamageDealtThisRoom: 0,
  });
}
export function recordCreatureKillAllRuns(creatureId: string, amount = 1) {
  const state = getSpellAchievements(),
    before = Number(state.creatureKillsAllRuns?.[creatureId] ?? 0);
  const kills = { ...(state.creatureKillsAllRuns ?? {}) };
  kills[creatureId] = before + amount;
  saveSpellAchievements({ ...state, creatureKillsAllRuns: kills });
  const next = getSpellAchievements(),
    after = kills[creatureId];
  if (before === 0 && after > 0) flagArchiveAlert("monsters");
  for (const milestone of [10, 100, 500, 1000])
    if (before < milestone && after >= milestone)
      enqueueProgressionNotice({
        id: `bestiary:${creatureId}:${milestone}`,
        kind: "bestiary",
        title: `${creatureId.replaceAll("-", " ")} · ${milestone.toLocaleString()} kills`,
        detail:
          milestone === 10
            ? "Lore and weaknesses recorded."
            : milestone === 100
              ? "Combat skills discovered."
              : milestone === 500
                ? "Relic affinities revealed."
                : "Bestiary mastery achieved.",
        image: `/creatures/${creatureId}.svg`,
      });
  for (const spellId of next.unlockedSpellIds)
    if (!state.unlockedSpellIds.includes(spellId))
      enqueueProgressionNotice({
        id: `spell:${spellId}`,
        kind: "spell-unlocked",
        title:
          (spellDefinitions as Record<string, any>)[spellId]?.name ?? spellId,
        detail: "A monster skill is now available in your spell archive.",
        image: `/spells/${spellId}.svg`,
      });
  return next;
}
export function getUnlockedSpellIds() {
  return getSpellAchievements().unlockedSpellIds;
}
/** Current permission, not a permanent achievement unlock. */
export function canPlayerEquipSpell(spellId: string) {
  if (!Object.prototype.hasOwnProperty.call(spellDefinitions, spellId))
    return false;
  if (spellId === "dash-step") return false; // Dash is always available through its dedicated core-mechanic control.
  // Developer mode is an explicit sandbox permission: every catalogued skill
  // is equipable, including ordinary, monster, boss, and future summon skills.
  if (getDeveloperMode()) return true;
  if (
    (spellDefinitions as Record<string, any>)[spellId]?.access === "developer"
  )
    return false;
  if (isMonsterSpell(spellId))
    return isStandardPlayerSpell(spellId)
      ? getUnlockedSpellIds().includes(spellId)
      : isUniqueMonsterSpell(spellId) &&
          getUnlockedSpellIds().includes(spellId);
  return (
    !isBossExclusiveSpell(spellId) && getUnlockedSpellIds().includes(spellId)
  );
}
export function getAvailablePlayerSpellIds() {
  return [
    ...new Set([
      ...getUnlockedSpellIds(),
      ...(getDeveloperMode() ? Object.keys(spellDefinitions) : []),
    ]),
  ].filter(canPlayerEquipSpell);
}
export function getSpellLoadout(
  characterId = activeCharacterKey()
): Array<string | null> {
  if (typeof window === "undefined")
    return [DEFAULT_SPELL_ID, null, null, null, null];
  try {
    const saved = JSON.parse(
      localStorage.getItem(loadoutKey(characterId)) ?? "null"
    );
    if (!Array.isArray(saved))
      return [DEFAULT_SPELL_ID, null, null, null, null];
    // Disallowed developer slots are hidden, not erased by merely switching modes.
    return Array.from({ length: SPELL_SLOT_COUNT }, (_, i) =>
      i < getUnlockedSpellSlotCount(characterId) &&
      typeof saved[i] === "string" &&
      canPlayerEquipSpell(saved[i])
        ? saved[i]
        : null
    );
  } catch {
    return [DEFAULT_SPELL_ID, null, null, null, null];
  }
}
export function saveSpellLoadout(
  slots: Array<string | null>,
  characterId = activeCharacterKey()
) {
  if (typeof window === "undefined") return;
  const normalized = Array.from({ length: SPELL_SLOT_COUNT }, (_, i) =>
    i < getUnlockedSpellSlotCount(characterId) &&
    typeof slots[i] === "string" &&
    canPlayerEquipSpell(slots[i]!)
      ? slots[i]
      : null
  );
  localStorage.setItem(loadoutKey(characterId), JSON.stringify(normalized));
}
export function isSpellUnlocked(spellId: string) {
  return getUnlockedSpellIds().includes(spellId);
}
