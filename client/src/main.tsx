import { createRoot } from "react-dom/client";
import { useState } from "react";
import App from "./App";
import { loadServerRelicData } from "@/lib/relicDataBootstrap";
import "./index.css";
import "./relicEditor.css";
const root=createRoot(document.getElementById("root")!);
/** Failure is visible, but never requires a click before the game can start. */
function RelicDataNotice(){
 const [dismissed,setDismissed]=useState(false);
 if(dismissed)return null;
 return <aside className="relic-data-notice" aria-label="Server balance status" role="status">
  <strong>Using bundled relics</strong>
  <p>Server balance data is unavailable. Saved server edits are not active in this session.</p>
  <div><button onClick={()=>{
   if(window.confirm("Reload to retry server balances? Unsaved combat progress may be lost."))window.location.reload();
  }}>Reload / retry</button><button onClick={()=>setDismissed(true)}>Dismiss</button></div>
 </aside>;
}
async function boot(){
 root.render(<main className="relic-editor-startup"><h1>Loading relic data…</h1><p>Reading saved server balance definitions.</p></main>);
 try{
  await loadServerRelicData();root.render(<App/>);
 }catch(error){
  // Bootstrap validates the full response before mutating any definition, so
  // falling back cannot leave a partially overridden catalog. No disk data is
  // deleted, repaired or reset by this path. Retry is a page reload, NOT a live
  // override replay on equipped creatures.
  console.warn("Saved relic balances were not loaded; using bundled definitions",error);
  root.render(<><App/><RelicDataNotice/></>);
 }
}
void boot();
