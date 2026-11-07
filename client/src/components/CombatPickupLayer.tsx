import {memo,useEffect,useRef} from "react";
import {gameClock} from "@/lib/gameClock";
import type {CombatPickupField} from "@/lib/combatPickups";
/** Fixed nodes, demand-driven projection. Physics and collection never run here. */
export const CombatPickupLayer=memo(function CombatPickupLayer({field}:{field:CombatPickupField}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const nodes=Array.from(root.current!.children) as HTMLElement[];let frame:number|undefined,disposed=false;
  const mq=window.matchMedia("(prefers-reduced-motion: reduce)");let systemReduced=mq.matches;
  const onMotion=()=>{systemReduced=mq.matches;wake();};mq.addEventListener("change",onMotion);
  const draw=(now:number)=>{
   frame=undefined;if(disposed)return;
   const mode=document.documentElement.dataset.combatEffects,reduced=mode==="reduced"||(mode!=="full"&&systemReduced);
   let active=false;
   for(let i=0;i<field.slots.length;i++){
    const slot=field.slots[i],node=nodes[i];if(node.hidden===slot.active)node.hidden=!slot.active;if(!slot.active)continue;
    active=true;
    const cls=`combat-pickup pickup-${slot.kind} ${slot.pulling?"pickup-pulling":""} ${slot.large?"pickup-comeback":""}`;
    if(node.className!==cls)node.className=cls;
    const bob=slot.pulling||reduced?0:Math.sin((now-slot.born)/220+slot.serial)*3;
    const transform=`translate3d(${slot.x}px,${slot.y+bob}px,0)`;if(node.style.transform!==transform)node.style.transform=transform;
    const shownAmount=slot.kind==="bloodShards"?Math.floor(slot.amount):Math.round(slot.amount*100)/100;
    const title=`${slot.kind==="health"?"Health":slot.kind==="mana"?"Mana":slot.kind==="soulShards"?"Soul Shards":slot.kind==="temporaryShield"?"Temporary universal shield":"Blood Shards"}: +${shownAmount}`;
    if(node.title!==title)node.title=title;
   }
   if(active)frame=gameClock.requestAnimationFrame(draw);
  };
  function wake(){if(!disposed&&frame===undefined)frame=gameClock.requestAnimationFrame(draw);}
  const stop=field.subscribe(wake);wake();
  return()=>{disposed=true;stop();mq.removeEventListener("change",onMotion);gameClock.cancelAnimationFrame(frame);};
 },[field]);
 return <div ref={root} className="combat-pickup-layer" aria-label="Proximity resource pickups">{field.slots.map((slot,i)=><span key={i} hidden className={`combat-pickup pickup-${slot.kind}`}><i/>{slot.kind==="soulShards"||slot.kind==="bloodShards"?<img className="pickup-shard-icon" src={`/currency/${slot.kind==="soulShards"?"soul":"blood"}-shard.svg`} alt="" draggable={false}/>:<b>{slot.kind==="health"?"+":slot.kind==="mana"?"♦":slot.kind==="temporaryShield"?"⬡":"♦"}</b>}</span>)}</div>;
});
