import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
/** Transient source-owned protection. No native timers, save fields or UI damage. */
const protections = new WeakMap<Creature, Map<object, number>>();
export function grantInvulnerability(creature: Creature, source: object, seconds: number, now = gameClock.wallNow()) {
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  let entries = protections.get(creature);
  if (!entries) { entries = new Map(); protections.set(creature, entries); }
  entries.set(source, Math.max(entries.get(source) ?? 0, now + seconds * 1000));
  return true;
}
export function isInvulnerable(creature: Creature, now = gameClock.wallNow()) {
  const entries = protections.get(creature);
  if (!entries) return false;
  for (const [source, until] of entries) if (until <= now) entries.delete(source);
  if (!entries.size) { protections.delete(creature); return false; }
  return true;
}
export function removeInvulnerabilitySource(creature: Creature, source: object) { protections.get(creature)?.delete(source); }
export function clearInvulnerability(creature: Creature) { protections.delete(creature); }
