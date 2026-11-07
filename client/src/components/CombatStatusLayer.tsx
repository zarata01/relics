import { gameClock } from "@/lib/gameClock";
import { useEffect,useRef,useState } from "react";
import type {Creature} from "@/lib/creature";
import {getCasterStatusIndicators} from "@/lib/structuredRelics";
import {getTemporaryShieldTotal} from "@/lib/temporaryShields";
type Indicator={id:string;x:number;y:number;text:string;label:string;element:string};
/** Cosmetic projection only. Expiry/damage are owned by the combat systems. */
export function CombatStatusLayer({creatures,position}:{creatures:Creature[];position:(c:Creature)=>{x:number;y:number}|undefined}){
 const current=useRef({creatures,position});current.current={creatures,position};
 const [items,setItems]=useState<Indicator[]>([]);
 useEffect(()=>{
  const update=()=>{
   const {creatures,position}=current.current;const rows:Indicator[]=[];
   for(const owner of creatures){
    if(!owner.isAlive())continue;
    for(const [i,s] of getCasterStatusIndicators(owner).entries()){
     const percent="effectPercent" in s ? Number(s.effectPercent) : undefined;
     const p=position(s.target);if(p)rows.push({id:`${owner.id}:${s.target.id}:${s.name}:${i}`,x:p.x,y:p.y-82,
       text:percent!==undefined?`⚡ +${Math.round(percent*100)/100}%`:`${({fire:"♨",cold:"❄",light:"✦",physical:"◆"} as Record<string,string>)[s.element] ?? "✧"} ${s.stacks}`,
       label:percent!==undefined?`${s.name}: ${percent}% increased normal damage taken`:`${s.name}: ${s.stacks}`,element:s.element});
    }
    const shield=getTemporaryShieldTotal(owner),p=position(owner);
    if(p)for(const [element,stat] of Object.entries(owner.stats.elements))if(stat.currentElementShield>0)rows.push({id:`${owner.id}:barrier:${element}`,x:p.x,y:p.y-82,text:`⬡ ${Math.ceil(stat.currentElementShield)}`,label:`${element} barrier: ${Math.ceil(stat.currentElementShield)}`,element});
    if(p&&shield>0)rows.push({id:`${owner.id}:shield`,x:p.x,y:p.y-82,text:`⬡ ${Math.ceil(shield)}`,label:`Temporary shield: ${Math.ceil(shield)}`,element:"shield"});
   }
   // Independent sources/marks stack vertically rather than covering one another.
   const occupied=new Map<string,number>();
   for(const row of rows){const key=`${row.x}:${row.y}`;const count=occupied.get(key)??0;occupied.set(key,count+1);row.y-=count*20;}
   // Keep polling live mechanics, but do not rerender an identical projection.
   setItems(current => current.length === rows.length && current.every((item, index) => {
    const next = rows[index];
    return item.id === next.id && item.x === next.x && item.y === next.y && item.text === next.text && item.label === next.label && item.element === next.element;
   }) ? current : rows);
  };update();const timer=gameClock.setInterval(update,100);return()=>gameClock.clearInterval(timer);
 },[]);
 return <div className="combat-status-layer">{items.map(s=><span key={s.id} className={`combat-status-badge status-${s.element}`} style={{left:s.x,top:s.y}} aria-label={s.label} title={s.label}>{s.text}</span>)}</div>;
}
