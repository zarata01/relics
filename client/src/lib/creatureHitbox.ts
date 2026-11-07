import targeting from "@/config/combatTargeting.json";
export function projectileNearMissPadding(){return targeting.nearMiss.enabled?Math.max(0,targeting.nearMiss.projectilePaddingWorldUnits):0;}
export function arcNearMissPadding(){return targeting.nearMiss.enabled?Math.max(0,targeting.nearMiss.arcExtraWorldUnits):0;}
export type Point={x:number;y:number};
export type PortraitBounds={left:number;right:number;top:number;bottom:number};
export function getCreaturePortraitRect(node:HTMLElement){return(node.querySelector<HTMLElement>(".combat-portrait-collider")??node.querySelector<HTMLImageElement>(".creature-svg-portrait")??node).getBoundingClientRect();}
/** Swept point versus the stable portrait frame (SVG fallback outside combat), not labels, bars or relics. An explicit configurable margin provides near-miss forgiveness. */
export function segmentPortraitHit(from:Point,to:Point,b:PortraitBounds,padding=projectileNearMissPadding()):Point|undefined{
  const margin=Number.isFinite(padding)?Math.max(0,padding):0;
  b={left:b.left-margin,right:b.right+margin,top:b.top-margin,bottom:b.bottom+margin};
  let low=0,high=1;
  for(const [a,d,min,max] of [[from.x,to.x-from.x,b.left,b.right],[from.y,to.y-from.y,b.top,b.bottom]]){
    if(Math.abs(d)<1e-9){if(a<min||a>max)return undefined;continue;}
    const t1=(min-a)/d,t2=(max-a)/d;low=Math.max(low,Math.min(t1,t2));high=Math.min(high,Math.max(t1,t2));
    if(low>high)return undefined;
  }
  return{x:from.x+(to.x-from.x)*low,y:from.y+(to.y-from.y)*low};
}
type RelativeBounds={left:number;right:number;top:number;bottom:number};
type CachedPortrait={collider:HTMLElement;bounds?:RelativeBounds;zoom:number;dirty:boolean;epoch:number;users:number;resize?:ResizeObserver;mutation?:MutationObserver;treeMutation?:MutationObserver;load:()=>void};
const portraits=new WeakMap<HTMLElement,CachedPortrait>();
let layoutEpoch=0,watchers=0;
const invalidateLayout=()=>{layoutEpoch++;};
function colliderFor(node:HTMLElement){return node.querySelector<HTMLElement>(".combat-portrait-collider")??node.querySelector<HTMLImageElement>(".creature-svg-portrait")??node;}
function measureRelative(node:HTMLElement,collider:HTMLElement,zoom:number):RelativeBounds{
 const outer=node.getBoundingClientRect(),image=collider.getBoundingClientRect();
 const x=(image.left+image.width/2-outer.left-outer.width/2)/zoom;
 const y=(image.top+image.height/2-outer.top-outer.height/2)/zoom;
 return {left:x-image.width/zoom/2,right:x+image.width/zoom/2,top:y-image.height/zoom/2,bottom:y+image.height/zoom/2};
}
/** Explicit mount/unmount ownership. Cache relative collider dimensions, never
 * moving world anchors. Recoil/afterimage children are not the measured body. */
export function observePortraitHitbox(node:HTMLElement){
 let entry=portraits.get(node);
 if(!entry){
  entry={collider:colliderFor(node),zoom:NaN,dirty:true,epoch:-1,users:0,load:()=>{}};
  const current=entry;
  const observeGeometry=()=>{
   current.mutation?.disconnect();
   current.mutation?.observe(node,{attributes:true,attributeFilter:["class"]});
   if(current.collider!==node)current.mutation?.observe(current.collider,{attributes:true,attributeFilter:["class","style"]});
  };
  const reconnect=()=>{const collider=colliderFor(node);if(collider===current.collider)return;
   if(current.collider!==node)current.resize?.unobserve(current.collider);
   current.collider=collider;if(collider!==node)current.resize?.observe(collider);
   current.dirty=true;observeGeometry();
  };
  if(typeof ResizeObserver!=="undefined"){
   current.resize=new ResizeObserver(()=>{current.dirty=true;});current.resize.observe(node);
   if(current.collider!==node)current.resize.observe(current.collider);
  }
  if(typeof MutationObserver!=="undefined"){
   // Do not observe moving outer styles or recoil/particle descendant styles.
   current.mutation=new MutationObserver(()=>{current.dirty=true;});observeGeometry();
   current.treeMutation=new MutationObserver(records=>{
    reconnect();if(records.some(record=>record.attributeName==="src"))current.dirty=true;
   });
   current.treeMutation.observe(node,{subtree:true,childList:true,attributes:true,attributeFilter:["src"]});
  }
  current.load=()=>{current.dirty=true;};node.addEventListener("load",current.load,true);
  portraits.set(node,current);
  if(watchers++===0&&typeof window!=="undefined"){window.addEventListener("resize",invalidateLayout);window.addEventListener("orientationchange",invalidateLayout);}
 }
 entry.users++;let released=false;
 return()=>{if(released)return;released=true;if(--entry!.users>0)return;
  entry!.resize?.disconnect();entry!.mutation?.disconnect();entry!.treeMutation?.disconnect();node.removeEventListener("load",entry!.load,true);portraits.delete(node);
  if(--watchers===0&&typeof window!=="undefined"){window.removeEventListener("resize",invalidateLayout);window.removeEventListener("orientationchange",invalidateLayout);}
 };
}
/** Explicit hook for geometry owners changing layout outside observed properties. */
export function invalidatePortraitHitbox(node:HTMLElement){const entry=portraits.get(node);if(entry)entry.dirty=true;}
export function seedPortraitHitbox(node:HTMLElement,anchor:Point,zoom:number){return getPortraitWorldBounds(node,anchor,zoom);}
export function getPortraitWorldBounds(node:HTMLElement|undefined|null,anchor:Point,zoom:number):PortraitBounds{
 if(!node)return{left:anchor.x-32,right:anchor.x+32,top:anchor.y-32,bottom:anchor.y+32};
 const entry=portraits.get(node);
 let relative:RelativeBounds;
 if(entry?.resize&&entry.mutation&&entry.treeMutation){
  // Check the geometry-bearing transform synchronously: MutationObserver delivery
  // can follow a same-turn body scale change. Camera/outer translation is ignored.
  const signature=`${entry.collider.style.transform}:${entry.collider.className}`;
  const previous=bodySignatures.get(node);
  if(signature!==previous){entry.dirty=true;bodySignatures.set(node,signature);}
  if(entry.dirty||entry.zoom!==zoom||entry.epoch!==layoutEpoch||!entry.bounds){
   relative=measureRelative(node,entry.collider,zoom);
   // Never retain display:none/zero-size mount geometry.
   if(relative.right>relative.left&&relative.bottom>relative.top){entry.bounds=relative;entry.dirty=false;entry.zoom=zoom;entry.epoch=layoutEpoch;}
  }else relative=entry.bounds;
 }else relative=measureRelative(node,colliderFor(node),zoom);
 return{left:anchor.x+relative.left,right:anchor.x+relative.right,top:anchor.y+relative.top,bottom:anchor.y+relative.bottom};
}
const bodySignatures=new WeakMap<HTMLElement,string>();
