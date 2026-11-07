import {memo,useEffect,useRef,useState, type CSSProperties} from "react";
import {subscribeCombatFrame} from "@/lib/combatFramePresentation";
import {nativeSpellAction} from "@/lib/spellActionRuntime";
import {NativeSpellVisual} from "@/components/NativeSpellVisual";
import type {Creature} from "@/lib/creature";
import {chargeView} from "@/lib/spatialSkills";
import {dashMotion,subscribeDashStarted} from "@/lib/dashSystem";
import {gameClock} from "@/lib/gameClock";
type Point={x:number;y:number};
type DashAfterimage={id:number;x:number;y:number;angle:number;color:string;asset:string;portrait?:string;visibleAt:number;expiresAt:number};
/** Actual motion only; fixed lightweight wake, no particle emitter or own loop. */
export const SpatialSkillLayer=memo(function SpatialSkillLayer({creatures,position,portrait}:{creatures:Creature[];position:(c:Creature)=>Point|undefined;portrait?:(c:Creature)=>string|undefined}){
 const input=useRef(creatures);input.current=creatures;
 const portraitRef=useRef(portrait);portraitRef.current=portrait;
 const afterimages=useRef<DashAfterimage[]>([]),trailId=useRef(0);
 const [,refresh]=useState(0);
 useEffect(()=>subscribeDashStarted((creature,motion)=>{
  if(creature.kind!=="player")return;
  const segments=Math.max(5,Math.min(8,Math.round(motion.distance/42)));
  const angle=Math.atan2(motion.direction.y,motion.direction.x)*180/Math.PI;
  const portrait=portraitRef.current?.(creature);
  const additions=Array.from({length:segments},(_,index)=>{
   const progress=index/(segments-1),at=motion.from.x+(motion.end.x-motion.from.x)*progress;
   return {id:++trailId.current,x:at,y:motion.from.y+(motion.end.y-motion.from.y)*progress,angle,color:motion.visual.color,asset:motion.visual.asset,portrait,visibleAt:motion.startedAt+motion.durationMs*progress,expiresAt:motion.startedAt+motion.durationMs*progress+240};
  });
  afterimages.current=[...afterimages.current.filter(image=>image.expiresAt>motion.startedAt),...additions].slice(-16);
  refresh(value=>value+1);
 }),[]);
 useEffect(()=>{let wasActive=false;return subscribeCombatFrame(()=>{
  const now=gameClock.now();
  const prior=afterimages.current.length;afterimages.current=afterimages.current.filter(image=>image.expiresAt>now);
  const active=input.current.some(c=>!!nativeSpellAction(c)||!!dashMotion(c)||!!chargeView(c));
  if(active||wasActive||afterimages.current.length||prior)refresh(n=>n+1);wasActive=active;
 });},[]);
 return <div className="spatial-skill-layer" aria-hidden="true">{afterimages.current.filter(image=>image.visibleAt<=gameClock.now()).map(image=><span key={image.id} className="dash-player-afterimage" style={{left:image.x,top:image.y,color:image.color,transform:`translate(-100%,-50%) rotate(${image.angle}deg)`} as CSSProperties}><img className="dash-player-trail-streak" src={image.asset} alt=""/>{image.portrait&&<img className="dash-player-trail-shadow" src={image.portrait} alt=""/>}</span>) }{creatures.map(c=>{
  const state=chargeView(c),at=position(c);if(!at||!c.isAlive())return null;
  if(nativeSpellAction(c))return <NativeSpellVisual key={c.id} creature={c} at={at} portrait={portrait?.(c)}/>;
  if(!state)return null;
  const angle=Math.atan2(state.direction.y,state.direction.x)*180/Math.PI;
  return <div key={c.id}>{state.phase==="charging"&&<div className="charge-body-wake" style={{left:at.x,top:at.y,width:state.halfWidth*2,transform:`translate(-50%,-50%) rotate(${angle}deg)`}}><i/><i/><i/></div>}</div>;
 })}</div>;
});
