import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { subscribeCombatTelemetry } from "@/lib/combatTelemetry";
import { subscribeHealing } from "@/lib/healingEvents";
import { subscribeManaSpent } from "@/lib/manaSpending";
import { RESOURCE_BAR_MOTION } from "@/lib/resourceBarMotion";

type Observer = { creature: Creature; sample: () => void; intervalMs: number; nextAt: number; lastHintAt: number };
const observers = new Set<Observer>();
const byCreature = new Map<Creature, Set<Observer>>();
let stopShared: (() => void) | undefined;
/** One presentation timer and one set of event subscriptions per mounted arena.
 * Hints target only the affected creature; this never writes resource values. */
export function observeResourceBars(creature: Creature, sample: () => void, intervalMs: number) {
  const entry: Observer = { creature, sample, intervalMs, nextAt: gameClock.now(), lastHintAt: -Infinity };
  observers.add(entry);
  let group = byCreature.get(creature);
  if (!group) { group = new Set(); byCreature.set(creature, group); }
  group.add(entry);
  const safelySample = (observer: Observer) => { try { observer.sample(); } catch { /* Cosmetic only. */ } };
  if (!stopShared) {
    const hint = (target: Creature) => {
      if (gameClock.isPaused()) return;
      const now = gameClock.now();
      for (const observer of byCreature.get(target) ?? []) {
        // Anchor first loss immediately; coalesce same-frame rapid resource events.
        if (now - observer.lastHintAt < RESOURCE_BAR_MOTION.sampleMs) continue;
        observer.lastHintAt = now; observer.nextAt = now + observer.intervalMs;
        safelySample(observer);
      }
    };
    const timer = gameClock.setInterval(() => {
      const now = gameClock.now();
      for (const observer of observers) {
        if (now < observer.nextAt) continue;
        observer.nextAt = now + observer.intervalMs;
        safelySample(observer);
      }
    }, RESOURCE_BAR_MOTION.sampleMs);
    const stopCombat = subscribeCombatTelemetry(event => {
      if (event.type === "hit") hint(event.result.context.target);
      else if (event.type === "resource") hint(event.creature);
    });
    const stopHealing = subscribeHealing(event => hint(event.creature));
    const stopMana = subscribeManaSpent(event => hint(event.creature));
    stopShared = () => { gameClock.clearInterval(timer); stopCombat(); stopHealing(); stopMana(); };
  }
  return () => {
    observers.delete(entry); group!.delete(entry);
    if (!group!.size) byCreature.delete(creature);
    if (!observers.size) { stopShared?.(); stopShared = undefined; }
  };
}
