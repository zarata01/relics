import type { CSSProperties } from "react";
import { formatCreatureStat, type Creature } from "@/lib/creature";

import { useResourceBarMotion } from "@/hooks/useResourceBarMotion";

const ELEMENTS = {
  physical: { label: "Physical", color: "#c6b89c" },
  fire: { label: "Fire", color: "#ff874d" },
  cold: { label: "Cold", color: "#70d4ff" },
  light: { label: "Lightning", color: "#ffe27a" },
} as const;

/** Compact, label-free stack; element names remain available to screen readers. */
export function AbsorbedPowerBars({ creature, label = "Player" }: { creature: Creature; label?: string }) {
  const frames = useResourceBarMotion(creature, () => Object.fromEntries(Object.entries(creature.stats.elements).map(([element, stat]) => [element, { current: stat.currentAbsorbedPower, max: stat.maxAbsorbedPower }])));
  const filled = Object.entries(frames).filter(([, frame]) => frame.visible);
  if (filled.length === 0) return null;
  return <aside className="absorbed-power-hud" aria-label={`${label} absorbed power`}>
    {filled.map(([element, stat]) => {
      const meta = ELEMENTS[element as keyof typeof ELEMENTS] ?? { label: element, color: "#c6a5ff" };
      const percent = stat.fill;
      return <div key={element} className="absorbed-power-track" style={{ "--absorption-color": meta.color } as CSSProperties}
        role="progressbar" aria-label={`${meta.label} absorbed power`}
        aria-valuemin={0} aria-valuemax={stat.max} aria-valuenow={stat.current}
        aria-valuetext={`${formatCreatureStat(stat.current)} of ${formatCreatureStat(stat.max)}`}>
        <span className="resource-loss-chunk" aria-hidden="true" style={{ left: `${percent}%`, width: `${Math.max(0, stat.trail - percent)}%` }} />
        <span className="absorbed-power-fill" style={{ width: `${percent}%`, "--resource-glow": stat.glow } as CSSProperties} />
        <strong>{Math.round(stat.current)} / {Math.round(stat.max)}</strong>
      </div>;
    })}
  </aside>;
}
