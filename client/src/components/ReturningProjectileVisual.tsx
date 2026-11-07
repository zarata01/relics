import {useProjectileProjection} from "@/hooks/useProjectileProjection";
import {monsterProjectileSpeedMultiplier} from "@/lib/monsterBalance";
import { testActorNode, testActorCandidates, testActorContacts, type TestCombatActor } from "@/lib/testCombatActors";
import { ProjectileWake } from "@/components/ProjectileWake";
import {projectileAutoAimEnabled} from "@/lib/projectileHoming";
import { gameClock } from "@/lib/gameClock";
import {getCreaturePortraitRect,segmentPortraitHit} from "@/lib/creatureHitbox";
import {useEffect,useRef,type RefObject} from "react";
import type {Creature} from "@/lib/creature";
import {canProjectileHit,consumeProjectilePierce,projectileElementAsset,projectileElementClass,type AutoAttackProjectile} from "@/lib/autoAttackProjectile";
import {resolveSpellLaunchGeometry,rotateSpellAim} from "@/lib/spellVolley";
import {createProjectileJourney,stepProjectileJourney,projectilePhaseHit,turnProjectileJourney,type ProjectileJourney} from "@/lib/projectilePhases";
export function ReturningProjectileVisual({projectile:p,frameRef,enemyRef,playerRef,actors,onCollision,onExpire}:{
 actors?:readonly TestCombatActor[];
 projectile:AutoAttackProjectile;frameRef:RefObject<HTMLDivElement|null>;enemyRef:RefObject<HTMLDivElement|null>;playerRef:RefObject<HTMLDivElement|null>;
 onCollision:(p:AutoAttackProjectile,target:Creature,x:number,y:number)=>boolean;onExpire:(p:AutoAttackProjectile,x:number,y:number)=>void;
}){
 const callbacks=useRef({onCollision,onExpire});callbacks.current={onCollision,onExpire};
 const {node,ready,project:setPoint}=useProjectileProjection();
 useEffect(()=>{
  let raf=0,s:ProjectileJourney|undefined;let launch=gameClock.now()+(p.delivery?.delayMs??0)+(p.launchDelayMs??0);
  const loop=(now:number)=>{
   if(p.spellLifetime?.cancelled){callbacks.current.onExpire(p,0,0);return;}
   if(now<launch){raf=gameClock.requestAnimationFrame(loop);return;}
   const frame=frameRef.current,owner=testActorNode(actors,p.attacker)??(p.attacker.kind==="enemy"?enemyRef.current:playerRef.current),target=testActorNode(actors,p.target)??(p.target.kind==="enemy"?enemyRef.current:playerRef.current);
   if(!frame||!owner||!target||!p.attacker.isAlive()){callbacks.current.onExpire(p,0,0);return;}
   const fr=frame.getBoundingClientRect();const center=(node:HTMLElement)=>{const r=getCreaturePortraitRect(node);return{x:r.left+r.width/2-fr.left,y:r.top+r.height/2-fr.top};};
   const caster=center(owner),targetPoint=center(target);
   if(!s){
    let from=p.delivery?.origin==="aboveTarget"?{x:targetPoint.x,y:targetPoint.y-(p.delivery.height??280)}:p.castOrigin??caster;
    const geometry=resolveSpellLaunchGeometry(from,p.aimPoint??targetPoint,p.launchOrigin);from=geometry.from;
    const aim=rotateSpellAim(from,geometry.aim,p.scatterOffsetDegrees),dx=aim.x-from.x,dy=aim.y-from.y,len=Math.max(1,Math.hypot(dx,dy));
    const targeted=p.delivery?.flight==="targeted"||p.delivery?.origin==="aboveTarget";
    const to=targeted?(projectileAutoAimEnabled(p)?aim:targetPoint):{x:from.x+dx/len*p.speed*5,y:from.y+dy/len*p.speed*5};
    s=createProjectileJourney(p,from,to,now,targeted?Math.max(80,Math.hypot(to.x-from.x,to.y-from.y)/Math.max(1,p.speed*monsterProjectileSpeedMultiplier(p.attacker))*1000):5000/monsterProjectileSpeedMultiplier(p.attacker));
   }
   stepProjectileJourney(p,s,now,caster,actors?testActorCandidates(actors,frame):[{creature:p.target,point:targetPoint}]);
   const tr=getCreaturePortraitRect(target),contact=segmentPortraitHit(s.previous,s.point,{left:tr.left-fr.left,right:tr.right-fr.left,top:tr.top-fr.top,bottom:tr.bottom-fr.top});
   if(actors)for(const contact of testActorContacts(p,actors,frame,s.previous,s.point)) {
    const hit=projectilePhaseHit(p,s,contact.creature.id);
    if(hit&&callbacks.current.onCollision(hit,contact.creature,contact.point.x,contact.point.y)&&s.phase==="outward"){
      if(p.returnBehavior?.returnOnPierceExhausted&&consumeProjectilePierce(p))continue;
      s.point={...contact.point};turnProjectileJourney(p,s,now);break;
    }
   }
   if(!actors&&canProjectileHit(p,p.target)&&contact){
    const hit=projectilePhaseHit(p,s,p.target.id);
    if(hit&&callbacks.current.onCollision(hit,p.target,contact.x,contact.y)&&s.phase==="outward"){
      if(!(p.returnBehavior?.returnOnPierceExhausted&&consumeProjectilePierce(p))){s.point={...contact};turnProjectileJourney(p,s,now);}
    }
   }
   if(p.spellLifetime?.cancelled){callbacks.current.onExpire(p,s.point.x,s.point.y);return;}
   if(s.turnDue)turnProjectileJourney(p,s,now);
   setPoint({...s.point,angle:s.angle,returning:s.phase==="returning",label:`${p.spellName} ${s.phase==="returning"?"returning":"outward"}`});
   if(s.done){callbacks.current.onExpire(p,s.point.x,s.point.y);return;}
   raf=gameClock.requestAnimationFrame(loop);
  };raf=gameClock.requestAnimationFrame(loop);return()=>gameClock.cancelAnimationFrame(raf);
 },[p,frameRef,enemyRef,playerRef,actors]);
 return <div ref={node} className={`test-projectile ${ready?"test-projectile-ready":"test-projectile-hidden"} projectile-spell projectile-directional ${projectileElementClass(p)}`} style={{left:0,top:0,visibility:"hidden"}} aria-label={p.spellName}>{ready&&<ProjectileWake projectile={p}/>}<img src={projectileElementAsset(p)} alt="" draggable={false}/></div>;
}
