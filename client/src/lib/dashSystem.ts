import {requestActionInterruption} from "@/lib/actionControl";
/** Creature-owned mobility: adapters own geometry; this module owns charges,
 * fixed-direction travel and temporary effective dodge. No hit packets or timers. */
import defaults from "@/config/dash.json";
import type {Creature} from "@/lib/creature";
import {isFrozen} from "@/lib/coldEffects";
import {gameClock} from "@/lib/gameClock";
import {playDashWhooshSound} from "@/lib/sounds";
type Point={x:number;y:number};
export type DashDefinition={id:string;name:string;charges:{maximum:number;rechargeSeconds:number;hasteScaling:boolean;moveSpeedBonusScaling:boolean};
 movement:{distanceMeters:number;durationSeconds:number};defense:{effectiveDodgeChance:number};visual:{asset:string;color:string}};
export type DashCombat={position:(c:Creature)=>Point|undefined;unitsPerMeter:number;move:(c:Creature,to:Point)=>Point;
 clipLine?:(from:Point,to:Point)=>Point;started?:(c:Creature)=>void;blocked?:(c:Creature)=>boolean};
export type DashMotion={from:Point;end:Point;direction:Point;startedAt:number;endsAt:number;durationMs:number;distance:number;visual:DashDefinition["visual"]};
type DashStartListener=(creature:Creature,motion:DashMotion)=>void;
type State={charges:number;capacity:number;progress:number;lastAt:number;motion?:DashMotion};
const profiles=new WeakMap<Creature,DashDefinition>(),contexts=new WeakMap<Creature,DashCombat>(),states=new WeakMap<Creature,State>();
const startListeners=new Set<DashStartListener>();
const finite=(v:unknown,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function getDashDefinition(c:Creature):DashDefinition{return profiles.get(c)??defaults as DashDefinition;}
/** Binding a profile never refills an existing bank. Defaults also work for
 * creatures made directly rather than from a template. */
export function bindDashDefinition(c:Creature,definition?:DashDefinition){if(definition)profiles.set(c,definition);else profiles.delete(c);}
export function dashCapacity(c:Creature){return clamp(Math.floor(finite(getDashDefinition(c).charges.maximum,1)+finite(c.stats.additionalDashCharges)),0,64);}
function state(c:Creature,now=gameClock.now()){
 let s=states.get(c);if(!s){const capacity=dashCapacity(c);s={capacity,charges:capacity,progress:0,lastAt:now};states.set(c,s);}
 const capacity=dashCapacity(c);if(capacity!==s.capacity){s.capacity=capacity;s.charges=Math.min(s.charges,capacity);if(s.charges>=capacity)s.progress=0;}
 return s;
}
export function bindDashCombat(c:Creature,context:DashCombat){contexts.set(c,context);state(c).lastAt=gameClock.now();return()=>{if(contexts.get(c)===context)contexts.delete(c);};}
export function stopDash(c:Creature){const s=states.get(c);if(s)s.motion=undefined;}
export function resetDash(c:Creature){states.delete(c);}
export function dashMotion(c:Creature){return states.get(c)?.motion;}
/** Cosmetic subscribers receive every successful dash at its source, rather
 * than trying to infer it from a short-lived movement state on a later frame. */
export function subscribeDashStarted(listener:DashStartListener){startListeners.add(listener);return()=>startListeners.delete(listener);}
export function isDashing(c:Creature){const m=dashMotion(c);return !!m&&c.isAlive()&&!isFrozen(c)&&gameClock.now()<m.endsAt;}
export function dashEffectiveDodgeChance(c:Creature){return isDashing(c)?clamp(finite(getDashDefinition(c).defense.effectiveDodgeChance),0,100):0;}
/** 5 s at baseline speed/zero Haste. Recovery points add, not multiply.
 * Current/base movement includes live flat/increased changes and Chill.
 * A zero-native-speed creature uses the shared default reference of 4. */
export function dashRecoveryRate(c:Creature){
 const p=getDashDefinition(c),base=Math.max(.01,finite(c.baseStats.moveSpeed,4)||4);
 const movement=p.charges.moveSpeedBonusScaling?(Math.max(0,finite(c.stats.moveSpeed))/base-1)*100:0;
 const haste=p.charges.hasteScaling?finite(c.stats.haste):0;
 return Math.max(.1,1+(haste+movement+finite(c.stats.increasedDashRecoveryRate))/100);
}
export function dashRechargeSeconds(c:Creature){return Math.max(.05,finite(getDashDefinition(c).charges.rechargeSeconds,5))/dashRecoveryRate(c);}
export function dashView(c:Creature){
 const s=state(c);return{charges:s.charges,capacity:s.capacity,progress:s.progress,remainingSeconds:s.charges<s.capacity?(1-s.progress)*dashRechargeSeconds(c):0,
  rechargeSeconds:dashRechargeSeconds(c),active:isDashing(c),definition:getDashDefinition(c)};
}
export function canStartDash(c:Creature,aim:Point){
 const ctx=contexts.get(c),from=ctx?.position(c),s=state(c);
 return !gameClock.isPaused()&&c.isAlive()&&!isFrozen(c)&&!s.motion&&s.charges>0&&!ctx?.blocked?.(c)&&!!ctx&&!!from
  &&[from.x,from.y,aim.x,aim.y,ctx.unitsPerMeter].every(Number.isFinite)&&ctx.unitsPerMeter>0&&Math.hypot(aim.x-from.x,aim.y-from.y)>1e-6;
}
/** A committed dash always aims along one snapshot ray and travels its maximum
 * range, clipped at solid terrain/arena edges; the mouse distance is not a cap. */
export function tryStartDash(c:Creature,aim:Point,now=gameClock.now()){
 if(!gameClock.isPaused())requestActionInterruption(c,"dash");
 advanceDash(c,now);
 if(!canStartDash(c,aim))return false;
 const ctx=contexts.get(c)!,from=ctx.position(c)!,p=getDashDefinition(c),s=state(c,now);
 const length=Math.hypot(aim.x-from.x,aim.y-from.y),direction={x:(aim.x-from.x)/length,y:(aim.y-from.y)/length};
 const range=Math.max(0,finite(p.movement.distanceMeters,4))*ctx.unitsPerMeter*Math.max(0,1+finite(c.stats.increasedDashDistance)/100);
 if(range<=.01)return false;
 const intended={x:from.x+direction.x*range,y:from.y+direction.y*range},end=ctx.clipLine?.(from,intended)??intended;
 const distance=Math.hypot(end.x-from.x,end.y-from.y);if(![end.x,end.y,distance].every(Number.isFinite)||distance<=.1)return false;
 const durationMs=Math.max(1,Math.max(.01,finite(p.movement.durationSeconds,.35))*1000/Math.max(.1,1+finite(c.stats.increasedDashSpeed)/100)*distance/range);
 ctx.started?.(c);s.charges-=1;s.lastAt=now;
 s.motion={from:{...from},end:{...end},direction,startedAt:now,endsAt:now+durationMs,durationMs,distance,visual:p.visual};
 if(c.kind==="player")playDashWhooshSound();
 for(const listener of startListeners)try{listener(c,s.motion);}catch{/* Cosmetic projection must not affect a committed dash. */}
 return true;
}
/** Called by the existing spatial simulation pulse, never by rendering.
 * Serial recharge keeps fractional progress when another charge is spent. */
export function advanceDash(c:Creature,now=gameClock.now()){
 const s=state(c,now),ctx=contexts.get(c);if(gameClock.isPaused()){s.lastAt=now;return;}
 const dt=Math.max(0,(now-s.lastAt)/1000);s.lastAt=now;
 if(!c.isAlive()){s.motion=undefined;return;}
 if(s.charges<s.capacity){s.progress+=dt/dashRechargeSeconds(c);while(s.progress>=1&&s.charges<s.capacity){s.progress-=1;s.charges+=1;}if(s.charges===s.capacity)s.progress=0;}
 const m=s.motion;if(!m)return;
 if(!ctx||isFrozen(c)){s.motion=undefined;return;}
 const t=clamp((now-m.startedAt)/m.durationMs,0,1),desired={x:m.from.x+(m.end.x-m.from.x)*t,y:m.from.y+(m.end.y-m.from.y)*t};
 const moved=ctx.move(c,desired);
 if(Math.hypot(moved.x-desired.x,moved.y-desired.y)>.1||t>=1)s.motion=undefined;
}
