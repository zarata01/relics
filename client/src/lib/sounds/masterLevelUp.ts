import { noise, tone } from "./audioContext";

/** One celebratory cue per earned Master level; it never affects the reward flow. */
export function playMasterLevelUpSound() {
  tone({ frequency: 523.25, endFrequency: 659.25, duration: 0.14, type: "triangle", volume: 0.032 });
  tone({ frequency: 659.25, endFrequency: 783.99, duration: 0.18, type: "sine", volume: 0.03, delay: 0.1 });
  tone({ frequency: 783.99, endFrequency: 1046.5, duration: 0.28, type: "sine", volume: 0.026, delay: 0.22 });
  noise({ duration: 0.09, volume: 0.012, filter: 4200 });
}
