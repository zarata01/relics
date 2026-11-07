import {useEffect,useState,type CSSProperties} from "react";
import {CombatDecisionDialog} from "@/components/CombatDecisionDialog";
import {CreaturePortrait} from "@/components/CreaturePortrait";
import config from "@/config/roomCombat.json";
/** UI-only real-time animation: the simulation is already frozen and outcome saved. */
export function PlayerDefeatDialog({saved,error,onRetry,onContinue}:{saved:boolean;error:string;onRetry:()=>void;onContinue:()=>void}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setReady(true),config.playerDeath.animationMs);return()=>window.clearTimeout(timer);},[]);
 return <CombatDecisionDialog titleId="player-defeat-title" className="player-defeat-dialog">
  <div className="player-death-stage" aria-hidden="true" style={{"--death-ms":`${config.playerDeath.animationMs}ms`} as CSSProperties}>
   <div className="player-death-art"><CreaturePortrait creatureId="player" name="Adventurer"/></div>
   <div className="player-death-ring"/>{Array.from({length:12},(_,i)=><i key={i} className="player-death-fragment" style={{"--death-x":`${Math.cos(i*Math.PI/6)*95}px`,"--death-y":`${Math.sin(i*Math.PI/6)*60-20}px`,"--death-spin":`${i*47}deg`} as CSSProperties}/>)}
  </div>
  <span className="combat-decision-eyebrow">Run ended · combat stopped</span><h1 id="player-defeat-title">You have fallen</h1>
  <p>{saved?"Your earned progress is saved. Continue to review this run.":"Saving your earned progress…"}</p>
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Retry saving</button></div>}
  <button type="button" className="combat-decision-primary" disabled={!ready||!saved} onClick={onContinue}>{ready?"Continue to run statistics":"Falling…"}</button>
 </CombatDecisionDialog>;
}
