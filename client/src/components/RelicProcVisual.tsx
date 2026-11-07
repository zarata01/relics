import { gameClock } from "@/lib/gameClock";
import { useEffect, useState, type CSSProperties } from "react";
import type { Creature } from "@/lib/creature";
import { subscribeRelicProcs, type RelicProcEvent } from "@/lib/relicProcEvents";
export function RelicProcVisual({ creature }: { creature: Creature }) {
  const [events, setEvents] = useState<(RelicProcEvent & { duration: number })[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof gameClock.setTimeout>>();
    const unsubscribe = subscribeRelicProcs(event => {
      if (event.creature !== creature || !creature.isAlive()) return;
      setEvents(current => [{ ...event, duration: current.length ? 450 : 1000 }]);
      const timer = gameClock.setTimeout(() => { setEvents(current => current.filter(item => item.id !== event.id)); timers.delete(timer); }, 1050);
      timers.add(timer);
    });
    return () => { unsubscribe(); timers.forEach(gameClock.clearTimeout); };
  }, [creature]);
  return <span className="relic-proc-layer" aria-hidden="true">{events.map(event => <span key={event.id} className="relic-proc-shadow" style={{ "--proc-duration": `${event.duration}ms` } as CSSProperties}>
    {event.relic.image ? <img className="relic-proc-silhouette" src={event.relic.image} alt="" draggable={false} /> : <span className="relic-proc-fallback">◆</span>}
  </span>)}</span>;
}
