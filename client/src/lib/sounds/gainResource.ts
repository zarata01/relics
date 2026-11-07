import { tone } from "./audioContext";

export function playGainResourceSound(amount: number, maxAmount = 100) {
  if (amount < Math.max(10, maxAmount * 0.12)) return;
  const intensity = Math.min(1, amount / Math.max(1, maxAmount));
  tone({ frequency: 250 + intensity * 120, endFrequency: 430 + intensity * 220, duration: 0.11 + intensity * 0.16, type: "sine", volume: 0.02 + intensity * 0.025 });
}
