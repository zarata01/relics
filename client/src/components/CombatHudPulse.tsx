import {useEffect,useState,type ReactNode} from "react";
import {gameClock} from "@/lib/gameClock";
/** Keep passive cooldown/boss/action reads local, not a whole-room heartbeat. */
export function CombatHudPulse({children}:{children:()=>ReactNode}){
 const [,refresh]=useState(0);
 useEffect(()=>{const timer=gameClock.setInterval(()=>refresh(n=>n+1),120);return()=>gameClock.clearInterval(timer);},[]);
 return <>{children()}</>;
}
