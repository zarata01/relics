import type { RefObject } from "react";
import type { Creature } from "@/lib/creature";
import { canProjectileHit, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import { getCreaturePortraitRect, segmentPortraitHit } from "@/lib/creatureHitbox";
export type TestCombatActor = { creature: Creature; node: RefObject<HTMLDivElement | null> };
export function testActorNode(actors: readonly TestCombatActor[] | undefined, creature: Creature) { return actors?.find(a=>a.creature===creature)?.node.current; }
export function testActorCandidates(actors: readonly TestCombatActor[], frame: HTMLElement) {
 const f=frame.getBoundingClientRect();
 return actors.flatMap(({creature,node})=>{if(!node.current)return [];const r=getCreaturePortraitRect(node.current);return [{creature,point:{x:r.left+r.width/2-f.left,y:r.top+r.height/2-f.top}}];});
}
/** Swept contacts are nearest-first; a dodged actor cannot hide another dummy. */
export function testActorContacts(p: AutoAttackProjectile, actors: readonly TestCombatActor[], frame: HTMLElement, from:{x:number;y:number},to:{x:number;y:number}) {
 const f=frame.getBoundingClientRect();
 return actors.flatMap(({creature,node})=>{
  if(!node.current||!canProjectileHit(p,creature))return [];
  const r=getCreaturePortraitRect(node.current),point=segmentPortraitHit(from,to,{left:r.left-f.left,right:r.right-f.left,top:r.top-f.top,bottom:r.bottom-f.top});
  return point?[{creature,point,distance:Math.hypot(point.x-from.x,point.y-from.y)}]:[];
 }).sort((a,b)=>a.distance-b.distance);
}
