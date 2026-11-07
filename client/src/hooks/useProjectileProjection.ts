import {useLayoutEffect,useRef,useState} from "react";
type Projection={x:number;y:number;angle:number;returning?:boolean;label?:string};
/** Presentation only: simulation callbacks still own time, contacts and expiry.
 * React mounts the wake once; travel never schedules a React frame update. */
export function useProjectileProjection(){
 const node=useRef<HTMLDivElement>(null),point=useRef<Projection|undefined>(undefined),shown=useRef(false);
 const [ready,setReady]=useState(false);
 const paint=()=>{const el=node.current,p=point.current;if(!el||!p)return;
  el.style.transform=`translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%) rotate(${p.angle}deg)`;
  el.style.visibility="visible";
  if(p.returning!==undefined)el.classList.toggle("projectile-returning",p.returning);
  if(p.label!==undefined&&el.getAttribute("aria-label")!==p.label)el.setAttribute("aria-label",p.label);
 };
 const project=(next:Projection)=>{point.current=next;paint();if(!shown.current){shown.current=true;setReady(true);}};
 // First valid point can precede the initial visible commit. Reapply on commit.
 useLayoutEffect(paint);
 return {node,ready,project};
}
