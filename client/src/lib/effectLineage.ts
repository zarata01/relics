import type { CastLineage } from "@/lib/structuredRelicTypes";
/** Counts are branch-local and immutable. Depth remains diagnostic, never a global cut-off. */
export const EFFECT_NODE_ACTIVATION_LIMIT = 3;
export function effectNodeId(ownerId:string,relicId:string,index:number|string){return JSON.stringify([ownerId,relicId,index]);}
export function canEnterEffectNode(parent:CastLineage|undefined,node:string){return (parent?.nodeVisits?.[node]??0)<EFFECT_NODE_ACTIVATION_LIMIT;}
export function enterEffectNode(parent:CastLineage|undefined,node:string,source:string,tag:string):CastLineage|undefined{
 if(!canEnterEffectNode(parent,node))return undefined;
 return {depth:(parent?.depth??0)+1,ancestors:[...(parent?.ancestors??[]),source],tags:[...(parent?.tags??[]),tag],
  nodeVisits:{...(parent?.nodeVisits??{}),[node]:(parent?.nodeVisits?.[node]??0)+1}};
}
export function copyLineage(parent?:CastLineage):CastLineage{return {depth:parent?.depth??0,ancestors:[...(parent?.ancestors??[])],tags:[...(parent?.tags??[])],nodeVisits:{...(parent?.nodeVisits??{})}};}
/** Pooling DoTs must not erase a branch's loop budget. Keep the highest visit count. */
export function mergeLineages(a:CastLineage,b?:CastLineage):CastLineage{
 const next=copyLineage(a);next.depth=Math.max(a.depth,b?.depth??0);next.ancestors=[...new Set([...a.ancestors,...(b?.ancestors??[])])];next.tags=[...new Set([...a.tags,...(b?.tags??[])])];
 for(const [key,value] of Object.entries(b?.nodeVisits??{}))next.nodeVisits![key]=Math.max(next.nodeVisits![key]??0,value);
 return next;
}
