import { noise, tone } from "./audioContext";

export function playShieldHitSound() {
  tone({ frequency: 720, endFrequency: 330, duration: 0.16, type: "triangle", volume: 0.032 });
  noise({ duration: 0.08, volume: 0.018, filter: 1800 });
}
