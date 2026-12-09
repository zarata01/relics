import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createDeveloperAuthoringRouter } from "../../server/developerAuthoring";

test("class trees save separate relics, reject cycles and stale saves, and persist", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "soul-tree-test-"));
  const previous = process.env.DEVELOPER_SOUL_TREE_DIR, previousToken = process.env.RELIC_EDITOR_TOKEN;
  process.env.DEVELOPER_SOUL_TREE_DIR = path.join(root, "classes"); delete process.env.RELIC_EDITOR_TOKEN;
  await fs.mkdir(path.join(root, "client", "public", "relics"), { recursive: true });
  await fs.writeFile(path.join(root, "client", "public", "relics", "soul-healer-vitality.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
  const app = express(); app.use("/api", createDeveloperAuthoringRouter({ projectRoot: root, enabled: true }));
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); if (!address || typeof address === "string") throw new Error("No test address");
  const base = `http://127.0.0.1:${address.port}/api/developer/soul-trees`;
  const send = (url: string, method: string, body: unknown) => fetch(base + url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    const createdResponse = await send("", "POST", { name: "Healer" }); assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json(); const id = created.tree.classId, start = created.tree.rootId;
    assert.equal(created.tree.nodes.length, 1); assert.equal(created.tree.nodes[0].x, 0); assert.equal(created.tree.nodes[0].y, 0);
    assert.deepEqual(created.relics[start].effects, []);
    assert.equal(created.relics[start].image, "/relics/soul-healer-vitality.svg");
    const iconList = await (await fetch(`${base}/icons`)).json();
    assert.deepEqual(iconList.icons, ["/relics/soul-healer-vitality.svg"]);
    const newId = "soul-healer-new", draft = { ...created.relics[start], id: newId, name: "Vitality", description: "A draft" };
    const tree = { ...created.tree, nodes: [...created.tree.nodes, { id: newId, x: 120, y: 55 }], links: [{ from: start, to: newId }] };
    const relics = { ...created.relics, [newId]: draft }; const body = { revision: created.tree.revision, tree, relics };
    const savedResponse = await send(`/${id}`, "PUT", body); assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json(); assert.notEqual(saved.tree.revision, created.tree.revision);
    assert.equal((await send(`/${id}`, "PUT", body)).status, 409);
    const savedFile = JSON.parse(await fs.readFile(path.join(root, "classes", id, "relics", `${newId}.json`), "utf8"));
    assert.equal(savedFile.description, "A draft");
    const loaded = await (await fetch(`${base}/${id}`)).json(); assert.deepEqual(loaded.tree, saved.tree); assert.deepEqual(loaded.relics, saved.relics);
    const cycle = { ...saved.tree, links: [...saved.tree.links, { from: newId, to: start }] };
    assert.equal((await send(`/${id}`, "PUT", { revision: saved.tree.revision, tree: cycle, relics: saved.relics })).status, 422);
    // Removing a manifest node archives only that node's saved file; root remains required.
    const without = { ...saved.tree, nodes: saved.tree.nodes.filter((node: {id:string}) => node.id !== newId), links: [] };
    const deleteResponse = await send(`/${id}`, "PUT", { revision: saved.tree.revision, tree: without, relics: { [start]: saved.relics[start] } });
    assert.equal(deleteResponse.status, 200); const deleted = await deleteResponse.json();
    const archivedNames = await fs.readdir(path.join(root, "classes", id, "archive", "relics"));
    assert.equal(archivedNames.length, 1);
    const archived = JSON.parse(await fs.readFile(path.join(root, "classes", id, "archive", "relics", archivedNames[0]), "utf8"));
    assert.equal(archived.id, newId); assert.equal(archived.description, "A draft");
    await assert.rejects(fs.access(path.join(root, "classes", id, "relics", `${newId}.json`)));
    const rootGone = { ...deleted.tree, nodes: [] };
    assert.equal((await send(`/${id}`, "PUT", { revision: deleted.tree.revision, tree: rootGone, relics: {} })).status, 422);
    const reopened = await (await fetch(`${base}/${id}`)).json(); assert.equal(reopened.tree.nodes.length, 1); assert.equal(reopened.tree.rootId, start);
    assert.equal((await send("", "POST", { name: "Healer" })).status, 409);
    assert.equal((await fetch(base, { headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previous === undefined) delete process.env.DEVELOPER_SOUL_TREE_DIR; else process.env.DEVELOPER_SOUL_TREE_DIR = previous;
    if (previousToken === undefined) delete process.env.RELIC_EDITOR_TOKEN; else process.env.RELIC_EDITOR_TOKEN = previousToken;
    await fs.rm(root, { recursive: true, force: true });
  }
});
