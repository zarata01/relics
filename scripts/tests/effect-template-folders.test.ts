import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createDeveloperAuthoringRouter } from "../../server/developerAuthoring";

test("old template stores support persisted folders without changing templates", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "relic-template-folders-"));
  const previousDir = process.env.DEVELOPER_AUTHORING_DATA_DIR;
  const previousToken = process.env.RELIC_EDITOR_TOKEN;
  process.env.DEVELOPER_AUTHORING_DATA_DIR = directory;
  delete process.env.RELIC_EDITOR_TOKEN;
  const template = { id: "sample", name: "Sample", description: "Example", tags: ["spell"], maxLevel: 1, effects: [{ trigger: "onEquipe", act: "addFlatStat", parameters: { stat: "maxHp" }, values: [1] }] };
  await fs.writeFile(path.join(directory, "effect-templates.json"), JSON.stringify({ version: 1, revision: "old", updatedAt: null, templates: { sample: template } }));
  const app = express();
  app.use("/api", createDeveloperAuthoringRouter({ projectRoot: directory, enabled: true }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No local test server address");
  const base = `http://127.0.0.1:${address.port}/api/developer`;
  const put = (url: string, body: unknown) => fetch(base + url, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    const old = await (await fetch(base + "/effect-templates")).json();
    assert.equal(old.revision, "old");
    assert.equal(old.folders, undefined);
    const organizedResponse = await put("/effect-template-folders", { revision: old.revision, folders: ["Combat"], templateFolders: { sample: "Combat" } });
    assert.equal(organizedResponse.status, 200);
    const organized = await organizedResponse.json();
    assert.deepEqual(organized.templates.sample, template);
    assert.equal(organized.templateFolders.sample, "Combat");
    assert.equal((await put("/effect-template-folders", { revision: old.revision, folders: [], templateFolders: {} })).status, 409);
    assert.equal((await put("/effect-template-folders", { revision: organized.revision, folders: ["Combat"], templateFolders: { missing: "Combat" } })).status, 422);
    const savedResponse = await put("/effect-templates/sample", { revision: organized.revision, template: { ...template, name: "Changed" } });
    assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json();
    assert.deepEqual(saved.folders, ["Combat"]);
    assert.equal(saved.templateFolders.sample, "Combat");
    const unfiledResponse = await put("/effect-template-folders", { revision: saved.revision, folders: [], templateFolders: {} });
    assert.equal(unfiledResponse.status, 200);
    const unfiled = await unfiledResponse.json();
    assert.equal(unfiled.templates.sample.name, "Changed");
    const reloaded = await (await fetch(base + "/effect-templates")).json();
    assert.deepEqual(reloaded, unfiled);
    const deletedResponse = await fetch(base + "/effect-templates/sample", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision: reloaded.revision }) });
    assert.equal(deletedResponse.status, 200);
    const deleted = await deletedResponse.json();
    assert.equal(deleted.templates.sample, undefined);
    assert.equal(deleted.templateFolders.sample, undefined);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousDir === undefined) delete process.env.DEVELOPER_AUTHORING_DATA_DIR; else process.env.DEVELOPER_AUTHORING_DATA_DIR = previousDir;
    if (previousToken === undefined) delete process.env.RELIC_EDITOR_TOKEN; else process.env.RELIC_EDITOR_TOKEN = previousToken;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
