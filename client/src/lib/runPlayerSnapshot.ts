import {stripSpellStatBuffs} from "@/lib/spellStatBuffs";
import { stripTransientRelicContributions } from "@/lib/relicTransientEffects";
import { Creature } from "@/lib/creature";
import { ALL_RELICS } from "@/lib/relics";
import { periodicModifierStat } from "@/lib/relicEffects/periodic";
import { restoreRelic, type ActiveRelicState } from "@/lib/relicEffects/runtime";
import { finalizeStackingRestore, snapshotStacking, stripStackingGrants } from "@/lib/relicStacking";
import { prepareEntrySnapshot } from "@/lib/roomCheckpoint";
import type { Run } from "@/lib/runStorage";

/** Save final stats minus live dynamic modifiers, never replay equips on restore. */
export function cleanCreatureSnapshot(creature:Creature, relics:Record<string,ActiveRelicState>) {
  const copy = new Creature(creature.kind,{},undefined,creature.team);
  copy.restoreSerializedState({ stats:creature.stats,baseStats:creature.baseStats,statBonuses:creature.statBonuses });
  copy.withResourceReconstruction(()=>copy.withDeferredAbsorptionRecalculation(()=>{for(const active of Object.values(relics)) for(const entry of active.effects){const amount=entry.periodicState?.lastApplied ?? 0,stat=periodicModifierStat(entry.effect);if(amount && stat)copy.changeStat(stat,-amount);}}));
  stripTransientRelicContributions(creature,copy);
  stripSpellStatBuffs(creature,copy);
  stripStackingGrants(creature,copy);
  const stackingState = snapshotStacking(creature);
  if (stackingState.resources) stackingState.resources.shield = creature.stats.currentShield;
  return {stats:structuredClone(copy.stats),baseStats:structuredClone(copy.baseStats),statBonuses:structuredClone(copy.statBonuses),stackingState};
}

/** Reconstruct source-owned stacks but never replay one-time equip rewards. */
export function restoreRunPlayer(snapshot: Run["playerSnapshot"]) {
  if (!snapshot?.stats) throw new Error("The saved run player is unavailable.");
  const player = new Creature("player", {}, undefined, "allies");
  player.restoreSerializedState(snapshot);
  const relics: Record<string, ActiveRelicState> = {};
  for (const [id, level] of Object.entries(snapshot.relicLevels ?? {})) {
    const relic = ALL_RELICS.find(item => item.id === id);
    if (relic && level > 0) relics[id] = restoreRelic(player, relic, level);
  }
  finalizeStackingRestore(player);
  return { player, relics };
}

export function snapshotRunPlayer(player: Creature, relics: Record<string, ActiveRelicState>) {
  return prepareEntrySnapshot({ ...cleanCreatureSnapshot(player, relics),
    relicLevels: Object.fromEntries(Object.entries(relics).map(([id, active]) => [id, active.level])) });
}

/** Only after durable boss departure. No healing event, shield refill, curse
 * removal or stack reset. Timed combat objects are absent from this serializer. */
export function prepareBossRestSnapshot(snapshot: Run["playerSnapshot"]) {
  const { player, relics } = restoreRunPlayer(prepareEntrySnapshot(snapshot));
  player.stats.currentHp = player.stats.maxHp;
  player.stats.currentMana = player.stats.maxMana;
  return snapshotRunPlayer(player, relics);
}
