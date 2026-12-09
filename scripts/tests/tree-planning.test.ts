import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createDeveloperAuthoringRouter } from "../../server/developerAuthoring";

test("tree plans isolate generic classes, save edits, reject stale saves and preserve defaults", async () => {
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"relic-tree-plan-"));
 const oldDir=process.env.TREE_PLANNER_DATA_DIR, oldToken=process.env.RELIC_EDITOR_TOKEN;
 process.env.TREE_PLANNER_DATA_DIR=path.join(root,"plans"); delete process.env.RELIC_EDITOR_TOKEN;
 const app=express();app.use("/api",createDeveloperAuthoringRouter({projectRoot:root,enabled:true}));
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));
 const address=server.address();if(!address||typeof address==="string")throw new Error("No test address");
 const base=`http://127.0.0.1:${address.port}/api/developer/tree-plans`;
 const send=(url:string,method:string,body:unknown)=>fetch(base+url,{method,headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 try {
  const first=await (await fetch(base+"/lifeweaver")).json();assert.equal(first.seed,"lifeweaver");assert.equal(first.revision,"0");assert.deepEqual(first.nodes,{});
  const createdResponse=await send("","POST",{name:"Fire Mage"});assert.equal(createdResponse.status,201);const created=await createdResponse.json();assert.equal(created.seed,"generic");
  const plan={...created,nodes:{VFa:{name:"Burning edge",short:"A damage idea",desc:"To be designed.",notes:"Test interactions later."}},clusters:{VF:{name:"Offense",identity:"Damage ideas",notes:"Plan more options"}}};
  const savedResponse=await send(`/${created.id}`,"PUT",{revision:created.revision,plan});assert.equal(savedResponse.status,200);const saved=await savedResponse.json();
  assert.notEqual(saved.revision,created.revision);assert.equal((await send(`/${created.id}`,"PUT",{revision:created.revision,plan})).status,409);
  const loaded=await (await fetch(`${base}/${created.id}`)).json();assert.deepEqual(loaded,saved);
  const disk=JSON.parse(await fs.readFile(path.join(root,"plans",`${created.id}.json`),"utf8"));assert.equal(disk.nodes.VFa.notes,"Test interactions later.");
  const pristine=await (await fetch(base+"/lifeweaver")).json();assert.deepEqual(pristine,first);
  const altered={...saved,seed:"lifeweaver"};assert.equal((await send(`/${saved.id}`,"PUT",{revision:saved.revision,plan:altered})).status,422);
  assert.equal((await send("","POST",{name:"Fire Mage"})).status,409);
  assert.equal((await fetch(base,{headers:{"sec-fetch-site":"cross-site"}})).status,403);
  const life={...first,nodes:{core0:{name:"Revised Vital Seed"}}};assert.equal((await send("/lifeweaver","PUT",{revision:"0",plan:life})).status,200);
  const lifeReload=await (await fetch(base+"/lifeweaver")).json();assert.equal(lifeReload.nodes.core0.name,"Revised Vital Seed");
 } finally {await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));if(oldDir===undefined)delete process.env.TREE_PLANNER_DATA_DIR;else process.env.TREE_PLANNER_DATA_DIR=oldDir;if(oldToken===undefined)delete process.env.RELIC_EDITOR_TOKEN;else process.env.RELIC_EDITOR_TOKEN=oldToken;await fs.rm(root,{recursive:true,force:true});}
});
