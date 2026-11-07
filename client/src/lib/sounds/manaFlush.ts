import { noise, tone } from "./audioContext";

export function playManaFlushSound() {
  tone({ frequency: 420, endFrequency: 95, duration: 0.42, type: "sawtooth", volume: 0.035 });
  noise({ duration: 0.28, volume: 0.025, filter: 650 });
}
