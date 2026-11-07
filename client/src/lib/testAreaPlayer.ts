import { bindCreatureSpellProgression } from "@/lib/spellRanks";
import { Creature } from "@/lib/creature";
import { getActiveCharacterId, getDeveloperMode } from "@/lib/gameStorage";
import { SOUL_RELICS, getSoulTreeLevelsForCharacter } from "@/lib/progressionTree";
import { equipRelic, type ActiveRelicState } from "@/lib/relicEffects/runtime";

/** Fresh sandbox only: copy owned soul ranks, never a campaign snapshot or all
 * catalog ranks. Test equipment/removal/stack changes never write the character. */
export function createTestAreaPlayer() {
  const player = new Creature("player", {}, undefined, "allies");
  const relics: Record<string, ActiveRelicState> = {};
  const characterId = getActiveCharacterId();
  bindCreatureSpellProgression(player, characterId);
  if (getDeveloperMode() && characterId) {
    const levels = getSoulTreeLevelsForCharacter(characterId);
    for (const relic of SOUL_RELICS) {
      const level = levels[relic.id] ?? 0; // shared reader clamps saved ranks
      if (level > 0) relics[relic.id] = equipRelic(player, relic, level);
    }
    // Match fresh-entry resource policy after all equip bonuses have resolved.
    player.stats.currentHp = player.stats.maxHp;
    player.stats.currentMana = player.stats.maxMana;
  }
  return { player, relics };
}
