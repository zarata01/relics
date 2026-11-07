import { snapshotStacking, stripStackingGrants } from "@/lib/relicStacking";
import { Creature } from "@/lib/creature";
import { BODY_ASCENSION_RELICS, getBodyAscensionLevelsForCharacter } from "@/lib/bodyAscension";
import { SOUL_RELICS, getSoulTreeLevelsForCharacter } from "@/lib/progressionTree";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { equipRelic } from "@/lib/relicEffects/runtime";

/** One-time initialization, called only when creating a new run. */
export function createStartingPlayerSnapshot(characterId: string) {
  const player = new Creature("player", {}, undefined, "allies");
  const ownedLevels = { ...getBodyAscensionLevelsForCharacter(characterId), ...getSoulTreeLevelsForCharacter(characterId) };
  const relicLevels: Record<string, number> = {};
  for (const relic of [...BODY_ASCENSION_RELICS, ...SOUL_RELICS]) {
    const level = Math.min(getRelicMaxLevel(relic), Math.max(0, Math.floor(Number(ownedLevels[relic.id]) || 0)));
    if (level === 0) continue;
    equipRelic(player, relic, level);
    relicLevels[relic.id] = level;
  }
  // Fill resources AFTER all flat and percentage body/soul bonuses have resolved.
  // Later rooms restore this snapshot without applying these bonuses again.
  player.stats.currentHp = player.stats.maxHp;
  player.stats.currentMana = player.stats.maxMana;
  const copy=new Creature("player",{},undefined,"allies");copy.restoreSerializedState({stats:player.stats,baseStats:player.baseStats,statBonuses:player.statBonuses});stripStackingGrants(player,copy);
  return {
    stats: structuredClone(copy.stats),
    baseStats: structuredClone(copy.baseStats),
    statBonuses: structuredClone(copy.statBonuses),
    relicLevels,
    stackingState: snapshotStacking(player),
  };
}
