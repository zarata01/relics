import {useEffect,useRef} from "react";
import type {Creature} from "@/lib/creature";
import {gameClock} from "@/lib/gameClock";
import {projectileElementAsset,projectileElementClass} from "@/lib/autoAttackProjectile";
import {getHitElementStyle} from "@/lib/hitFeedback";
import {presentProjectileLaunch} from "@/lib/projectilePresentation";
import type {CampaignProjectileStore} from "@/lib/campaignProjectiles";
type Slot={node:HTMLDivElement;image:HTMLImageElement;serial:number;returning:boolean};
/** High-water reusable nodes; no physics cap or invisible overflow projectiles.
 * Projection updates transforms, not React room state or per-shot subscriptions. */
export function CampaignProjectileLayer({store,position}:{store:CampaignProjectileStore;position:(c:Creature)=>{x:number;y:number}|undefined}){
 const root=useRef<HTMLDivElement>(null),positionRef=useRef(position);positionRef.current=position;
 useEffect(()=>{
  const active=new Map<string,Slot>(),free:Slot[]=[];let frame:number|undefined,serial=0;
  const acquire=()=>{const reused=free.pop();if(reused)return reused;
   const node=document.createElement("div"),image=document.createElement("img");
   node.hidden=true;node.className="room-projectile";image.alt="";image.draggable=false;
   const wake=document.createElement("span"),ribbon=document.createElement("span");wake.className="projectile-wake";ribbon.className="projectile-wake-ribbon";wake.appendChild(ribbon);
   node.append(wake,image);root.current!.appendChild(node);return {node,image,serial:0,returning:false};
  };
  const draw=(now:number)=>{
   frame=undefined;const mark=++serial;
   for(const item of store.items){
    const packet=item.projectile;if(now<item.createdAt||packet.delivery?.direct||packet.spellLifetime?.cancelled)continue;
    let slot=active.get(item.id);
    if(!slot){slot=acquire();active.set(item.id,slot);slot.returning=false;
     const spellClass=packet.source==="spell"?`projectile-spell projectile-spell-${packet.spellId??"unknown"}`:"";
     slot.node.className=`room-projectile ${packet.delivery?.flight==="directional"?"projectile-directional":""} ${packet.delivery?.origin==="aboveTarget"?"projectile-skyfall":""} ${projectileElementClass(packet)} ${spellClass}`;
     slot.image.src=projectileElementAsset(packet);
     slot.node.style.setProperty("--wake-color",getHitElementStyle(packet.damages.find(d=>d.amount>0)?.element??"physical").color);
     slot.node.style.setProperty("--projectile-scale",String(packet.projectileScale ?? 1));
     presentProjectileLaunch(packet);
    }
    slot.serial=mark;slot.node.hidden=false;
    const progress=Math.max(0,Math.min(1,(now-item.createdAt)/Math.max(1,item.duration)));
    const to=packet.delivery?.origin==="aboveTarget"&&packet.delivery.trackTarget!==false?positionRef.current(packet.target)??item.to:item.to;
    const point=item.journey?.point??item.motion?.point??{x:item.from.x+(to.x-item.from.x)*progress,y:item.from.y+(to.y-item.from.y)*progress};
    const angle=item.journey?.angle??(item.motion?item.motion.angle*180/Math.PI:Math.atan2(item.to.y-item.from.y,item.to.x-item.from.x)*180/Math.PI);
    slot.node.style.transform=`translate3d(${point.x}px,${point.y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${packet.projectileScale ?? 1})`;
    const returning=item.journey?.phase==="returning";if(returning!==slot.returning){slot.node.classList.toggle("projectile-returning",returning);slot.returning=returning;}
   }
   for(const [id,slot] of active)if(slot.serial!==mark){slot.node.hidden=true;active.delete(id);free.push(slot);}
   if(store.items.some(item=>!item.projectile.delivery?.direct))frame=gameClock.requestAnimationFrame(draw);
  };
  const wake=()=>{if(frame===undefined)frame=gameClock.requestAnimationFrame(draw);};
  const stop=store.subscribe(wake);wake();
  return()=>{stop();gameClock.cancelAnimationFrame(frame);active.clear();free.length=0;root.current?.replaceChildren();};
 },[store]);
 return <div ref={root} className="campaign-projectile-layer" aria-hidden="true"/>;
}
