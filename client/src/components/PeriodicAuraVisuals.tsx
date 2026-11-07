import { useEffect, useState, type CSSProperties } from "react";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { getPeriodicAuraVisuals } from "@/lib/periodicAuras";
import { getAuraVisualMotion } from "@/lib/auraVisualMotion";
/** Stable collider child: artwork breathes; authoritative radius never changes. */
export function PeriodicAuraVisuals({creature}:{creature:Creature}) {
  const [,refresh]=useState(0);
  useEffect(()=>{let id:number;let disposed=false;
    const frame=()=>{if(disposed)return;refresh(n=>n+1);id=gameClock.requestAnimationFrame(frame);};
    id=gameClock.requestAnimationFrame(frame);return ()=>{disposed=true;gameClock.cancelAnimationFrame(id);};
  },[creature]);
  if(!creature.isAlive())return null;
  const seconds=gameClock.now()/1000;
  return <>{getPeriodicAuraVisuals(creature).map(a=>{
    const motion=getAuraVisualMotion(a.visual,seconds);
    return <span key={a.key} className="periodic-aura-visual" aria-hidden="true"
      style={{width:`${a.diameterPercent}%`,height:`${a.diameterPercent}%`,"--aura-inner-scale":a.visual.breathing?.innerScale??.64} as CSSProperties}>
      {a.visual.breathing&&<span className="periodic-aura-glow" style={{opacity:motion.glowOpacity,transform:`scale(${motion.outerScale})`}}/>}
      <img className="periodic-aura-outer" src={a.visual.asset} alt="" draggable={false}
        style={{transform:`rotate(${motion.outerAngle}deg) scale(${motion.outerScale})`}}/>
      {a.visual.breathing&&<img className="periodic-aura-inner" src={a.visual.asset} alt="" draggable={false}
        style={{transform:`rotate(${motion.innerAngle}deg) scale(${motion.innerScale})`}}/>}
    </span>;
  })}</>;
}
