import { getRoom, getRuns, saveRun, completeCurrentRoom, type Run } from "@/lib/runStorage";
import { applyRoomRewards } from "@/lib/roomRewards";
import { normalizeRunStatistics, recordRunRewards } from "@/lib/runStatistics";

/** A staged departure is a transaction retry, never an abandoned room replay. */
export function settleRoomDeparture(run: Run): Run {
  const latest = getRuns().find(item => item.id === run.id) ?? run;
  if (!latest.departure || latest.status !== "active") return latest;
  const {roomId,rewards} = latest.departure;
  if (latest.currentRoomId !== roomId || !getRoom(latest,roomId)) throw new Error("Departure room is unavailable.");
  const receipt = `${latest.id}:${roomId}`;
  const character = applyRoomRewards(rewards,receipt,latest.characterId);
  if (!character) throw new Error("The original run character is unavailable. Retry departure after restoring it.");
  const statistics = normalizeRunStatistics(latest.statistics);
  recordRunRewards(statistics,roomId,rewards,character.roomRewardReceipts?.[receipt]);
  const paid = {...latest,statistics};
  // Leave the durable departure marker intact until the room completion write.
  // A failed final write retries payment through the same character receipt.
  saveRun(paid);
  const completed = completeCurrentRoom(paid);
  if (!completed) throw new Error("Could not complete the departure. Retry saving.");
  return completed;
}
