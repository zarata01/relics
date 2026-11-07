import type {Creature} from "@/lib/creature";
import {gameClock} from "@/lib/gameClock";
import {nativeSpellAction} from "@/lib/spellActionRuntime";
import type {CSSProperties} from "react";
type Point={x:number;y:number};
/** One current slash/link per sequence; fixed-size art, no accumulated bounce nodes or particles. */
export function NativeSpellVisual({creature,at,portrait}:{creature:Creature;at:Point;portrait?:string}){
 const a=nativeSpellAction(creature);if(!a)return null;
 const now=gameClock.now();
 if(a.kind==="channel"){
  const seconds=(now-a.startedAt)/1000,breath=1+.04*Math.sin(seconds*4);
  return <div className="native-healing-field" style={{left:at.x,top:at.y,transform:`translate(-50%,-50%) scale(${breath})`}}><img src="/effects/meditation-field.svg" alt="" style={{transform:`rotate(${seconds*28}deg)`}}/><i style={{transform:`translateY(${-36*((seconds*.8)%1)}px)`,opacity:1-((seconds*.8)%1)}}>✦</i></div>;
 }
 if(a.kind==="targeted"&&now<a.startedAt+a.spec.channelMs){
  const progress=Math.max(0,Math.min(1,(now-a.startedAt)/Math.max(1,a.spec.channelMs)));
  return <div className="native-solar-channel" style={{left:at.x,top:at.y,"--channel-progress":progress} as CSSProperties}><span/><i/><b/></div>;
 }
 if(a.kind!=="sequence")return null;
 const v=a.visual;if(!v)return null;
 const age=(now-v.at)/Math.max(180,a.intervalMs),opacity=Math.max(.25,1-age),angle=[-30,30,145,-145][(v.ordinal-1)%4];
 return <div className="native-strike-effect" key={`${creature.id}:${v.ordinal}`}>
  {!v.same&&<><svg className="native-strike-link" style={{left:v.from.x,top:v.from.y}} width="1" height="1"><path d={`M0 0 Q${(v.to.x-v.from.x)/2} ${(v.to.y-v.from.y)/2-28} ${v.to.x-v.from.x} ${v.to.y-v.from.y}`} fill="none" stroke="#b0f5ff" strokeWidth="3" strokeDasharray="10 6" opacity={opacity*.7}/></svg><img className="native-strike-ghost" src={portrait??"/effects/strike-afterimage.svg"} alt="" style={{left:v.from.x,top:v.from.y,opacity:opacity*.3}}/><img className="native-strike-ghost" src={portrait??"/effects/strike-afterimage.svg"} alt="" style={{left:v.to.x,top:v.to.y,opacity:opacity*.55}}/></>}
  <img className="native-strike-slash" src="/effects/lightning-strike-slash.svg" alt="" style={{left:v.to.x,top:v.to.y,opacity,transform:`translate(-50%,-50%) rotate(${angle}deg) scale(${1+Math.min(.2,Math.max(0,age)*.2)})`}}/>
 </div>;
}
