/** Coalesced, same-turn observational storage. Durable game/reward writes do not
 * enter this queue. Explicit barriers flush before saving/settlement/navigation. */
const pending=new Map<string,()=>void>();
const producers=new Set<()=>void>();
let scheduled=false,flushing=false,listening=false;
export function registerDeferredPersistenceProducer(produce:()=>void){producers.add(produce);return()=>{producers.delete(produce);};}
export function flushDeferredPersistence(){
 if(flushing)return;
 flushing=true;let failed=false,firstError:unknown;
 try{
  for(const produce of producers)produce();
  for(const [key,write] of [...pending]){
   try{write();if(pending.get(key)===write)pending.delete(key);}
   catch(error){if(!failed){failed=true;firstError=error;}}
  }
 }finally{flushing=false;}
 if(failed)throw firstError;
}
function bestEffortFlush(){try{flushDeferredPersistence();}catch(error){console.warn("Deferred achievement storage failed; pending state retained for retry",error);}}
export function queueDeferredPersistence(key:string,write:()=>void){
 if(typeof window==="undefined")return;
 pending.set(key,write);
 if(!listening){
  listening=true;
  window.addEventListener("pagehide",bestEffortFlush);
  window.addEventListener("beforeunload",bestEffortFlush);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)bestEffortFlush();});
 }
 if(!scheduled&&!flushing){scheduled=true;queueMicrotask(()=>{scheduled=false;bestEffortFlush();});}
}
