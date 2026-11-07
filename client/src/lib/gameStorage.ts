// Ashen Reliquary style note: keep game state local-first, legible, and shaped like a persistent character ledger.

import type { CharacterRunTotals } from "@/lib/runOutcome";
export type Character = {
  runTotals?: CharacterRunTotals;
  roomRewardReceipts?: Record<
    string,
    {
      bodyExp: number;
      soulExp: number;
      bloodShards: number;
      soulShards: number;
    }
  >;
  id: string;
  name: string;
  portrait: string;
  createdAt: string;
  lastPlayedAt: string;
  ability_to_see_souls_and_collect_it: boolean;
  learned_how_to_destroy_relics: boolean;
  soulLevel: number;
  soulExp: number;
  soulExpToNext: number;
  bodyLevel: number;
  bodyExp: number;
  bodyExpToNext: number;
  soulShards: number;
  bloodShards: number;
  relicInventory: Record<string, number>;
  /** Relics whose pickup dialog the character has already encountered. */
  seenRelicIds?: string[];
  claimedRoomRewardIds?: string[]; // idempotent room claims, saved with character rewards
  bodyAscensionLevels: Record<string, number>;
  soulTreeLevels: Record<string, number>;
  runs: number;
};

export type ExperienceTrack = "soul" | "body";

const STORAGE_KEY = "relics.characters.v1";
const ACTIVE_KEY = "relics.active-character.v1";
const DEVELOPER_MODE_KEY = "relics.developer-mode.v1";
const DEFAULT_PORTRAIT = "/images/backgrounds/relic_symbole.png";

export function expNeededForNextLevel(currentLevel: number) {
  return (Math.max(0, currentLevel) + 1) * 100;
}

function normalizeCharacter(raw: Partial<Character>): Character {
  const soulLevel = Math.max(1, Number(raw.soulLevel) || 1);
  const bodyLevel = Math.max(1, Number(raw.bodyLevel) || 1);
  return {
    id: raw.id || `character-${Date.now()}`,
    name: (raw.name || "Unnamed record").trim(),
    portrait: DEFAULT_PORTRAIT,
    createdAt: raw.createdAt || new Date().toISOString(),
    lastPlayedAt: raw.lastPlayedAt || raw.createdAt || new Date().toISOString(),
    ability_to_see_souls_and_collect_it:
      raw.ability_to_see_souls_and_collect_it === true,
    learned_how_to_destroy_relics: raw.learned_how_to_destroy_relics === true,
    soulLevel,
    soulExp: Math.max(0, Number(raw.soulExp) || 0),
    soulExpToNext: expNeededForNextLevel(soulLevel),
    bodyLevel,
    bodyExp: Math.max(0, Number(raw.bodyExp) || 0),
    bodyExpToNext: expNeededForNextLevel(bodyLevel),
    soulShards: Math.max(0, Number(raw.soulShards) || 0),
    bloodShards: Math.max(0, Number(raw.bloodShards) || 0),
    relicInventory:
      typeof (raw as any).relicInventory === "object" &&
      (raw as any).relicInventory
        ? (raw as any).relicInventory
        : {},
    seenRelicIds: Array.isArray(raw.seenRelicIds)
      ? [...new Set(raw.seenRelicIds.filter(id => typeof id === "string"))]
      : [],
    bodyAscensionLevels:
      typeof (raw as any).bodyAscensionLevels === "object" &&
      (raw as any).bodyAscensionLevels
        ? (raw as any).bodyAscensionLevels
        : {},
    soulTreeLevels:
      raw.soulTreeLevels &&
      typeof raw.soulTreeLevels === "object" &&
      !Array.isArray(raw.soulTreeLevels)
        ? raw.soulTreeLevels
        : {},
    roomRewardReceipts:
      raw.roomRewardReceipts && typeof raw.roomRewardReceipts === "object"
        ? raw.roomRewardReceipts
        : undefined,
    runTotals: raw.runTotals?.version === 1 ? raw.runTotals : undefined,
    claimedRoomRewardIds: Array.isArray(raw.claimedRoomRewardIds)
      ? raw.claimedRoomRewardIds.filter(id => typeof id === "string")
      : [],
    runs: Math.max(0, Number(raw.runs) || 0),
  };
}

export function getCharacters(): Character[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const characters = parsed.map(item =>
      normalizeCharacter(item as Partial<Character>)
    );
    const serialized = JSON.stringify(characters);
    if (serialized !== raw) {
      try {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      } catch {
        console.warn(
          "Character migration could not be persisted; keeping readable character data in memory"
        );
      }
    }
    return characters;
  } catch {
    return [];
  }
}

export function saveCharacters(characters: Character[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(characters));
}

export function getActiveCharacterId() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_KEY);
}

export function setActiveCharacterId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(ACTIVE_KEY, id);
  else window.localStorage.removeItem(ACTIVE_KEY);
}

export function getDeveloperMode() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(DEVELOPER_MODE_KEY) === "true";
}

export function setDeveloperMode(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DEVELOPER_MODE_KEY, String(enabled));
  window.dispatchEvent(new Event("relics:developer-mode-changed"));
}

export function makeCharacter(name: string): Character {
  const now = new Date().toISOString();
  const soulLevel = 1;
  const bodyLevel = 1;
  return {
    id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "character"}-${Date.now()}`,
    name: name.trim(),
    portrait: DEFAULT_PORTRAIT,
    createdAt: now,
    lastPlayedAt: now,
    ability_to_see_souls_and_collect_it: false,
    learned_how_to_destroy_relics: false,
    soulLevel,
    soulExp: 0,
    soulExpToNext: expNeededForNextLevel(soulLevel),
    bodyLevel,
    bodyExp: 0,
    bodyExpToNext: expNeededForNextLevel(bodyLevel),
    soulShards: 0,
    bloodShards: 0,
    relicInventory: {},
    bodyAscensionLevels: {},
    soulTreeLevels: {},
    runs: 0,
  };
}

export function updateCharacter(character: Character) {
  const characters = getCharacters().map(item =>
    item.id === character.id ? character : item
  );
  saveCharacters(characters);
}

export function canCollectSouls(
  character:
    | Pick<Character, "ability_to_see_souls_and_collect_it">
    | null
    | undefined
) {
  return character?.ability_to_see_souls_and_collect_it === true;
}

export function addExperience(
  character: Character,
  track: ExperienceTrack,
  amount: number
) {
  if (track === "soul" && !canCollectSouls(character))
    return { character, levelUps: 0 };
  const safeAmount = Number.isFinite(amount)
    ? Math.max(0, Math.floor(amount))
    : 0;
  let levelUps = 0;
  let level = track === "soul" ? character.soulLevel : character.bodyLevel;
  let exp =
    (track === "soul" ? character.soulExp : character.bodyExp) + safeAmount;
  let expToNext = expNeededForNextLevel(level);

  while (exp >= expToNext) {
    exp -= expToNext;
    level += 1;
    levelUps += 1;
    expToNext = expNeededForNextLevel(level);
  }

  if (track === "soul") {
    return {
      character: {
        ...character,
        soulLevel: level,
        soulExp: exp,
        soulExpToNext: expToNext,
      },
      levelUps,
    };
  }

  return {
    character: {
      ...character,
      bodyLevel: level,
      bodyExp: exp,
      bodyExpToNext: expToNext,
    },
    levelUps,
  };
}

export function addCurrency(
  character: Character,
  currency: "soulShards" | "bloodShards",
  amount: number
) {
  if (currency === "soulShards" && !canCollectSouls(character))
    return character;
  // Blood damage/sacrifice earnings retain fractional progress; Soul policy is unchanged.
  const safeAmount = Number.isFinite(amount)
    ? Math.max(0, currency === "bloodShards" ? amount : Math.floor(amount))
    : 0;
  return { ...character, [currency]: character[currency] + safeAmount };
}

export function addRelicToCharacter(character: Character, relicId: string) {
  const currentLevel = Math.max(
    0,
    Number(character.relicInventory?.[relicId]) || 0
  );
  return {
    ...character,
    relicInventory: {
      ...(character.relicInventory ?? {}),
      [relicId]: Math.min(5, currentLevel + 1),
    },
  };
}

export function hasSeenRelic(characterId: string, relicId: string) {
  return getCharacters()
    .find(character => character.id === characterId)
    ?.seenRelicIds?.includes(relicId) ?? false;
}

export function markRelicSeen(characterId: string, relicId: string) {
  const characters = getCharacters();
  const current = characters.find(character => character.id === characterId);
  if (!current || current.seenRelicIds?.includes(relicId)) return;
  saveCharacters(characters.map(character => character.id === characterId
    ? { ...character, seenRelicIds: [...(character.seenRelicIds ?? []), relicId] }
    : character));
}

export function updateActiveCharacter(
  updater: (character: Character) => Character
) {
  const activeId = getActiveCharacterId();
  if (!activeId) return null;
  const characters = getCharacters();
  const current = characters.find(item => item.id === activeId);
  if (!current) return null;
  const updated = normalizeCharacter(updater(current));
  saveCharacters(
    characters.map(item => (item.id === activeId ? updated : item))
  );
  return updated;
}

/** Explicit character ownership for run rewards; never grant to a switched active character. */
export function updateCharacterById(
  id: string,
  updater: (character: Character) => Character
) {
  const characters = getCharacters(),
    current = characters.find(item => item.id === id);
  if (!current) return null;
  const updated = normalizeCharacter(updater(current));
  saveCharacters(characters.map(item => (item.id === id ? updated : item)));
  return updated;
}
