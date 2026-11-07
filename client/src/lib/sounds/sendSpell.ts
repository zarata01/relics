import { tone } from "./audioContext";

export function playSendSpellSound() {
  tone({ frequency: 260, endFrequency: 520, duration: 0.16, type: "triangle", volume: 0.025 });
  tone({ frequency: 520, endFrequency: 980, duration: 0.22, type: "sine", volume: 0.02, delay: 0.06 });
}
