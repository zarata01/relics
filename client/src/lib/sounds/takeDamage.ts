import { noise, tone } from "./audioContext";

export function playTakeDamageSound(amount: number) {
  const intensity = Math.min(1, amount / 40);
  noise({ duration: 0.06 + intensity * 0.04, volume: 0.02 + intensity * 0.03, filter: 420 });
  tone({ frequency: 150 - intensity * 35, endFrequency: 90, duration: 0.11 + intensity * 0.08, type: "sawtooth", volume: 0.018 + intensity * 0.02 });
}
