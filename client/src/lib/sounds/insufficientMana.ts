import { tone } from "./audioContext";

/** Brief, low feedback for a deliberate cast that could not pay its mana cost. */
export function playInsufficientManaSound() {
  tone({ frequency: 150, endFrequency: 105, duration: 0.13, type: "square", volume: 0.022 });
}
