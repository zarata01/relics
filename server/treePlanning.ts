/** Human-authored class design notes. Never loaded by combat or progression. */
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

type RecordMap = Record<string, Record<string, string>>;
type Plan = { version: 1; id: string; name: string; seed: "lifeweaver" | "generic"; revision: string; nodes: RecordMap; clusters: RecordMap };
const safeId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(v) && !["constructor","prototype"].includes(v);
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const virtualDefault = (): Plan => ({ version: 1, id: "lifeweaver", name: "Lifeweaver", seed: "lifeweaver", revision: "0", nodes: {}, clusters: {} });
const fields = (value: unknown, allowed: string[], limit: number): value is RecordMap => obj(value) && Object.keys(value).length <= limit && Object.entries(value).every(([key, item]) => /^[a-zA-Z0-9_-]{1,128}$/.test(key) && !["__proto__","constructor","prototype"].includes(key) && obj(item) && Object.entries(item).every(([field, text]) => allowed.includes(field) && typeof text === "string" && text.length <= 10000));
function valid(value: unknown): value is Plan {
  return obj(value) && value.version === 1 && safeId(value.id) && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 100 && (value.seed === "lifeweaver" || value.seed === "generic") && typeof value.revision === "string" && value.revision.length <= 100 && fields(value.nodes,["name","short","desc","type","meta","notes"],1000) && fields(value.clusters,["name","identity","notes"],20);
}
export function createTreePlanningRouter(options: { projectRoot: string }) {
  const router = express.Router();
  const base = path.resolve(process.env.TREE_PLANNER_DATA_DIR || path.join(process.env.DEVELOPER_AUTHORING_DATA_DIR || path.join(options.projectRoot,"data","developer-authoring"),"tree-plans"));
  let queue: Promise<void> = Promise.resolve();
  const run = (work: () => Promise<void>) => { queue = queue.then(work, work).catch(e => console.error("Tree planner request failed",e)); };
  const filename = (id: string) => path.join(base,`${id}.json`);
  async function read(id: string): Promise<Plan> {
    if (!safeId(id)) throw new Error("Invalid plan ID");
    try { const info = await fs.lstat(filename(id)); if (!info.isFile() || info.isSymbolicLink()) throw new Error("Plan must be a regular file"); const data: unknown = JSON.parse(await fs.readFile(filename(id),"utf8")); if (!valid(data) || data.id !== id) throw new Error("Plan file is invalid; restore a backup"); return data; }
    catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT" && id === "lifeweaver") return virtualDefault(); throw e; }
  }
  async function atomicSave(plan: Plan) {
    await fs.mkdir(base,{recursive:true}); const temporary = path.join(base,`.${plan.id}-${randomUUID()}.tmp`);
    try { await fs.writeFile(temporary, JSON.stringify(plan,null,2)+"\n",{flag:"wx",mode:0o600}); await fs.rename(temporary,filename(plan.id)); }
    finally { await fs.rm(temporary,{force:true}).catch(()=>{}); }
  }
  router.use((req,res,next)=>{ if(req.headers["sec-fetch-site"] === "cross-site") { res.status(403).json({error:"Cross-site requests are not allowed."}); return; } next(); });
  router.get("/",(_req,res)=>run(async()=>{try {
    await fs.mkdir(base,{recursive:true}); const entries=await fs.readdir(base,{withFileTypes:true}); const result: Array<{id:string;name:string}> = [{id:"lifeweaver",name:(await read("lifeweaver")).name}];
    for(const entry of entries) { if(!entry.isFile() || !entry.name.endsWith(".json")) continue; const id=entry.name.slice(0,-5); if(!safeId(id)||id==="lifeweaver")continue; try {const plan=await read(id);result.push({id,name:plan.name});}catch {result.push({id,name:`${id} (cannot load)`});} }
    res.json({plans:result});
  } catch(e) {res.status(503).json({error:`Cannot list plans: ${String(e)}`});} }));
  router.use(express.json({limit:"2mb",strict:true}));
  router.post("/",(req,res)=>run(async()=>{const name=typeof req.body?.name === "string" ? req.body.name.trim() : ""; if(!name || name.length>100){res.status(422).json({error:"Enter a class name of 1–100 characters."});return;}
    try {await fs.mkdir(base,{recursive:true}); const slug=name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,45); const id=slug && !/^(lifeweaver|con|prn|aux|nul|com[1-9]|lpt[1-9]|constructor|prototype)$/.test(slug) ? slug : `class-${randomUUID().slice(0,8)}`; const plan:Plan={version:1,id,name,seed:"generic",revision:randomUUID(),nodes:{},clusters:{}};
      try {await fs.writeFile(filename(id),JSON.stringify(plan,null,2)+"\n",{flag:"wx",mode:0o600});}catch(e){if((e as NodeJS.ErrnoException).code==="EEXIST"){res.status(409).json({error:"A plan with this class name already exists."});return;}throw e;} res.status(201).json(plan);
    } catch(e){res.status(500).json({error:`Could not create plan: ${String(e)}`});}
  }));
  router.get("/:id",(req,res)=>run(async()=>{try{res.json(await read(req.params.id));}catch(e){res.status((e as NodeJS.ErrnoException).code==="ENOENT"?404:503).json({error:`Cannot load plan: ${String(e)}`});}}));
  router.put("/:id",(req,res)=>run(async()=>{try{
    const id=req.params.id;if(!safeId(id)){res.status(422).json({error:"Invalid plan ID."});return;}
    const current=await read(id);if(req.body?.revision!==current.revision){res.status(409).json({error:"This plan changed on the server. Your edits remain open; copy them before reloading."});return;}
    const value=req.body?.plan; if(!valid(value)||value.id!==id||value.seed!==current.seed){res.status(422).json({error:"Invalid plan data. Check names, fields and length limits."});return;}
    const next:Plan={version:1,id,name:value.name.trim(),seed:current.seed,revision:randomUUID(),nodes:value.nodes,clusters:value.clusters};await atomicSave(next);res.json(next);
  }catch(e){res.status(500).json({error:`Could not save plan: ${String(e)}`});}}));
  return router;
}
