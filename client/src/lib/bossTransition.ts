import { ALL_RELICS } from "@/lib/relics";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { equipRelic, upgradeRelic } from "@/lib/relicEffects/runtime";
import { restoreRunPlayer, snapshotRunPlayer } from "@/lib/runPlayerSnapshot";
import { getRuns, saveRun, type Run } from "@/lib/runStorage";
import { addMetric, normalizeRunStatistics } from "@/lib/runStatistics";

/** Claim + resulting snapshot share the same durable write. Read latest before
 * each click/retry; do not pay permanent inventory or replay old equip rewards. */
export function takeBossLoot(run: Run, dropId: string): Run {
  const latest = getRuns().find(item => item.id === run.id) ?? run;
  if (latest.status !== "active") throw new Error("This run has ended.");
  const transition = latest.bossTransition;
  if (!transition || latest.departure) throw new Error("Boss loot is not ready. Finish departure first.");
  if (transition.roomId !== run.bossTransition?.roomId) throw new Error("The boss loot screen changed. Reload saved rewards.");
  const drop = transition.drops.find(item => item.id === dropId);
  if (!drop || drop.picked) return latest;
  const relic = ALL_RELICS.find(item => item.id === drop.relicId);
  if (!relic) throw new Error("This relic definition is unavailable. Leave it or restore its definition.");
  const { player, relics } = restoreRunPlayer(latest.playerSnapshot);
  const old = relics[relic.id];
  const level = Math.min(getRelicMaxLevel(relic), (old?.level ?? 0) + 1);
  relics[relic.id] = old ? upgradeRelic(player, old, level) : equipRelic(player, relic, level);
  const statistics = normalizeRunStatistics(latest.statistics);
  addMetric(statistics, transition.roomId, "relicsPicked");
  const next: Run = { ...latest, statistics, playerSnapshot: snapshotRunPlayer(player, relics),
    bossTransition: { ...transition, drops: transition.drops.map(item => item.id === drop.id ? { ...item, picked: true } : item) },
    lastSavedAt: new Date().toISOString() };
  saveRun(next);
  return next;
}
