import retiredStackingRelics from "../shared/retiredStackingRelics.json";
import { CURRENT_RELIC_DATA_VERSION, migrateRelicDefinition } from "../shared/relicDefinitionMigration";
import express, { type Request } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import defaults from "../shared/relicCatalogDefaults.json";
import authoredDefaults from "../shared/relicAuthoringDefaults.json";
import { validateRelicDefinition } from "../shared/relicEditorSchema";

type Definition = Record<string, any>;
type Store = {version:typeof CURRENT_RELIC_DATA_VERSION; revision:string; updatedAt:string|null; overrides:Record<string,Definition>};
type StoredFile=Omit<Store,"version"> & {version:1|2};
const authored = new Map<string, Definition>((authoredDefaults as Definition[]).map(item=>[item.id,item]));
const bases = new Map<string, Definition>((defaults as Definition[]).map(item=>[item.id,authored.get(item.id) ?? item]));
const empty = ():Store=>({version:CURRENT_RELIC_DATA_VERSION,revision:"0",updatedAt:null,overrides:{}});
const hash = (value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
/** Shared by Vite dev/preview and the built Express server. No client paths accepted. */
export function createRelicDataRouter(options:{projectRoot:string;enabled?:boolean}) {
 const router=express.Router();
 const dir=path.resolve(process.env.RELIC_DATA_DIR || path.join(options.projectRoot,"data","relics"));
 const filename=path.join(dir,"overrides.json");
 let writes:Promise<unknown>=Promise.resolve();
 async function load():Promise<Store>{
  let raw:string;try{raw=await fs.readFile(filename,"utf8");}catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return empty();throw error;}
  const store=JSON.parse(raw) as StoredFile;
  if(![1,CURRENT_RELIC_DATA_VERSION].includes(store.version) || typeof store.revision!=="string" || !store.overrides || typeof store.overrides!=="object" || Array.isArray(store.overrides))throw new Error("Invalid relic override store");
  const overrides:Record<string,Definition>={};
  for(const [id,definition] of Object.entries(store.overrides)){
   const canonical=store.version===1?migrateRelicDefinition(definition):definition;
   if(!bases.has(id) && retiredStackingRelics.includes(id)){console.warn(`Retired stacking override ignored without deleting its file: ${id}`);continue;}
   if(!bases.has(id) || validateRelicDefinition(canonical,bases.get(id)).length)throw new Error(`Invalid stored override: ${id}. Restore a backup or migrate it.`);
   overrides[id]=canonical;
  }
  if(store.version===1){
   // All read/save jobs share the same queue, so a first-read migration cannot
   // race a developer save. Validate every override BEFORE any disk replacement.
   const next:Store={version:CURRENT_RELIC_DATA_VERSION,revision:randomUUID(),updatedAt:new Date().toISOString(),overrides};
   await persist(store,next);console.info("Relic balance data migrated from v1 to v2 (backup retained)");return next;
  }
  return {...store,version:CURRENT_RELIC_DATA_VERSION,overrides};
 }
 async function persist(previous:StoredFile,next:Store){
  await fs.mkdir(dir,{recursive:true});
  const temp=path.join(dir,`.${randomUUID()}.tmp`);
 try{
   await fs.writeFile(temp,JSON.stringify(next,null,2)+"\n",{flag:"wx",mode:0o600});
   const file=await fs.open(temp,"r");try{
    // Some Windows file-system providers reject fsync with EPERM even after a
    // successful write. The rename below is still atomic, so accept that
    // platform limitation while preserving fsync failures everywhere else.
    try{await file.sync();}catch(error){
     const code=(error as NodeJS.ErrnoException).code;
     if(process.platform!=="win32" || code!=="EPERM")throw error;
     console.warn("Relic editor save continuing without fsync: Windows rejected the sync request");
    }
   }finally{await file.close();}
   if(previous.revision!=="0" || previous.version===1){
    const backups=path.join(dir,"backups");await fs.mkdir(backups,{recursive:true});
    // Preserve the exact original file, including ignored retired definitions.
    // The loaded in-memory store is filtered and is not a faithful backup.
    const original=await fs.readFile(filename,"utf8").catch((error:NodeJS.ErrnoException)=>{if(error.code==="ENOENT")return JSON.stringify(previous,null,2)+"\n";throw error;});
    await fs.writeFile(path.join(backups,`${Date.now()}-${previous.revision.replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,16)}.json`),original,{flag:"wx",mode:0o600});
   }
   await fs.rename(temp,filename);
  }finally{await fs.unlink(temp).catch(()=>{});}
 }
 const enabled=options.enabled ?? process.env.RELIC_EDITOR_ENABLED === "1";
 const token=process.env.RELIC_EDITOR_TOKEN;
 const local=(req:Request)=>["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");
 function authorized(req:Request){
  if(!enabled)return false;
  if(token){
   const presented=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || "";
   const a=Buffer.from(presented),b=Buffer.from(token);
   return a.length===b.length && timingSafeEqual(a,b);
  }
  // Do not mistake a local reverse proxy for a local human. Proxied/remote
  // deployments must use a token; forwarded headers never grant privileges.
  const host=(req.headers.host || "").replace(/:\d+$/, "");
  return local(req) && ["localhost","127.0.0.1","[::1]"].includes(host) && !req.headers["x-forwarded-for"] && !req.headers["forwarded"];
 }
 // Public read-only runtime overlay; no filesystem paths, token, or editor metadata.
 router.get("/relic-data",(_req,res)=>{
  res.setHeader("Cache-Control","no-store");
  const job=async()=>{
   try{const store=await load();res.json({revision:store.revision,overrides:store.overrides});}
   catch(error){console.error("Relic data read failed",error);res.status(503).json({error:"Saved relic balances could not be loaded. The game can use bundled definitions; repair the store to use saved overrides."});}
  };
  writes=writes.then(job,job);
 });
 router.use("/developer/relics",(req,res,next)=>{
  if(!authorized(req)){res.status(403).json({error:"Editor disabled or access denied. Local dev/preview is enabled by default; production requires RELIC_EDITOR_ENABLED=1. Remote access requires RELIC_EDITOR_TOKEN."});return;}
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){res.status(403).json({error:"Cross-origin editor requests are denied"});return;}}catch{res.status(403).json({error:"Invalid origin"});return;}}
  if(req.headers["sec-fetch-site"] === "cross-site"){res.status(403).json({error:"Cross-site editor requests are denied"});return;}
  res.setHeader("Cache-Control","no-store");next();
 });
 router.get("/developer/relics",(_req,res)=>{
  const job=async()=>{
   try{const store=await load();res.json({revision:store.revision,updatedAt:store.updatedAt,definitions:[...bases.values()].map(base=>({definition:store.overrides[base.id] || base,baseline:base,overridden:!!store.overrides[base.id]}))});}
   catch(error){console.error("Relic editor catalog read failed",error);res.status(503).json({error:"Cannot read relic data; check server logs and restore a backup."});}
  };
  writes=writes.then(job,job);
 });
 router.use("/developer/relics",express.json({limit:"2mb",strict:true}));
 router.put("/developer/relics/:id",(req,res)=>{
  if(!req.is("application/json")){res.status(415).json({error:"Use application/json"});return;}
  const job=async()=>{
   const baseline=bases.get(req.params.id);
   if(!baseline){res.status(404).json({error:"Unknown registered relic"});return;}
   const issues=validateRelicDefinition(req.body?.definition,baseline);
   if(issues.length){res.status(422).json({error:"Definition validation failed",issues});return;}
   try{
    const previous=await load();
    if(req.body?.revision!==previous.revision){res.status(409).json({error:"Server data changed. Reload the server catalog before saving; your draft has not been discarded."});return;}
    const definition=req.body.definition as Definition;
    const overrides={...previous.overrides};
    if(hash(definition)===hash(baseline))delete overrides[baseline.id];else overrides[baseline.id]=definition;
    const next:Store={version:CURRENT_RELIC_DATA_VERSION,revision:randomUUID(),updatedAt:new Date().toISOString(),overrides};
    await persist(previous,next);res.json({revision:next.revision,updatedAt:next.updatedAt,definition,overridden:!!overrides[baseline.id]});
   }catch(error){console.error("Relic editor save failed",error);res.status(500).json({error:"Server save failed; no success was confirmed. Check disk permissions and reload the catalog."});}
  };
  writes=writes.then(job,job);
 });
 router.use((error:unknown,_req:Request,res:express.Response,_next:express.NextFunction)=>{
  const status=(error as {status?:number}).status;res.status(status===413?413:400).json({error:status===413?"Payload exceeds 2 MB":"Invalid JSON request"});
 });
 return router;
}
