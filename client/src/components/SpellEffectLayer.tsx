import { gameClock } from "@/lib/gameClock";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Creature } from "@/lib/creature";
import { getEffectAnimation, type EffectAnimationDefinition } from "@/lib/effectAnimations";
import { subscribeSpellAnimations, type SpellAnimationEvent } from "@/lib/spellAnimations";
type ActiveAnimation = SpellAnimationEvent & { definition: EffectAnimationDefinition; durationMs: number; at:number };
type IceSpike = { left:number; top:number; delay:number; duration:number; size:number; tilt:number };
function seededRandom(seed:number) {
  let value=seed>>>0;
  return () => { value=(value*1664525+1013904223)>>>0; return value/0x100000000; };
}
/** Cosmetic storm density follows the rendered area, never the hit count. */
function IceStormAnimation({effect}:{effect:ActiveAnimation}) {
  const random=seededRandom([...effect.id].reduce((sum,char)=>sum+char.charCodeAt(0),0));
  const count=Math.max(10,Math.min(52,Math.round(Math.PI*effect.radius**2/7000)));
  const ringCount=Math.max(3,Math.min(5,Math.round(effect.radius/80)+2)), weights=Array.from({length:ringCount},(_,ring)=>ringCount-ring);
  const weightTotal=weights.reduce((sum,weight)=>sum+weight,0),spikes:IceSpike[]=[];let remaining=count,weightLeft=weightTotal;
  for(let ring=0;ring<ringCount;ring++){
    const members=ring===ringCount-1?remaining:Math.max(2,Math.round(remaining*weights[ring]/weightLeft));
    const distance=46-ring*(42/(ringCount-1));
    for(let member=0;member<members;member++){
      const angle=(member/members)*Math.PI*2+random()*.34, radius=distance+(random()-.5)*4;
      spikes.push({left:50+Math.cos(angle)*radius,top:50+Math.sin(angle)*radius,delay:ring*.095+random()*.045,duration:.42+random()*.1,size:14+random()*24,tilt:-18+random()*36});
    }
    remaining-=members;weightLeft-=weights[ring];
  }
  return <>
    <span className="ice-storm-aura"/><span className="ice-storm-cloud"/><span className="ice-storm-mist"/>
    {spikes.map((spike,index)=><span key={index} className="ice-storm-spike" style={{left:`${spike.left}%`,top:`${spike.top}%`,"--spike-delay":`${spike.delay}s`,"--spike-duration":`${spike.duration}s`,"--spike-size":`${spike.size}px`,"--spike-tilt":`${spike.tilt}deg`} as CSSProperties}/>) }
  </>;
}
/** Mount in the same coordinate space as the combat positions (world or canvas).
 * Animation is cosmetic only: it never schedules damage, costs, or cooldowns. */
export function SpellEffectLayer({ creatures }: { creatures: Creature[] }) {
  const creaturesRef = useRef(creatures); creaturesRef.current = creatures;
  const [effects, setEffects] = useState<ActiveAnimation[]>([]);
  useEffect(() => {
    let expiry:ReturnType<typeof gameClock.setInterval>|undefined;
    const stop=()=>{if(expiry!==undefined){gameClock.clearInterval(expiry);expiry=undefined;}};
    let live:ActiveAnimation[]=[];
    const sweep=()=>{const now=gameClock.now(),next=live.filter(effect=>now<effect.at+effect.durationMs+(effect.end?0:80));if(next.length!==live.length){live=next;setEffects(next);}if(!live.length)stop();};
    const unsubscribe = subscribeSpellAnimations(event => {
      if (!creaturesRef.current.includes(event.caster)) return;
      const definition = getEffectAnimation(event.animation.id);
      if (!definition || !Number.isFinite(event.radius) || event.radius <= 0) return;
      const requestedDuration = event.animation.durationMs ?? definition.durationMs;
      const durationMs = Math.max(80, Math.min(4000, Number.isFinite(requestedDuration) ? requestedDuration : 750));
      // Replace synchronously in the live store before publishing the next beam.
      // Other chains and unrelated effects keep their own bounded lifetime.
      if(event.replacementKey)live=live.filter(effect=>effect.replacementKey!==event.replacementKey);
      live=[...live.slice(-11),{...event,definition,durationMs,at:gameClock.now()}];setEffects(live);
      if(expiry===undefined)expiry=gameClock.setInterval(sweep,40);
    });
    return () => { unsubscribe(); stop(); };
  }, []);
  return <div className="spell-effect-layer" aria-hidden="true">{effects.map(effect => effect.end ? <div key={effect.id} className={`starter-lightning-beam ${effect.variant === "arc-lightning" ? "arc-lightning-beam" : ""}`} style={{left:effect.center.x,top:effect.center.y,width:Math.hypot(effect.end.x-effect.center.x,effect.end.y-effect.center.y),transform:`rotate(${Math.atan2(effect.end.y-effect.center.y,effect.end.x-effect.center.x)*180/Math.PI}deg)`,"--effect-duration":`${effect.durationMs}ms`} as CSSProperties}><span className="arc-lightning-core"/><span className="arc-lightning-fork arc-lightning-fork-one"/><span className="arc-lightning-fork arc-lightning-fork-two"/></div> : <div key={effect.id}
    className={`spell-animation spell-animation-${effect.definition.type} spell-animation-${effect.definition.id} ${effect.definition.id === "ice-storm" ? "spell-animation-ice-storm" : ""}`}
    style={{ left: effect.center.x, top: effect.center.y, width: effect.radius * 2, height: effect.radius * 2,
      "--effect-duration": `${effect.durationMs}ms`, "--effect-color": effect.definition.color } as CSSProperties}>
    {effect.definition.id === "ice-storm" ? <IceStormAnimation effect={effect}/> : <><span className="spell-animation-bloom"/><img className="spell-animation-image" src={effect.definition.asset} alt="" draggable={false}/><span className="spell-animation-rim"/></>}
  </div>)}</div>;
}
