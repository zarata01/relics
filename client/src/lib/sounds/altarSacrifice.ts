import { tone } from "./audioContext";

/** A restrained, low ritual pulse for each accepted altar HP payment. */
export function playAltarSacrificeSound() {
  tone({ frequency: 96, endFrequency: 54, duration: 0.24, type: "sine", volume: 0.035 });
  tone({ frequency: 242, endFrequency: 128, duration: 0.18, type: "triangle", volume: 0.018, delay: 0.04 });
}
