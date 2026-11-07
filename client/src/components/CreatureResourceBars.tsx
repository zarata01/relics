import presentation from "@/config/combatPresentation.json";
import { memo, type CSSProperties } from "react";
import { getTemporaryShieldTotal } from "@/lib/temporaryShields";
import { Droplets, Heart, Shield, ShieldCheck, Hourglass } from "lucide-react";
import type { Creature } from "@/lib/creature";
import { useResourceBarMotion } from "@/hooks/useResourceBarMotion";
import type { ResourceBarFrame } from "@/lib/resourceBarMotion";

type ResourceBarProps = {
  label: string; frame: ResourceBarFrame;
  tone: "hp" | "mana" | "shield" | "temporary" | "spell";
  icon: typeof Heart; showValue?: boolean;
};
const ResourceBar = memo(function ResourceBar({ label, frame, tone, icon: Icon, showValue = true }: ResourceBarProps) {
  const value = frame.amountOnly ? `${Math.round(frame.current)}` : `${Math.round(frame.current)} / ${Math.round(frame.max)}`;
  return <div className={`creature-resource-bar creature-resource-bar-${tone}`} aria-label={`${label}: ${value}`} title={label}>
    <div className="creature-resource-bar-track">
      <span className="resource-loss-chunk" aria-hidden="true" style={{ left: `${frame.fill}%`, width: `${Math.max(0, frame.trail - frame.fill)}%` }} />
      <span className="creature-resource-bar-fill" style={{ width: `${frame.fill}%`, "--resource-glow": frame.glow } as CSSProperties} />
      <span className="creature-resource-bar-gloss" aria-hidden="true" />
      {showValue && <span className="creature-resource-bar-content"><Icon size={10} strokeWidth={2} /><strong>{value}</strong></span>}
    </div>
  </div>;
});

export const CreatureResourceBars = memo(function CreatureResourceBars({ creature, presentation: profile = creature.team === "enemies" ? "monster" : "player", minion = false }: {
  creature: Creature; presentation?: "player" | "monster" | "boss"; minion?: boolean;
}) {
  const compact = profile === "monster" || minion;
  const frames = useResourceBarMotion(creature, () => {
    const s = creature.stats;
    return {
      hp: { current: s.currentHp, max: s.maxHp },
      mana: { current: s.currentMana, max: s.maxMana },
      shield: { current: s.currentShield, max: s.maxShield }, spell: { current: s.currentSpellShields, max: s.maxSpellShields },
      temporary: { current: getTemporaryShieldTotal(creature), max: 1, amountOnly: true },
    };
  }, compact ? presentation.monsterBarSampleMs : undefined);
  return <div className={`creature-resource-bars ${minion ? "creature-resource-bars-minion" : ""}`} aria-label={`${creature.kind} resources`}>
    <ResourceBar label="HP" frame={frames.hp} tone="hp" icon={Heart} showValue={!compact} />
    {frames.mana && !minion && <ResourceBar label="Mana" frame={frames.mana} tone="mana" icon={Droplets} showValue={!compact} />}
    {frames.spell.visible && <ResourceBar label="Spell shields" frame={frames.spell} tone="spell" icon={ShieldCheck} />}
    {frames.shield.visible && <ResourceBar label="Shield points — no timed decay; capacity is 5 × maximum HP" frame={frames.shield} tone="shield" icon={Shield} />}
    {frames.temporary.visible && <ResourceBar label="Temporary shield — expires by source duration; separate from shield points" frame={frames.temporary} tone="temporary" icon={Hourglass} />}
  </div>;
});
