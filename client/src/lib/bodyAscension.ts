import { normalizeRelicDefinition } from "@shared/readableRelic.mjs";
import bodyDefinitions from "@/config/bodyAscensionRelics/index";
import type { Character } from "@/lib/gameStorage";
import { getActiveCharacterId, getCharacters, saveCharacters } from "@/lib/gameStorage";
import type { Relic } from "@/lib/relicTypes";

export const BODY_ASCENSION_COSTS = [25, 50, 100, 175, 300];
export const BODY_ASCENSION_MAX_LEVEL = 5;

export type BodyAscensionDefinition = Relic & {
  statLabel: string;
  upgradeName: string;
  bodyLevelRequired: number;
  levelValues: number[];
};

/** JSON-backed so the developer editor uses the same definitions as gameplay. */
export const BODY_ASCENSION_RELICS = bodyDefinitions.map(definition => normalizeRelicDefinition(definition)) as BodyAscensionDefinition[];

export const BODY_ASCENSION_BY_ID = new Map(BODY_ASCENSION_RELICS.map((relic) => [relic.id, relic]));

export function getBodyAscensionLevels(character?: Character | null) {
  return { ...(character?.bodyAscensionLevels ?? {}) };
}

export function getBodyAscensionLevelsForCharacter(characterId: string) {
  const character = getCharacters().find((item) => item.id === characterId);
  return getBodyAscensionLevels(character);
}

export function isBodyAscensionUnlocked(character: Character, relic: BodyAscensionDefinition) {
  return character.bodyLevel >= relic.bodyLevelRequired;
}

export function upgradeBodyAscension(characterId: string, relicId: string) {
  const characters = getCharacters();
  const character = characters.find((item) => item.id === characterId);
  const relic = BODY_ASCENSION_BY_ID.get(relicId);
  if (!character || !relic) return { ok: false as const, reason: "missing" as const };
  if (!isBodyAscensionUnlocked(character, relic)) return { ok: false as const, reason: "locked" as const };
  const currentLevel = Math.max(0, Number(character.bodyAscensionLevels?.[relicId]) || 0);
  if (currentLevel >= BODY_ASCENSION_MAX_LEVEL) return { ok: false as const, reason: "maxed" as const };
  const cost = BODY_ASCENSION_COSTS[currentLevel];
  if (character.bloodShards < cost) return { ok: false as const, reason: "insufficient-blood" as const, cost };
  const nextCharacter: Character = {
    ...character,
    bloodShards: character.bloodShards - cost,
    bodyAscensionLevels: { ...(character.bodyAscensionLevels ?? {}), [relicId]: currentLevel + 1 },
    lastPlayedAt: new Date().toISOString(),
  };
  saveCharacters(characters.map((item) => item.id === characterId ? nextCharacter : item));
  return { ok: true as const, character: nextCharacter, level: currentLevel + 1, cost };
}

export function upgradeActiveBodyAscension(relicId: string) {
  const characterId = getActiveCharacterId();
  return characterId ? upgradeBodyAscension(characterId, relicId) : { ok: false as const, reason: "missing" as const };
}
