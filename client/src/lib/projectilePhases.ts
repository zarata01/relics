import {monsterProjectileSpeedMultiplier} from "@/lib/monsterBalance";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import { announceProjectileReturn } from "@/lib/structuredRelics";
import {createProjectileMotion,stepProjectileMotion,projectileTargetTrackingEnabled,type ProjectileMotion,type HomingCandidate} from "@/lib/projectileHoming";
type Point={x:number;y:number};
export type ProjectileJourney={phase:"outward"|"returning";from:Point;to:Point;point:Point;previous:Point;startAt:number;duration:number;speed:number;lastAt:number;hitIds:Set<string>;done:boolean;turnDue:boolean;angle:number;motion?:ProjectileMotion};
/** Delivery state is separate from projectile damage definitions. Both combat
 * adapters use the same phase, timing, targeting and per-phase hit rules. */
export function createProjectileJourney(p:AutoAttackProjectile,from:Point,to:Point,startAt:number,duration:number):ProjectileJourney {
  const limit=Math.max(80,(p.returnBehavior?.maxTravelSeconds ?? 1.2)*1000)/monsterProjectileSpeedMultiplier(p.attacker), d=Math.max(1,Math.min(duration,limit));
  const fraction=Math.min(1,d/Math.max(1,duration));
  return {phase:"outward",from:{...from},to:{x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction},point:{...from},previous:{...from},startAt,duration:d,speed:Math.hypot(to.x-from.x,to.y-from.y)/Math.max(1,duration)*1000,lastAt:startAt,hitIds:new Set(),done:false,turnDue:false,angle:Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI};
}
export function turnProjectileJourney(p:AutoAttackProjectile,s:ProjectileJourney,now:number) {
  if (p.spellLifetime?.cancelled || s.phase==="returning" || s.done) return;
  s.phase="returning";s.turnDue=false;s.from={...s.point};s.startAt=now;s.lastAt=now;
  announceProjectileReturn(p);
}
export function stepProjectileJourney(p:AutoAttackProjectile,s:ProjectileJourney,now:number,caster?:Point,candidates:readonly HomingCandidate[] = []) {
  s.previous={...s.point};
  if (s.done || now<s.startAt) return s;
  if (p.spellLifetime?.cancelled || !p.attacker.isAlive() || !caster) {s.done=true;return s;}
  if (s.phase==="outward") {
    const t=Math.min(1,(now-s.startAt)/s.duration);
    if (s.motion || projectileTargetTrackingEnabled(p)) {
      s.motion ??= createProjectileMotion(s.point,{x:s.point.x+Math.cos(s.angle*Math.PI/180),y:s.point.y+Math.sin(s.angle*Math.PI/180)},s.lastAt);
      stepProjectileMotion(p,s.motion,Math.min(now,s.startAt+s.duration),s.speed,candidates);
      s.previous={...s.motion.previous};s.point={...s.motion.point};s.angle=s.motion.angle*180/Math.PI;
    } else s.point={x:s.from.x+(s.to.x-s.from.x)*t,y:s.from.y+(s.to.y-s.from.y)*t};
    s.lastAt=now;
    // At the maximum travel distance, begin the one permitted return.
    if (t>=1) s.turnDue=true;
  } else {
    const dx=caster.x-s.point.x,dy=caster.y-s.point.y,len=Math.hypot(dx,dy);
    const travel=Math.max(1,s.speed)*Math.max(0,now-s.lastAt)/1000;s.lastAt=now;
    s.angle=Math.atan2(dy,dx)*180/Math.PI;
    if (len<=Math.max(10,travel)) {s.point={...caster};s.done=true;}
    else s.point={x:s.point.x+dx/len*travel,y:s.point.y+dy/len*travel};
    // A moving owner cannot keep an orphaned projectile alive indefinitely.
    if (now-s.startAt>10000/monsterProjectileSpeedMultiplier(p.attacker)) s.done=true;
  }
  return s;
}
export function projectilePhaseHit(p:AutoAttackProjectile,s:ProjectileJourney,targetId:string) {
  if (p.spellLifetime?.cancelled) { s.done=true; return undefined; }
  const key=`${s.phase}:${targetId}`;if(s.hitIds.has(key))return undefined;s.hitIds.add(key);
  const factor=s.phase==="returning" ? Math.max(0,p.returnBehavior?.damagePercent ?? 0)/100 : 1;
  const damages=p.damages.map(d=>({...d,amount:d.amount*factor}));
  return {...p,id:`${p.id}:${s.phase}:${targetId}`,phase:s.phase,damages,totalDamage:damages.reduce((sum,d)=>sum+d.amount,0)};
}
