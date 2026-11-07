import { useEffect, useState } from "react";
type Mode = "full" | "system" | "reduced";
const key = "relics.combat-effects-motion.v1";
function readMode(): Mode {
  try { const value=localStorage.getItem(key); if(value==="system"||value==="reduced") return value; } catch { /* memory-only preference */ }
  // Owner explicitly requested visible motion; System/Reduced remain selectable.
  return "full";
}
/** Presentation preference only. Never changes simulation time or spell stats. */
export function CombatEffectsControl({hidden=false}:{hidden?:boolean}) {
  const [mode,setMode]=useState<Mode>(readMode);
  const [systemReduced,setSystemReduced]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setSystemReduced(media.matches);update();
    media.addEventListener("change",update);return()=>media.removeEventListener("change",update);
  },[]);
  useEffect(()=>{
    document.documentElement.dataset.combatEffects=mode;
    try {localStorage.setItem(key,mode);} catch { /* effect still works in memory */ }
    return()=>{delete document.documentElement.dataset.combatEffects;};
  },[mode]);
  if(hidden)return null; // Keep saved/accessibility motion behaviour without a combat toolbar.
  return <label className="combat-effects-control">Fire &amp; hit effects
    <select aria-label="Fire and hit effects motion" value={mode} onChange={event=>setMode(event.target.value as Mode)}>
      <option value="full">Animated</option><option value="system">System{systemReduced?" (reduced)":" (animated)"}</option><option value="reduced">Reduced</option>
    </select>
  </label>;
}
