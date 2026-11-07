import { useEffect, useRef, type CSSProperties } from "react";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import { getHitElementStyle } from "@/lib/hitFeedback";
import { presentProjectileLaunch } from "@/lib/projectilePresentation";
/** Local tangent wake: follows the renderer's real heading, not another motion engine. */
export function ProjectileWake({ projectile }: { projectile: AutoAttackProjectile }) {
  const launched = useRef(false);
  useEffect(() => {
    if (!launched.current) { launched.current = true; presentProjectileLaunch(projectile); }
  }, [projectile]);
  const elements = projectile.damages.filter(d => d.amount > 0).map(d => d.element);
  const colors = (elements.length ? elements : ["physical"]).map(element => getHitElementStyle(element).color);
  return <span className="projectile-wake" aria-hidden="true" style={{ "--wake-color": colors[0] } as CSSProperties}>
    <span className="projectile-wake-ribbon"/>
    <span className="projectile-launch-core"/>
  </span>;
}
