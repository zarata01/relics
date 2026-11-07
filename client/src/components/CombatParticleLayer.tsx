import {useEffect,useMemo,useRef} from "react";
import type {Creature} from "@/lib/creature";
import {subscribeCombatTelemetry} from "@/lib/combatTelemetry";
import {getHitElementStyle,getResolvedHitFeedback,hitFeedbackHash} from "@/lib/hitFeedback";
import {getCombatParticlesEnabled,subscribeCombatParticleSettings} from "@/lib/combatParticleSettings";
import {subscribeAuraEmbers,subscribeResourceParticles,subscribeSkillParticles} from "@/lib/combatParticleRequests";
import {gameClock} from "@/lib/gameClock";
import config from "@/config/roomCombat.json";
type Point={x:number;y:number};
const rules=config.particles;
const blood=["#ed263e","#a90d26","#ff5261","#710b20"];
/** One arena, one fixed pool, one demand-driven clock. No React frame state. */
export function CombatParticleLayer({creatures,position}:{creatures:Creature[];position:(c:Creature)=>Point|undefined}){
 const current=useRef({creatures,position});current.current={creatures,position};
 const root=useRef<HTMLDivElement>(null);
 const particles=useMemo(()=>Array.from({length:rules.capacity},(_,i)=><i key={i} hidden className="combat-pooled-particle"/>),[]);
 useEffect(()=>{
  const nodes=Array.from(root.current!.children) as HTMLElement[];
  const slots=nodes.map(()=>({active:false,priority:0,born:0,life:0,x:0,y:0,vx:0,vy:0,gravity:0,spin:0}));
  const active=new Set<number>();
  const lastHit=new WeakMap<Creature,number>(),lastResource=new WeakMap<Creature,number>(),lastEmber=new WeakMap<Creature,number>(),deaths=new WeakSet<Creature>();
  let frame:number|undefined,sequence=0;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const allowed=()=>getCombatParticlesEnabled()&&document.documentElement.dataset.combatEffects!=="reduced"&&(document.documentElement.dataset.combatEffects==="full"||!media.matches);
  const hide=(index:number)=>{slots[index].active=false;nodes[index].hidden=true;active.delete(index);};
  const clear=()=>{gameClock.cancelAnimationFrame(frame);frame=undefined;for(const index of active)nodes[index].hidden=true;active.clear();for(const slot of slots)slot.active=false;};
  const draw=(now:number)=>{
   frame=undefined;if(!allowed()){clear();return;}
   for(const index of active){
    const s=slots[index],age=now-s.born,p=age/s.life;
    if(p>=1){hide(index);continue;}
    const t=age/1000,node=nodes[index];
    node.style.transform=`translate3d(${s.x+s.vx*t}px,${s.y+s.vy*t+s.gravity*t*t}px,0) rotate(${s.spin*t}deg) scale(${1-p*.55})`;
    node.style.opacity=String(p<.6?1:(1-p)/.4);
   }
   if(active.size)frame=gameClock.requestAnimationFrame(draw);
  };
  const schedule=()=>{if(active.size&&frame===undefined)frame=gameClock.requestAnimationFrame(draw);};
  const allocate=(priority:number,now:number)=>{
   // Sixteen free slots reserved for deaths; under pressure reclaim weaker FX.
   if(priority===3||active.size<slots.length-rules.deathReserve){
    const free=slots.findIndex(s=>!s.active);if(free>=0)return free;
   }
   let candidate=-1;
   for(const index of active){const s=slots[index];if(now-s.born>=s.life)return index;
    if(s.priority<priority&&(candidate<0||s.priority<slots[candidate].priority||(s.priority===slots[candidate].priority&&s.born<slots[candidate].born)))candidate=index;}
   return candidate;
  };
  const burst=(point:Point,count:number,priority:number,colors:string[],seed:number)=>{
   if(!allowed()||!Number.isFinite(point.x)||!Number.isFinite(point.y))return;
   const now=gameClock.now();sequence++;
   for(let i=0;i<count;i++){
    const index=allocate(priority,now);if(index<0)break;
    const s=slots[index],node=nodes[index],angle=i/Math.max(1,count)*Math.PI*2+(seed%360)*Math.PI/180;
    const death=priority===3,ambient=priority===0;
    const speed=ambient?20:death?90+(seed+i*31)%100:65+(seed+i*19)%85;
    s.active=true;s.priority=priority;s.born=now;s.life=rules.lifeMinMs+(seed+i*37)%Math.max(1,rules.lifeMaxMs-rules.lifeMinMs+1);
    s.x=point.x;s.y=point.y;s.vx=Math.cos(angle)*speed;s.vy=ambient?-45:Math.sin(angle)*speed-(death?60:10);s.gravity=death?240:ambient?0:70;s.spin=(i%2?1:-1)*(100+i*27);
    const size=ambient?3:death?4+(i%4):3+(i%3);
    node.className=`combat-pooled-particle ${i%3===0?"particle-triangle":"particle-square"}`;
    node.style.width=node.style.height=`${size}px`;node.style.backgroundColor=colors[i%colors.length];
    node.style.transform=`translate3d(${point.x}px,${point.y}px,0)`;node.style.opacity="1";node.hidden=false;active.add(index);
   }
   schedule();
  };
  const stop=subscribeCombatTelemetry(event=>{
   if(!allowed()||gameClock.isPaused())return;
   if(event.type==="death"){
    const c=event.creature;if(c.team!=="enemies"||deaths.has(c)||!current.current.creatures.includes(c))return;
    deaths.add(c);const point=current.current.position(c);if(point)burst(point,rules.perDeath,3,blood,++sequence*73);return;
   }
   if(event.type!=="hit"||event.projectile.hitCategory==="damageOverTime"||event.result.status!=="hit"||event.result.context.data.spellCountered)return;
   const c=event.result.context.target;if(!current.current.creatures.includes(c))return;
   const loss=event.result.hpDamage+event.result.shieldDamage+event.result.manaSpent;
   if(loss<=0)return;
   const now=gameClock.now();if(now-(lastHit.get(c)??-Infinity)<rules.hitGapMs)return;
   lastHit.set(c,now); // Per target across all sources; later hits never defer damage.
   const point=current.current.position(c);if(!point)return;
   const feedback=getResolvedHitFeedback(event.projectile,event.result);
   const count=Math.min(rules.hitMax,rules.hitMin+Math.floor(feedback.intensity*(rules.hitMax-rules.hitMin)));
   burst(point,count,feedback.intensity>=.65?2:1,feedback.elements.map(e=>getHitElementStyle(e.element).color),hitFeedbackHash(`${event.projectile.id}:${++sequence}`));
   if(event.projectile.spellId==="dragon-breath")burst(point,11,2,["#fff0a1","#ff9a2f","#ea361d","#8d130d"],hitFeedbackHash(`dragon-impact:${event.projectile.id}:${++sequence}`));
   if(["yeti-avalanche","yeti-frostquake"].includes(event.projectile.spellId??""))burst(point,event.projectile.spellId==="yeti-frostquake"?10:7,2,["#efffff","#9deaff","#55bfea","#2267aa"],hitFeedbackHash(`yeti-impact:${event.projectile.id}:${++sequence}`));
  });
  const stopEmbers=subscribeAuraEmbers(event=>{
   if(!allowed()||gameClock.isPaused()||!event.owner.isAlive()||!current.current.creatures.includes(event.owner))return;
   const now=gameClock.now();if(now-(lastEmber.get(event.owner)??-Infinity)<rules.emberGapMs)return;
   lastEmber.set(event.owner,now);const angle=(++sequence*2.4)%(Math.PI*2);
   burst({x:event.center.x+Math.cos(angle)*event.radius*.85,y:event.center.y+Math.sin(angle)*event.radius*.85},1,0,["#ffae55"],sequence*29);
  });
  const stopResources=subscribeResourceParticles(event=>{
   if(!allowed()||gameClock.isPaused()||!event.owner.isAlive()||!current.current.creatures.includes(event.owner))return;
   const now=gameClock.now();if(now-(lastResource.get(event.owner)??-Infinity)<150)return;
   lastResource.set(event.owner,now);const point=current.current.position(event.owner);if(!point)return;
   const color=event.kind==="health"?"#72ed9b":event.kind==="mana-gain"?"#69caff":"#f4d576";
   burst(point,3,1,[color],++sequence*47);
  });
  const stopSkills=subscribeSkillParticles(event=>{
   if(!allowed()||gameClock.isPaused()||!event.owner.isAlive()||!current.current.creatures.includes(event.owner))return;
   const point=current.current.position(event.owner);if(!point)return;
   const breath=event.kind==="dragon-breath";
   const yeti=event.kind.startsWith("yeti-");
   const heavy=event.kind==="yeti-avalanche"||event.kind==="yeti-frostquake";
   burst(point,breath?11:heavy?13:yeti?8:8,2,breath?["#fff0a1","#ff9a2f","#ea361d","#8d130d"]:yeti?["#efffff","#a6edff","#58c7f2","#2266a5"]:["#ffd47c","#f56b32","#8f2117"],++sequence*61);
  });
  const settingsChanged=()=>{if(!allowed())clear();};
  const stopSettings=subscribeCombatParticleSettings(settingsChanged);
  media.addEventListener("change",settingsChanged);
  const observer=new MutationObserver(settingsChanged);observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-combat-effects"]});
  return()=>{stop();stopEmbers();stopResources();stopSkills();stopSettings();media.removeEventListener("change",settingsChanged);observer.disconnect();clear();};
 },[]);
 return <div ref={root} className="combat-particle-layer" aria-hidden="true">{particles}</div>;
}
