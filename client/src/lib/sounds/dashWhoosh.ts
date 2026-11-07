import { gameClock } from "@/lib/gameClock";
import { noise, tone } from "./audioContext";

let lastPlayedAt = -Infinity;

/** A short airy movement cue. The dash system calls this only after a dash
 * commits, so failed inputs and cooldown attempts never make sound. */
export function playDashWhooshSound() {
  const now = gameClock.now();
  if (gameClock.isPaused() || now - lastPlayedAt < 80) return;
  lastPlayedAt = now;
  noise({ duration: 0.18, volume: 0.018, filter: 880 });
  tone({ frequency: 125, endFrequency: 310, duration: 0.13, type: "triangle", volume: 0.013 });
  tone({ frequency: 520, endFrequency: 980, duration: 0.09, type: "sine", volume: 0.006, delay: 0.035 });
}
