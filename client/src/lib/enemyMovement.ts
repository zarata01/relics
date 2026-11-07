import {MONSTER_BALANCE} from "@/lib/monsterBalance";
import config from "@/config/enemyMovement.json";
export type EnemyPoint = { x:number; y:number };
export type EnemyMovementProfile = "standard" | "boss";
export const ENEMY_MOVEMENT_CONFIG = config;
export function getEnemyCombatRanges(profile: EnemyMovementProfile = "standard") {
  return config.profiles[profile];
}
export function enemyMovementSpeed(moveSpeed:number) {
  return Number.isFinite(moveSpeed)?Math.min(config.maxUnitsPerSecond*MONSTER_BALANCE.nativeMovementMultiplier,Math.max(0,moveSpeed)*config.unitsPerMoveSpeed):0;
}
function pairDirection(id:string, other:string) {
  const pair=id<other ? `${id}:${other}` : `${other}:${id}`;
  let hash=2166136261; for(const char of pair)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  const angle=(hash>>>0)/4294967296*Math.PI*2,sign=id<other?1:-1;
  return {x:Math.cos(angle)*sign,y:Math.sin(angle)*sign};
}
/** Direct pursuit + soft separation. No pathfinding, orbiting or species-specific attacks. */
export function stepEnemyMovement(input: {
  id:string; position:EnemyPoint; target:EnemyPoint; moveSpeed:number; dt:number;
  width:number; height:number; padding:number; profile?:EnemyMovementProfile;
  neighbors?:Array<{id:string;position:EnemyPoint}>;
  stopDistanceOverride?:number;
}): EnemyPoint {
  const {position,target}=input;
  if(![position.x,position.y,target.x,target.y,input.width,input.height].every(Number.isFinite))return position;
  const dt=Number.isFinite(input.dt)?Math.max(0,Math.min(.05,input.dt)):0;
  const speed=enemyMovementSpeed(input.moveSpeed);
  const step=speed*dt;if(step<=0)return position;
  const dx=target.x-position.x,dy=target.y-position.y,distance=Math.hypot(dx,dy);
  const stop=input.stopDistanceOverride===undefined?getEnemyCombatRanges(input.profile).stopDistance:Math.max(0,input.stopDistanceOverride);
  const chase=distance>stop ? Math.min(1,(distance-stop)/step) : 0;
  let x=distance>0?dx/distance*chase:0,y=distance>0?dy/distance*chase:0;
  for(const neighbor of input.neighbors??[]) {
    if(neighbor.id===input.id)continue;
    const nx=position.x-neighbor.position.x,ny=position.y-neighbor.position.y,d=Math.hypot(nx,ny);
    if(d>=config.separationRadius)continue;
    const direction=d>.001?{x:nx/d,y:ny/d}:pairDirection(input.id,neighbor.id);
    const strength=(1-d/config.separationRadius)*config.separationWeight;
    x+=direction.x*strength;y+=direction.y*strength;
  }
  const length=Math.hypot(x,y);if(length<.001)return position;
  const divisor=Math.max(1,length);
  const pad=Math.max(0,Math.min(input.padding,input.width/2,input.height/2));
  return {x:Math.max(pad,Math.min(input.width-pad,position.x+x/divisor*step)),
    y:Math.max(pad,Math.min(input.height-pad,position.y+y/divisor*step))};
}
