import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import type { Relic } from "@/lib/relicTypes";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
/** Portal avoids creature transforms, clipping, and covering the owned-icon row. */
export function OwnedRelicTooltip({ relic, level, anchor, onEnter, onLeave, creature }: {
  relic: Relic; level: number; creature?: Creature; anchor: HTMLElement | null; onEnter: () => void; onLeave: () => void;
}) {
  const [position, setPosition] = useState<{ left: number; top: number; width: number; maxHeight: number }>();
  useEffect(() => {
    let raf = 0;
    const update = () => {
      if (!anchor?.isConnected) return;
      const r = anchor.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 24);
      const maxHeight = Math.min(420, window.innerHeight - 24);
      let left = r.right + 12;
      if (left + width > window.innerWidth - 12) left = r.left - width - 12;
      left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
      const top = Math.max(12, Math.min(r.top, window.innerHeight - maxHeight - 12));
      setPosition(previous => previous && previous.left === left && previous.top === top && previous.width === width && previous.maxHeight === maxHeight ? previous : { left, top, width, maxHeight });
      raf = gameClock.requestAnimationFrame(update);
    };
    update(); return () => gameClock.cancelAnimationFrame(raf);
  }, [anchor]);
  if (!position || typeof document === "undefined") return null;
  return createPortal(<article className={`test-owned-relic-tooltip ${relic.type === "curse" ? "curse-detail" : ""}`} style={position} role="tooltip"
    onMouseEnter={onEnter} onMouseLeave={onLeave} onMouseDown={event => event.stopPropagation()}
    onContextMenu={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    {relic.image && <img className="test-relic-hover-image" src={relic.image} alt=""/>}
    <div><strong>{relic.name}</strong><span className="test-relic-hover-rarity">{relic.type === "curse" ? "Curse · Permanent" : relic.tier} · Level {level}/{getRelicMaxLevel(relic)}</span></div>
    <p>{relic.description}</p>
    <div className="test-relic-hover-effects"><RelicStackingDisplay relic={relic} level={level} creature={creature} inline/>{relic.effects.map((effect, index) => <div key={index} className="test-relic-hover-effect-item">
      <RelicEffectDisplay effect={effect} level={level} maxLevel={getRelicMaxLevel(relic)} rankMode="inline" compact />
    </div>)}</div>
    <div className="test-relic-hover-tags">{relic.tags.map(tag => <span key={tag}>{tag}</span>)}</div>
  </article>, document.body);
}
