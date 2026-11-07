/** Cosmetic snapshots only. No resource writes, damage classification or gameplay timers. */
export const RESOURCE_BAR_MOTION = { waitMs: 400, drainMs: 200, gainMs: 200, glowMs: 240, sampleMs: 25 } as const;
export type ResourceBarSample = { current: number; max: number; amountOnly?: boolean };
export type ResourceBarFrame = ResourceBarSample & { fill: number; trail: number; glow: number; visible: boolean };
export type ResourceBarMotion = ResourceBarFrame & {
  loss?: { holdUntil: number; finishAt: number; from: number; drainStart: number };
  gain?: { started: number; from: number }; brightUntil: number;
};
const finite = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const percent = (value: number, max: number) => Math.max(0, Math.min(100, value / Math.max(1, max) * 100));
const clamp = (value: number) => Math.max(0, Math.min(1, value));
export function initialResourceBar(sample: ResourceBarSample): ResourceBarMotion {
  const current = finite(sample.current);
  const max = sample.amountOnly ? Math.max(1, current, finite(sample.max)) : finite(sample.max);
  const fill = percent(current, max);
  return { ...sample, current, max, fill, trail: fill, glow: 0, visible: current > 0, brightUntil: 0 };
}
export function advanceResourceBar(previous: ResourceBarMotion, sample: ResourceBarSample, now: number, reducedMotion = false): ResourceBarMotion {
  const current = finite(sample.current);
  // A temporary amount has no real capacity. Its episode peak is only a visual ruler.
  const max = sample.amountOnly ? Math.max(previous.max, current, 1) : finite(sample.max);
  if (reducedMotion || (!sample.amountOnly && max !== previous.max)) return initialResourceBar({ ...sample, current, max });
  const next = { ...previous, loss: previous.loss && { ...previous.loss }, gain: previous.gain && { ...previous.gain } };
  if (max !== previous.max) {
    const ratio = previous.max / max;
    next.fill *= ratio; next.trail *= ratio;
    if (next.loss) next.loss.from *= ratio;
    if (next.gain) next.gain.from *= ratio;
  }
  next.max = max;
  const before = percent(previous.current, max), target = percent(current, max);
  if (next.gain) {
    const t = clamp((now - next.gain.started) / RESOURCE_BAR_MOTION.gainMs);
    next.fill = next.gain.from + (before - next.gain.from) * (1 - Math.pow(1 - t, 3));
    if (t === 1) next.gain = undefined;
  }
  if (next.loss) {
    const t = clamp((now - next.loss.drainStart) / Math.max(1, next.loss.finishAt - next.loss.drainStart));
    next.trail = next.loss.from + (before - next.loss.from) * t;
    if (now >= next.loss.finishAt) { next.trail = before; next.loss = undefined; }
  }
  if (current < previous.current) {
    const from = Math.max(next.trail, next.fill, before);
    // A burst is anchored to its FIRST observed loss. Further losses never extend it.
    const loss = next.loss ?? { holdUntil: now + RESOURCE_BAR_MOTION.waitMs, finishAt: now + RESOURCE_BAR_MOTION.waitMs + RESOURCE_BAR_MOTION.drainMs, from, drainStart: now + RESOURCE_BAR_MOTION.waitMs };
    loss.from = from;
    if (now > loss.holdUntil) loss.drainStart = now;
    next.loss = loss; next.trail = from; next.fill = target; next.gain = undefined;
    next.brightUntil = 0;
  } else if (current > previous.current) {
    next.gain = { started: now, from: next.fill };
    next.brightUntil = now + RESOURCE_BAR_MOTION.glowMs;
    // Existing white loss segment keeps its original deadline. Healing covers it.
    if (next.loss && now > next.loss.holdUntil) { next.loss.from = next.trail; next.loss.drainStart = now; }
  } else if (!next.gain) next.fill = target;
  next.current = current;
  next.trail = Math.max(next.fill, next.loss ? next.trail : next.fill);
  next.glow = clamp((next.brightUntil - now) / RESOURCE_BAR_MOTION.glowMs);
  next.visible = current > 0 || !!next.loss || !!next.gain;
  if (sample.amountOnly && !next.visible) return initialResourceBar({ ...sample, current: 0, max: 1 });
  return next;
}
