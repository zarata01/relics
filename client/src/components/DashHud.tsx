import type {CSSProperties} from "react";
import type {Creature} from "@/lib/creature";
import {dashView} from "@/lib/dashSystem";
import {isFrozen} from "@/lib/coldEffects";
/** Passive view: existing combat/HUD pulses own repaint and simulation time. */
export function DashHud({creature,onDash,disabled=false}:{creature:Creature;onDash:()=>void;disabled?:boolean}){
 const v=dashView(creature),waiting=v.charges<v.capacity;
 return <button type="button" className={`dash-hud ${v.active?"is-dashing":""}`} disabled={disabled||!creature.isAlive()||isFrozen(creature)||v.active||v.charges===0}
  onMouseDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}} onClick={onDash}
  aria-label={`Dash: ${v.charges} of ${v.capacity} charges${waiting?`, next charge in ${v.remainingSeconds.toFixed(1)} seconds`:""}`}
  title={`${v.definition.name} · Space · ${v.definition.movement.distanceMeters}m base range · ${v.definition.charges.rechargeSeconds}s base serial recharge. Haste and movement-speed bonuses add to recovery. Dodgeable hits are avoided during travel; DoT and undodgeable hits still work.`}
  style={{"--dash-progress":waiting?v.progress:1} as CSSProperties}>
  <img src="/spells/dash-step.svg" alt=""/><span><b>Dash <kbd>Space</kbd></b><small>{v.charges}/{v.capacity}{waiting?` · ${v.remainingSeconds.toFixed(1)}s`:" · Ready"}</small></span><i aria-hidden="true"/>
 </button>;
}
