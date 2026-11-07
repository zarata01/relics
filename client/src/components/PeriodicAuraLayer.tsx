import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";
import { getPeriodicAuraVisuals } from "@/lib/periodicAuras";
import { getAuraVisualMotion } from "@/lib/auraVisualMotion";
import { requestAuraEmbers } from "@/lib/combatParticleRequests";
import { getCombatParticlesEnabled } from "@/lib/combatParticleSettings";

type Point = { x: number; y: number };
type Aura = ReturnType<typeof getPeriodicAuraVisuals>[number];
type Row = { key:string; creature:Creature; aura:Aura };
type Nodes = { root:HTMLDivElement; outer:HTMLImageElement|null; inner:HTMLImageElement|null; glow:HTMLSpanElement|null };
/** React owns membership/artwork only. The paused clock projects active motion to
 * mounted nodes; a bounded structural scan also discovers activation on an
 * unchanged roster. No combat values or authoritative positions are written. */
export const PeriodicAuraLayer=memo(function PeriodicAuraLayer({ creatures, position }: {
  creatures: Creature[]; position: (creature: Creature) => Point | undefined;
}) {
  const input=useRef({creatures,position});input.current={creatures,position};
  const nodes=useRef(new Map<string,Nodes>());
  const [rows,setRows]=useState<Row[]>([]);
  useEffect(()=>{
    let frameId:number|undefined, disposed=false, nextEmbersAt=0;
    let known:Row[]=[];
    const sample=()=>{
      const result:Row[]=[];
      for(const creature of input.current.creatures){
        if(!creature.isAlive())continue;
        for(const aura of getPeriodicAuraVisuals(creature))result.push({key:`${creature.id}:${aura.key}`,creature,aura});
      }
      return result;
    };
    const draw=()=>{
      frameId=undefined;if(disposed)return;
      const now=gameClock.now(),emit=now>=nextEmbersAt&&getCombatParticlesEnabled();
      if(emit)nextEmbersAt=now+150;
      // One read per active owner, not one per ring or DOM node.
      const live=new Map<Creature,Aura[]>();let active=false;
      for(const row of known){
        let auras=live.get(row.creature);
        if(!auras){auras=row.creature.isAlive()?getPeriodicAuraVisuals(row.creature):[];live.set(row.creature,auras);}
        const aura=auras.find(a=>a.key===row.aura.key),node=nodes.current.get(row.key);
        const center=input.current.position(row.creature);
        if(!aura||!center||!Number.isFinite(center.x)||!Number.isFinite(center.y)){if(node)node.root.hidden=true;continue;}
        active=true;if(!node)continue;
        node.root.hidden=false;
        const motion=getAuraVisualMotion(aura.visual,now/1000);
        node.root.style.left=`${center.x}px`;node.root.style.top=`${center.y}px`;
        node.root.style.setProperty("--aura-brightness",String(motion.fireBrightness));
        if(node.outer)node.outer.style.transform=`rotate(${motion.outerAngle}deg) scale(${motion.outerScale})`;
        if(node.inner)node.inner.style.transform=`rotate(${motion.innerAngle}deg) scale(${motion.innerScale})`;
        if(node.glow){node.glow.style.opacity=String(Math.min(.5,motion.glowOpacity*1.7));node.glow.style.transform=`scale(${motion.outerScale})`;}
        if(emit&&aura.visual.breathing)requestAuraEmbers({owner:row.creature,center,radius:aura.diameterPixels/2});
      }
      if(active)frameId=gameClock.requestAnimationFrame(draw);
    };
    const scan=()=>{
      if(disposed)return;const next=sample();
      const changed=next.length!==known.length||next.some((r,i)=>r.key!==known[i].key||r.creature!==known[i].creature||r.aura.visual!==known[i].aura.visual||r.aura.diameterPixels!==known[i].aura.diameterPixels);
      if(changed){known=next;setRows(next);}
      if(known.length&&frameId===undefined)frameId=gameClock.requestAnimationFrame(draw);
    };
    scan();const timer=gameClock.setInterval(scan,100);
    return()=>{disposed=true;gameClock.clearInterval(timer);gameClock.cancelAnimationFrame(frameId);};
  },[]);
  return <div className="periodic-aura-world-layer" aria-hidden="true">{rows.map(({key,creature,aura:a})=><div key={key}
    ref={root=>{if(!root){nodes.current.delete(key);return;}nodes.current.set(key,{root,outer:root.querySelector<HTMLImageElement>(".periodic-aura-outer"),inner:root.querySelector<HTMLImageElement>(".periodic-aura-inner"),glow:root.querySelector<HTMLSpanElement>(".periodic-aura-glow")});}}
    className="periodic-aura-visual" data-aura={a.key} data-aura-owner={creature.id}
    style={{width:a.diameterPixels,height:a.diameterPixels,"--aura-inner-scale":a.visual.breathing?.innerScale??.64} as CSSProperties}>
    {a.visual.breathing&&<span className="periodic-aura-glow"/>}
    <img className="periodic-aura-outer" src={a.visual.asset} alt="" draggable={false}/>
    {a.visual.breathing&&<img className="periodic-aura-inner" src={a.visual.asset} alt="" draggable={false}/>}
  </div>)}</div>;
});
