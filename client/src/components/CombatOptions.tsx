import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {CombatDecisionDialog} from "@/components/CombatDecisionDialog";
import {gameClock} from "@/lib/gameClock";
import {getCombatParticlesEnabled,setCombatParticlesEnabled,subscribeCombatParticleSettings} from "@/lib/combatParticleSettings";
/** Combat-only O shortcut. Own pause token, never toggles somebody else's pause. */
export function CombatOptions(){
 const [open,setOpen]=useState(false),opened=useRef(false),release=useRef<null|(()=>void)>(null);
 const enabled=useSyncExternalStore(subscribeCombatParticleSettings,getCombatParticlesEnabled,()=>true);
 const close=()=>{opened.current=false;setOpen(false);release.current?.();release.current=null;};
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(event.code!=="KeyO"&&event.key.toLowerCase()!=="o")return;
   if(event.repeat||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
   if(!opened.current){
    if(gameClock.isInteractionPaused())return; // Do not stack over a reward/death decision.
    if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
   }
   event.preventDefault();event.stopImmediatePropagation();
   if(opened.current)close();
   else{release.current=gameClock.holdInteractionPause("combat-options");opened.current=true;setOpen(true);}
  };
  window.addEventListener("keydown",key,true);
  return()=>{window.removeEventListener("keydown",key,true);release.current?.();release.current=null;opened.current=false;};
 },[]);
 if(!open)return null;
 return <CombatDecisionDialog titleId="combat-options-title" className="combat-options-dialog" onEscape={close}>
  <h1 id="combat-options-title">Combat options</h1><p>Game paused · O to open or close</p>
  <label className="combat-particles-option"><input type="checkbox" checked={enabled} onChange={event=>setCombatParticlesEnabled(event.target.checked)}/><span>Particles enabled</span></label>
  <p className="combat-options-help">Turn off hit sparks, death shards, fire embers and resource particles. Damage, projectiles, aura rings, hit flashes and damage numbers stay visible. This setting is saved on this browser.</p>
  <div className="combat-decision-actions"><button type="button" onClick={close}>Close options</button></div>
 </CombatDecisionDialog>;
}
