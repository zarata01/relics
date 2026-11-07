import { tone } from "./audioContext";

export function playGainManaSound(amount: number) {
  if (amount < 10) return;
  const intensity = Math.min(1, amount / 80);
  tone({ frequency: 330, endFrequency: 520, duration: 0.12 + intensity * 0.1, type: "triangle", volume: 0.025 + intensity * 0.02 });
  tone({ frequency: 520, endFrequency: 760, duration: 0.18, type: "sine", volume: 0.018 + intensity * 0.018, delay: 0.045 });
}
