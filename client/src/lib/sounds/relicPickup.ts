import { tone } from "./audioContext";

export function playRelicPickupSound() {
  tone({ frequency: 420, endFrequency: 760, duration: 0.12, type: "triangle", volume: 0.035 });
  tone({ frequency: 760, endFrequency: 1280, duration: 0.18, type: "sine", volume: 0.028, delay: 0.08 });
}
