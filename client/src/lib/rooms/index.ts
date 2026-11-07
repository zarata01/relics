export * from "./types";
export * from "./shrineSystem";
export * from "./altarSystem";

export type RoomReward = { type: "stat" | "relic"; stat?: string; amount?: number; relicId?: string };
export type ShrineRuntime = { definitionId: string; level: number; claimed: boolean; escaped: boolean };
export type AltarRuntime = { definitionId: string; level: number; acceptedChoiceId: string | null; countdownEndsAt: number | null; currentWave: number; active: boolean; completed: boolean };

export function resolveShrineReward(level: number, reward: any): RoomReward {
  const values = Array.isArray(reward.amountByLevel) ? reward.amountByLevel : [reward.amount ?? 0];
  const amount = values[Math.min(Math.max(level - 1, 0), values.length - 1)] ?? values[values.length - 1] ?? 0;
  return { type: reward.type, stat: reward.stat, relicId: reward.relicId, amount };
}

export function startAltarTrial(altar: AltarRuntime, choiceId: string, now = Date.now()): AltarRuntime {
  return { ...altar, acceptedChoiceId: choiceId, countdownEndsAt: now + 20_000, active: true, currentWave: 0, completed: false };
}
export function beginAltarWaves(altar: AltarRuntime, now = Date.now()): AltarRuntime {
  return altar.countdownEndsAt && now >= altar.countdownEndsAt ? { ...altar, countdownEndsAt: null, currentWave: 1 } : altar;
}
export function advanceAltarWave(altar: AltarRuntime, waveCount: number): AltarRuntime {
  if (!altar.active) return altar;
  if (altar.currentWave >= waveCount) return { ...altar, completed: true, active: false };
  return { ...altar, currentWave: altar.currentWave + 1 };
}
