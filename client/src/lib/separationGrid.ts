import {ENEMY_MOVEMENT_CONFIG,type EnemyPoint} from "@/lib/enemyMovement";
type Neighbor={id:string;position:EnemyPoint};
/** Broad phase only. Original order, original point references, no neighbor cap.
 * The movement resolver still performs its exact radius test and pair math. */
export function createSeparationGrid(neighbors:Neighbor[]){
 const radius=ENEMY_MOVEMENT_CONFIG.separationRadius;
 const cells=new Map<string,number[]>(),unindexed:number[]=[];
 if(Number.isFinite(radius)&&radius>0)neighbors.forEach((n,i)=>{
  const {x,y}=n.position;if(!Number.isFinite(x)||!Number.isFinite(y)){unindexed.push(i);return;}
  const key=`${Math.floor(x/radius)}:${Math.floor(y/radius)}`;
  const bucket=cells.get(key);if(bucket)bucket.push(i);else cells.set(key,[i]);
 });
 return {near(point:EnemyPoint):Neighbor[]{
  if(!(radius>0)||!Number.isFinite(radius)||!Number.isFinite(point.x)||!Number.isFinite(point.y))return neighbors;
  const x=Math.floor(point.x/radius),y=Math.floor(point.y/radius),indices=[...unindexed],seen=new Set<string>();
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   const key=`${x+dx}:${y+dy}`;if(seen.has(key))continue;seen.add(key);
   const bucket=cells.get(key);if(bucket)indices.push(...bucket);
  }
  indices.sort((a,b)=>a-b);return indices.map(i=>neighbors[i]);
 }};
}
