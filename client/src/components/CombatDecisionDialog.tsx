import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
/** Portal stays interactive while the gameplay root is inert. Owns keyboard focus. */
export function CombatDecisionDialog({titleId,children,onEscape,className="",bufferMs=0}:{titleId:string;children:ReactNode;onEscape?:()=>void;className?:string;bufferMs?:number}){
 const deadline=useRef(performance.now()+bufferMs);
 const [ready,setReady]=useState(bufferMs<=0);
 useLayoutEffect(()=>{const timer=window.setTimeout(()=>setReady(true),Math.max(0,deadline.current-performance.now()));return()=>window.clearTimeout(timer);},[]);
 const blocked=()=>performance.now()<deadline.current;
 const card=useRef<HTMLDivElement>(null),escape=useRef(onEscape);escape.current=onEscape;
 useLayoutEffect(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const focusables=()=>Array.from(card.current?.querySelectorAll<HTMLElement>('button:enabled,a[href],input:enabled,[tabindex="0"]')??[]);
  (focusables()[0]??card.current)?.focus();
  const key=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();if(!blocked())escape.current?.();return;}
   if(e.key!=="Tab")return;
   const list=focusables(),first=list[0]??card.current,last=list.at(-1)??card.current;
   if(!list.length){e.preventDefault();card.current?.focus();}
   else if(e.shiftKey && (document.activeElement===first||document.activeElement===card.current)){e.preventDefault();last?.focus();}
   else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
  };
  const containFocus=(e:FocusEvent)=>{if(e.target instanceof Node&&!card.current?.contains(e.target))(focusables()[0]??card.current)?.focus();};
  document.addEventListener("focusin",containFocus,true);
  document.addEventListener("keydown",key,true);
  return()=>{document.removeEventListener("focusin",containFocus,true);document.removeEventListener("keydown",key,true);if(previous?.isConnected&&!previous.closest("[inert]"))previous.focus();};
 },[]);
 return createPortal(<div className={`combat-decision-backdrop ${className}`} onContextMenuCapture={e=>{e.preventDefault();e.stopPropagation();}} onDragStartCapture={e=>{e.preventDefault();e.stopPropagation();}}><div ref={card} className="combat-decision-card" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClickCapture={e=>{if(blocked()){e.preventDefault();e.stopPropagation();}}} onKeyDownCapture={e=>{if(blocked()&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopPropagation();}}}><fieldset className="combat-decision-buffer" disabled={!ready}>{children}</fieldset>{!ready&&<p role="status" className="decision-buffer-notice">Ready in one second…</p>}</div></div>,document.body);
}
