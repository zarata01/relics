import { getShrineCatalog, type GameplayShrineDefinition } from "@/lib/shrineSystem";
import type { ShrineDefinition } from "./types";

/** Compatibility view of canonical multi-stat definitions; gameplay uses all blessings. */
function legacyView(definition:GameplayShrineDefinition,level=1):ShrineDefinition {
  const first=definition.blessings[0];
  return {id:definition.id,name:definition.name,description:definition.description,level,tier:definition.tier,playstyle:definition.playstyle,tradeoffs:definition.tradeoffs,blessings:definition.blessings,monsters:[{creatureId:"goblin",count:Math.min(5,Math.max(2,1+level))}],reward:{type:"stat",stat:first.stat,amountByLevel:first.amountByLevel}};
}
export function getUniqueShrines():ShrineDefinition[] { return getShrineCatalog().map(definition=>legacyView(definition)); }
export function createCommonShrine(level=1):ShrineDefinition {
  const pool=getShrineCatalog();
  return legacyView(pool[Math.floor(Math.random()*pool.length)],level);
}
export function getShrineDefinition(id?:string,level=1):ShrineDefinition {
  const definition=getShrineCatalog().find(shrine=>shrine.id===id);
  return definition ? legacyView(definition,level) : createCommonShrine(level);
}
