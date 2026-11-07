import { tone } from "./audioContext";

export function playHurtSound() {
  tone({ frequency: 180, endFrequency: 70, duration: 0.35, type: "sawtooth", volume: 0.04 });
  tone({ frequency: 105, endFrequency: 55, duration: 0.25, type: "triangle", volume: 0.025, delay: 0.08 });
}
