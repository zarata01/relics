import { formatDamageNumber } from "@/lib/damageFeedback";
import {memo,type CSSProperties} from "react";
import { getDamageFeedbackMotion, getDamageNumberSize, type CombatImpact } from "@/lib/damageFeedback";
import { getHitElementStyle } from "@/lib/hitFeedback";
export type { CombatImpact } from "@/lib/damageFeedback";
/** Collision-local light and numbers. Sparks belong to the shared fixed pool.
 * Never applies damage, moves a collider, emits a hit or plays another sound. */
export const CombatImpactVisual = memo(function CombatImpactVisual({ impact }: { impact: CombatImpact }) {
  const elementClass = impact.damages.length > 1 ? "impact-multi" : `impact-${impact.damages[0]?.damageType === "true" ? "true" : impact.damages[0]?.element ?? "physical"}`;
  const statusLabel = impact.spellCountered ? "COUNTER" : impact.status === "dodged" ? "DODGE" : impact.status === "blocked" ? "BLOCK" : impact.status === "death" ? "DEATH" : undefined;
  const damages: CombatImpact["damages"] = impact.damages.length ? impact.damages : [{ element: "physical", amount: 0 }];
  const flavors = impact.elements?.length ? impact.elements : [{ element: impact.damages[0]?.element ?? "physical", amount: 1 }];
  const color = getHitElementStyle(flavors[0].element).color;
  const sizes = damages.map(damage => getDamageNumberSize(damage.amount, impact.damageScale, impact.damageOverTime));
  const laneSpacing = Math.max(52, ...damages.map((damage, index) => (formatDamageNumber(damage.amount).length + 1) * sizes[index] * .64 + 18));
  const contact = !impact.damageOverTime && impact.status !== "dodged" && impact.status !== "death";
  const solid = contact && impact.status === "hit";
  return <div className={`combat-impact-feedback ${elementClass} ${impact.relicSpell ? "combat-impact-relic" : ""} ${statusLabel ? "combat-impact-status" : ""} ${impact.damageOverTime ? "combat-impact-dot" : ""} ${contact && !solid ? "combat-impact-guarded" : ""}`}
    style={{ left: impact.x, top: impact.y, "--hit-color": color } as CSSProperties}>
    {contact && <span className="combat-hit-flash" aria-hidden="true"/>}
    {!impact.damageOverTime && <span className="combat-impact-ring" aria-hidden="true" />}
    {statusLabel ? <strong className="combat-impact-status-label">{statusLabel}</strong> : damages.map((damage, index) => {
      const motion = getDamageFeedbackMotion(impact.id, index, damages.length, laneSpacing);
      const style = {
        color: damage.damageType === "true" ? "#fffef5" : getHitElementStyle(damage.element).color,
        "--damage-start-x": `${motion.startX}px`, "--damage-start-y": `${motion.startY}px`,
        "--damage-drift-x": `${motion.driftX}px`, "--damage-rise": `${motion.rise}px`,
        "--damage-duration": `${motion.durationMs}ms`, "--damage-drop": `${motion.drop}px`,
        "--damage-font-size": `${sizes[index]}px`,
      } as CSSProperties;
      return <strong key={`${damage.element}:${index}`} className={`combat-damage-number impact-number-${damage.damageType === "true" ? "true" : damage.element}`} style={style}>
        -{formatDamageNumber(damage.amount)}
      </strong>;
    })}
  </div>;
});
