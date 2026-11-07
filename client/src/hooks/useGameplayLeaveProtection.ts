import {flushDeferredPersistence} from "@/lib/deferredPersistence";
import {useEffect,useRef} from "react";
import {gameClock} from "@/lib/gameClock";
/** Native unload prompt is controlled by the browser; SPA navigation uses confirmation. */
export function useGameplayLeaveProtection(enabled:()=>boolean){
 const check=useRef(enabled);check.current=enabled;
 useEffect(()=>{
  let safeUrl=location.href,safeState=history.state,restoring=false;
  let unloadRelease:(()=>void)|undefined,unloadTimer:number|undefined;
  const approve=()=>{if(!check.current())return true;const release=gameClock.holdInteractionPause("leave-confirmation");try{return window.confirm("Leave this fight? The current room restarts from its entry checkpoint when you return.");}finally{release();}};
  const unload=(e:BeforeUnloadEvent)=>{if(check.current()){
   e.preventDefault();e.returnValue="";
   if(!unloadRelease)unloadRelease=gameClock.holdInteractionPause("browser-leave-warning");
   if(unloadTimer!==undefined)window.clearTimeout(unloadTimer);
   // Browser blocks this UI timer until its native question has been answered.
   unloadTimer=window.setTimeout(()=>{unloadRelease?.();unloadRelease=undefined;unloadTimer=undefined;},0);
  }};
  const persist=()=>{try{flushDeferredPersistence();return true;}catch(error){
   console.warn("Cannot leave combat before pending spell progress is saved",error);
   window.alert("Spell progress could not be saved. Check browser storage, then try leaving again.");return false;
  }};
  const push=history.pushState,replace=history.replaceState;
  const wrap=(original:History["pushState"]):History["pushState"]=>function(data,unused,url){
   const next=url==null?location.href:new URL(String(url),location.href).href;
   if(!restoring&&next!==location.href&&!approve())return;
   if(!persist())return;original.call(history,data,unused,url);safeUrl=location.href;safeState=history.state;
  };
  const wrappedPush=wrap(push),wrappedReplace=wrap(replace);history.pushState=wrappedPush;history.replaceState=wrappedReplace;
  const pop=(e:PopStateEvent)=>{
   if(location.href!==safeUrl&&(!approve()||!persist())){
    e.stopImmediatePropagation();restoring=true;try{push.call(history,safeState,"",safeUrl);}finally{restoring=false;}
   }else{safeUrl=location.href;safeState=history.state;}
  };
  window.addEventListener("beforeunload",unload);window.addEventListener("popstate",pop,true);
  return()=>{if(unloadTimer!==undefined)window.clearTimeout(unloadTimer);unloadRelease?.();window.removeEventListener("beforeunload",unload);window.removeEventListener("popstate",pop,true);if(history.pushState===wrappedPush)history.pushState=push;if(history.replaceState===wrappedReplace)history.replaceState=replace;};
 },[]);
}
