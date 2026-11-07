import { tone } from "./audioContext";

export function playGainHealthSound(amount: number) {
  if (amount < 10) return;
  const intensity = Math.min(1, amount / 100);
  tone({ frequency: 420, endFrequency: 610, duration: 0.13 + intensity * 0.08, volume: 0.025 + intensity * 0.025 });
  tone({ frequency: 620, endFrequency: 820, duration: 0.16, volume: 0.018 + intensity * 0.018, delay: 0.055 });
}
