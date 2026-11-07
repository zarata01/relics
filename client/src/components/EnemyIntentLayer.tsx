import type {CSSProperties} from "react";
import type {EnemyIntent} from "@/lib/enemyIntent";
type Point={x:number;y:number};
const colors:Record<string,string>={healing:"#7fffc1",fire:"#ff995c",cold:"#80e6ff",light:"#ffe784",physical:"#ffb2ac",random:"#dcc0ff"};
/** Projection only. Room simulation owns windups, release, cancellation and cooldowns. */
export function EnemyIntentLayer({intents,position,now}:{intents:EnemyIntent[];position:(id:string)=>Point|undefined;now:number}){
 return <div className="enemy-intent-layer" aria-label="Enemy attack warnings">{intents.map(intent=>{
  // Do not create projectile/beam warning DOM; the simulation windup remains.
  if(intent.projectileWarning)return null;
  const from=position(intent.owner.id);if(!from||!intent.owner.isAlive())return null;
  const progress=Math.max(0,Math.min(1,(now-intent.startedAt)/Math.max(1,intent.readyAt-intent.startedAt)));
  const dx=intent.aim.x-from.x,dy=intent.aim.y-from.y,length=Math.max(.001,Math.hypot(dx,dy));
  const end=intent.previewEnd??{x:from.x+dx/length*intent.previewRange,y:from.y+dy/length*intent.previewRange};
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const vars={"--intent-color":colors[intent.element]??"#d4b9ff","--intent-progress":progress} as CSSProperties;
  return <div key={intent.owner.id} style={vars} className={`enemy-intent intent-${intent.kind}`}>
   {intent.shape==="direction"?<div className="enemy-intent-line" style={{left:from.x,top:from.y,width:Math.hypot(end.x-from.x,end.y-from.y),height:intent.halfWidth*2,transform:`translateY(-50%) rotate(${angle}deg)`}}><i/><b>›</b></div>:<div className="enemy-intent-area" style={{left:intent.shape==="self"?from.x:intent.aim.x,top:intent.shape==="self"?from.y:intent.aim.y,width:intent.radius*2,height:intent.radius*2}}><i/></div>}
   <div className="enemy-intent-badge" style={{left:from.x,top:from.y-90}} role="img" aria-label={`${intent.name}, ${Math.max(0,(intent.readyAt-now)/1000).toFixed(1)} seconds to release`}>
    {intent.icon?<img src={intent.icon} alt=""/>:<b>⚔</b>}<span>{intent.name}<small>{Math.max(0,(intent.readyAt-now)/1000).toFixed(1)}s · {intent.shape==="self"?"Self":intent.shape==="area"?"Locked area":"Locked aim"}</small><i style={{width:`${progress*100}%`}}/></span>
   </div>
  </div>;
 })}</div>;
}
