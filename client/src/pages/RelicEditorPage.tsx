import { normalizeRelicDefinition, isReadableRelic, createReadableRelicDraft } from "@shared/readableRelic.mjs";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { migrateRelicDefinition } from "@shared/relicDefinitionMigration";
import ErrorBoundary from "@/components/ErrorBoundary";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "wouter";
import { StructuredJsonEditor, type JsonValue } from "@/components/developer/StructuredJsonEditor";
import { getDeveloperMode } from "@/lib/gameStorage";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { getRelicMaxLevel, type Relic, type RelicEffect } from "@/lib/relicTypes";
import { validateRelicDefinition } from "@shared/relicEditorSchema";

type Entry={definition:Record<string,any>;baseline:Record<string,any>;overridden:boolean};
const pretty=(value:unknown)=>JSON.stringify(value,null,2);
function describeGroup(r:Record<string,any>){return r.type==="tree"?"body":r.type;}
function MechanicalPreview({definition,rank}:{definition:Record<string,any>;rank:number}){
 // Data passed here has been validated; printer warnings still show unsupported
 // runtime combinations rather than claiming the draft is guaranteed gameplay.
 const relic=normalizeRelicDefinition(definition) as Relic;
 return <><RelicStackingDisplay relic={relic} level={rank} inline/>{relic.effects.map((effect,index)=><RelicEffectDisplay key={`${index}-${pretty(effect)}`} effect={effect} level={rank} maxLevel={getRelicMaxLevel(relic)} rankMode="inline" showWarnings/>)}</>;
}
export default function RelicEditorPage(){
 const [,navigate]=useLocation();const params=useParams<{relicId?:string}>();
 const [entries,setEntries]=useState<Entry[]>([]);const [revision,setRevision]=useState("");
 const [selected,setSelected]=useState(params.relicId || "");const [draft,setDraft]=useState("");
 const [search,setSearch]=useState("");const [group,setGroup]=useState("all");const [tab,setTab]=useState("structured");
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 const [stackTemplateIndex,setStackTemplateIndex]=useState(0);
 const canonicalEntries=useMemo(()=>entries.map(item=>({...item,baseline:normalizeRelicDefinition(item.baseline)})),[entries]);
 const stackTemplates=canonicalEntries.flatMap(({baseline})=>(baseline.stacking??[]).map((track:Record<string,any>)=>({label:`${baseline.name} / ${track.stackNameOrID}`,track,sourceId:baseline.id,effects:(baseline.effects??[]).filter((e:Record<string,any>)=>["giveStatsBasedOnStack","modifyHealingBasedOnStack"].includes(e.act) && e.parameters?.stackId===track.completedStack?.id && (!e.parameters?.stackRelicId || e.parameters.stackRelicId===baseline.id))})));
 const [token,setToken]=useState("");const [rank,setRank]=useState(1);const [templateIndex,setTemplateIndex]=useState(0);
 const developerMode=getDeveloperMode();
 const entry=entries.find(r=>r.definition.id===selected);
 const dirty=!!entry && draft!==pretty(entry.definition);
 const parsed=useMemo(()=>{try{return {value:JSON.parse(draft) as Record<string,any>,syntax:""};}catch(error){return {value:null,syntax:String(error)};}},[draft]);
 const issues=useMemo(()=>parsed.value?validateRelicDefinition(parsed.value,entry?.baseline):[],[parsed.value,entry]);
 const ready=!!parsed.value && !issues.length;
 const readable=isReadableRelic(parsed.value);
 const canonical=useMemo(()=>{if(!ready)return null;try{return normalizeRelicDefinition(parsed.value) as Relic;}catch{return null;}},[parsed.value,ready]);
 const visible=entries.filter(({definition:r})=>(group==="all"||describeGroup(r)===group) && `${r.name} ${r.id} ${r.tags?.join(" ")}`.toLowerCase().includes(search.toLowerCase()));
 const templates=useMemo(()=>{
  const seen=new Set<string>();const out:Array<{label:string;effect:RelicEffect}>=[];
  for(const {baseline} of canonicalEntries)for(const effect of baseline.effects){
   const key=`${effect.trigger} / ${effect.act}${effect.mechanic?` / ${effect.mechanic.kind}`:""}${effect.spell?` / ${effect.spell.type}${effect.spell.aura?.periodicDamage?effect.spell.aura.persistent?" / intrinsic DoT + owner hit":" / timed DoT":""}`:""}`;
   if(!seen.has(key)){seen.add(key);out.push({label:`${key} — ${baseline.name}`,effect});}
  }
  return out.sort((a,b)=>a.label.localeCompare(b.label));
 },[canonicalEntries]);
 useEffect(()=>{
  if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
  window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
 },[dirty]);
 async function api(url:string,options:RequestInit={}){
  const response=await fetch(url,{...options,cache:"no-store",headers:{...(options.body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:`Bearer ${token}`}:{})}});
  let data:any;try{data=await response.json();}catch{throw new Error("Editor API unavailable. Start the Vite/Express server, not a static-only host.");}
  if(!response.ok)throw new Error([data.error,...(data.issues || []).map((i:{path:string;message:string})=>`${i.path}: ${i.message}`)].join("\n"));
  return data;
 }
 async function load(keepDraft=false){
  setBusy(true);setError("");try{
   const data=await api("/api/developer/relics");setEntries(data.definitions);setRevision(data.revision);
   const id=data.definitions.some((r:Entry)=>r.definition.id===selected)?selected:data.definitions[0]?.definition.id || "";
   setSelected(id);if(!keepDraft){setDraft(pretty(data.definitions.find((r:Entry)=>r.definition.id===id)?.definition || {}));setRank(1);}
   setMessage(keepDraft?"Server catalog reloaded. Your draft was preserved; review and save again.":"Loaded server definitions. No browser-local balance storage.");
  }catch(error){setError(String(error));}finally{setBusy(false);}
 }
 useEffect(()=>{if(developerMode)void load();},[]);
 function pick(next:Entry){
  if(dirty && !window.confirm("Discard unsaved draft and select another relic?"))return;
  setSelected(next.definition.id);setDraft(pretty(next.definition));setRank(1);setError("");setMessage("");
 }
 async function save(definition=parsed.value){
  if(!definition || !entry)return;setBusy(true);setError("");
  try{
   const data=await api(`/api/developer/relics/${encodeURIComponent(entry.definition.id)}`,{method:"PUT",body:JSON.stringify({revision,definition})});
   setRevision(data.revision);setEntries(current=>current.map(item=>item.definition.id===selected?{...item,definition:data.definition,overridden:data.overridden}:item));setDraft(pretty(data.definition));
   setMessage("Saved on the server. Reload and use a new run/reset Test Area for changed stats. Existing run stat snapshots are not rebased.");
  }catch(error){setError(String(error));}finally{setBusy(false);}
 }
 function patch(value:JsonValue){setDraft(pretty(value));setMessage("");}
 if(!developerMode)return <main className="relic-editor-startup"><h1>Developer mode is off</h1><p>Enable Developer mode in Main → Settings to edit relic data.</p><button onClick={()=>navigate("/main")}>Back to Main</button></main>;
 return <main className="relic-editor-shell">
  <header className="relic-editor-header"><div><p className="eyebrow">Developer / Server data</p><h1>Relic Workshop</h1><p>Balance every relic. Edit structured effects, spells and conditions.</p></div><button onClick={()=>{if(!dirty||window.confirm("Discard unsaved draft?"))navigate("/main");}}>Back to Main</button></header>
  <section className="relic-editor-connection"><label>Server access token <input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="Optional; remote server only"/></label><button disabled={busy} onClick={()=>{if(!dirty||window.confirm("Reload server data and preserve your draft?"))void load(dirty);}}>Reload server catalog</button><small>Local dev/preview: enabled. Production: explicitly enable the editor. Tokens stay in memory.</small></section>
  {error&&<div className="relic-editor-alert error" role="alert">{error}</div>}{message&&<div className="relic-editor-alert" role="status">{message}</div>}
  <div className="relic-editor-layout">
   <aside className="relic-editor-catalog"><label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, ID or tag"/></label><label>Relic group<select value={group} onChange={e=>setGroup(e.target.value)}>{["all","normal","body","soul","curse","test","buff"].map(g=><option key={g}>{g}</option>)}</select></label><p>{visible.length} definitions</p><div className="relic-editor-catalog-list">{visible.map(item=><button disabled={busy} key={item.definition.id} className={selected===item.definition.id?"selected":""} onClick={()=>pick(item)}><strong>{item.definition.name}</strong><small>{describeGroup(item.definition)} · {item.overridden?"server override":"bundled default"}</small></button>)}</div></aside>
   <fieldset disabled={busy} className="relic-editor-workspace">{entry?<>
    <div className="relic-editor-toolbar"><div><h2>{entry.definition.name}</h2><small>{selected} · {dirty?"Unsaved draft":"Up to date"}</small></div><button className="primary" disabled={busy||!ready||!dirty} onClick={()=>void save()}>{busy?"Working…":"Save to server"}</button></div>
    <div className="relic-editor-tabs"><button disabled={!ready || readable} onClick={()=>{try{patch(createReadableRelicDraft(parsed.value));setTab("json");setMessage("Readable draft created. Unsupported legacy blocks remain under advanced; review before saving.");}catch(error){setError(String(error));}}}>Use readable JSON</button><button disabled={!parsed.value || readable} onClick={()=>{patch(migrateRelicDefinition(parsed.value));setMessage("Legacy condition/source fields migrated in this draft. Review values and save to persist.");}}>Migrate legacy JSON</button><button disabled={readable} aria-pressed={tab==="structured"} onClick={()=>setTab("structured")}>Structured fields</button><button aria-pressed={tab==="json"} onClick={()=>setTab("json")}>Full JSON</button><button disabled={busy} onClick={()=>{if(window.confirm("Discard unsaved edits?"))setDraft(pretty(entry.definition));}}>Discard draft</button></div>
    {!readable&&<div className="relic-editor-template"><label>Add stack-track template<select value={stackTemplateIndex} onChange={e=>setStackTemplateIndex(Number(e.target.value))}>{stackTemplates.map((t,index)=><option key={t.label} value={index}>{t.label}</option>)}</select></label><button disabled={!parsed.value || !stackTemplates.length} onClick={()=>{
      const copy=JSON.parse(pretty(stackTemplates[Math.min(stackTemplateIndex,stackTemplates.length-1)].track));const tracks=parsed.value?.stacking??[];
      const ids=new Set(tracks.map((t:Record<string,any>)=>t.stackNameOrID));let id=copy.stackNameOrID,n=1;while(ids.has(id))id=`${copy.stackNameOrID}-copy-${n++}`;copy.stackNameOrID=id;
      const template=stackTemplates[Math.min(stackTemplateIndex,stackTemplates.length-1)];let effects=parsed.value?.effects??[];
      if(copy.completedStack){
        const bankIds=new Set(tracks.map((t:Record<string,any>)=>t.completedStack?.id));const original=copy.completedStack.id;let bank=original,i=1;while(bankIds.has(bank))bank=`${original}-copy-${i++}`;copy.completedStack.id=bank;
        const consumers=JSON.parse(pretty(template.effects)).map((e:Record<string,any>)=>{e.parameters.stackId=bank;delete e.parameters.stackRelicId;return e;});effects=[...effects,...consumers];
      }
      patch({...parsed.value,stacking:[...tracks,copy],effects} as JsonValue);
    }}>+ Stack track</button><small>Definitions only: counters live in run saves. Tune objective progress and completed banks separately. Named-stack templates include their consumer effects. Equal stack IDs intentionally share a creature pool; each contributor keeps its own cap. Local objective metadata controls windows, event limits, retained progress and resets.</small></div>}
    {!readable&&<div className="relic-editor-template"><label>Add effect template<select value={templateIndex} onChange={e=>setTemplateIndex(Number(e.target.value))}>{templates.map((t,index)=><option key={t.label} value={index}>{t.label}</option>)}</select></label><button disabled={!parsed.value || !Array.isArray(parsed.value.effects) || !templates.length} onClick={()=>patch({...parsed.value,effects:[...(parsed.value?.effects || []),JSON.parse(pretty(templates[templateIndex].effect))]} as JsonValue)}>+ Effect</button><small>Templates are copied from registered source relics. Tune all values before saving.</small></div>}
    {readable&&<p>Readable JSON v1: stats → spells → behaviors → objectives. Scalars are constant across ranks; arrays have one value per rank. The preview compiles this draft without replacing its source. See the project README for authoring guidance.</p>}
    {readable || tab==="json"?<label className="relic-editor-raw-label">{readable?"Readable relic source":"Entire relic definition"}<textarea spellCheck={false} value={draft} onChange={e=>{setDraft(e.target.value);setMessage("");}}/></label>:parsed.value?<StructuredJsonEditor value={parsed.value as JsonValue} onChange={patch}/>:<p>JSON is invalid. Fix it in the Full JSON tab.</p>}
    <div className="relic-editor-validation"><strong>{ready?"Structure validated":"Cannot save this draft"}</strong>{parsed.syntax&&<p>{parsed.syntax}</p>}{issues.slice(0,30).map((issue,index)=><p key={index}><code>{issue.path}</code> — {issue.message}</p>)}<small>Validation checks data shape, not game balance. Printer warnings below may flag ignored conditions or fields.</small></div>
    {!readable && parsed.value?.type==="tree"&&<button onClick={()=>patch({...parsed.value,levelValues:parsed.value?.effects?.[0]?.values || [0]} as JsonValue)}>Sync body display ranks from first effect</button>}
    {readable && canonical && <details><summary>Compiled engine JSON (read-only)</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{pretty(canonical)}</pre></details>}
    <div className="relic-editor-secondary"><button disabled={!ready} onClick={()=>{const blob=new Blob([draft+"\n"],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`${selected}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Export draft JSON</button><button disabled={busy} onClick={()=>{if(window.confirm("Remove this server override and restore the bundled default? Other relics are unchanged."))void save(entry.baseline);}}>Restore server default</button><button onClick={()=>{if(!dirty||window.confirm("Discard unsaved draft and reload game?"))window.location.reload();}}>Reload game / apply saved data</button></div>
   </>:<p>{busy?"Loading catalog…":"Connect to the server to choose a relic."}</p>}</fieldset>
   <aside className="relic-editor-preview"><h2>Mechanical preview</h2><p>Generated from the current draft—not its fantasy description.</p><label>Preview level<input type="number" min={1} max={canonical?getRelicMaxLevel(canonical):100} value={rank} onChange={e=>setRank(Math.max(1,Number(e.target.value)||1))}/></label>{ready?<ErrorBoundary key={draft}><MechanicalPreview definition={parsed.value!} rank={rank}/></ErrorBoundary>:<p>Fix validation errors to preview safely.</p>}<small>New engine behavior still needs a code handler and a description formatter. JSON alone cannot implement a new mechanic. For changed equipped stats, start a new run or reset Test Area; old run snapshots keep historical bonuses.</small></aside>
  </div>
 </main>;
}
