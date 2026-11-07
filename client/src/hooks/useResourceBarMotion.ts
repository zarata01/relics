import { useEffect, useRef, useState } from "react";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { observeResourceBars } from "@/lib/resourceBarScheduler";
import { advanceResourceBar, initialResourceBar, RESOURCE_BAR_MOTION, type ResourceBarSample } from "@/lib/resourceBarMotion";

type Samples = Record<string, ResourceBarSample>;
/** Shared pause-aware sampler; targeted event hints anchor fast bursts.
 * Mutable creature state stays authoritative. Observation never invokes a resource helper. */
export function useResourceBarMotion(creature: Creature, read: () => Samples, intervalMs: number = RESOURCE_BAR_MOTION.sampleMs) {
  const reader = useRef(read); reader.current = read;
  const [frames, setFrames] = useState(() => Object.fromEntries(Object.entries(read()).map(([key, sample]) => [key, initialResourceBar(sample)])));
  useEffect(() => {
    let previous = Object.fromEntries(Object.entries(reader.current()).map(([key, sample]) => [key, initialResourceBar(sample)]));
    setFrames(previous);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sample = () => {
      if (gameClock.isPaused()) return;
      const now = gameClock.now();
      const next = Object.fromEntries(Object.entries(reader.current()).map(([key, value]) => [key, previous[key] ? advanceResourceBar(previous[key], value, now, media.matches) : initialResourceBar(value)]));
      const changed = Object.keys(next).length !== Object.keys(previous).length || Object.entries(next).some(([key, value]) => {
        const old = previous[key];
        return !old || value.current !== old.current || value.max !== old.max || value.fill !== old.fill || value.trail !== old.trail || value.glow !== old.glow || value.visible !== old.visible;
      });
      previous = next;
      if (changed) setFrames(next);
    };
    const observe = () => { try { sample(); } catch { /* Cosmetic observers must never interrupt healing/payment/combat. */ } };
    const stopObserving = observeResourceBars(creature, observe, intervalMs);
    media.addEventListener("change", observe);
    return () => { stopObserving(); media.removeEventListener("change", observe); };
  }, [creature, intervalMs]);
  return frames;
}
