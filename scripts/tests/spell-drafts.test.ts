import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createDeveloperAuthoringRouter } from "../../server/developerAuthoring";

test("spell drafts are isolated, revisioned and survive reload", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "relic-spell-drafts-"));
  const previousDir = process.env.DEVELOPER_AUTHORING_DATA_DIR;
  const previousToken = process.env.RELIC_EDITOR_TOKEN;
  process.env.DEVELOPER_AUTHORING_DATA_DIR = directory;
  delete process.env.RELIC_EDITOR_TOKEN;
  const app = express();
  app.use("/api", createDeveloperAuthoringRouter({ projectRoot: directory, enabled: true }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No local test address");
  const base = `http://127.0.0.1:${address.port}/api/developer`;
  const send = (url: string, method: string, body: unknown) => fetch(base + url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    const initial = await (await fetch(base + "/spell-drafts")).json();
    assert.equal(initial.revision, "0");
    const spell = { id: "draft-one", name: "Draft", type: "projectile", ordinaryOnlyField: { saved: true } };
    const createdResponse = await send("/spell-drafts", "POST", { revision: initial.revision, spell });
    assert.equal(createdResponse.status, 200);
    const created = await createdResponse.json();
    assert.deepEqual(created.spells[spell.id], spell);
    assert.equal((await send("/spell-drafts", "POST", { revision: initial.revision, spell: { id: "second" } })).status, 409);
    assert.equal((await send("/spell-drafts", "POST", { revision: created.revision, spell })).status, 409);
    assert.equal((await send("/spell-drafts", "POST", { revision: created.revision, spell: { id: "__proto__" } })).status, 422);
    assert.equal((await send("/spell-drafts/draft-one", "PUT", { revision: created.revision, spell: { ...spell, id: "different" } })).status, 422);
    const updatedResponse = await send("/spell-drafts/draft-one", "PUT", { revision: created.revision, spell: { ...spell, name: "Edited" } });
    assert.equal(updatedResponse.status, 200);
    const updated = await updatedResponse.json();
    assert.equal(updated.spells[spell.id].name, "Edited");
    const reloaded = await (await fetch(base + "/spell-drafts")).json();
    assert.deepEqual(reloaded, updated);
    const templates = await (await fetch(base + "/effect-templates")).json();
    assert.deepEqual(templates.templates, {});
    const deletedResponse = await send("/spell-drafts/draft-one", "DELETE", { revision: updated.revision });
    assert.equal(deletedResponse.status, 200);
    const deleted = await deletedResponse.json();
    assert.deepEqual(deleted.spells, {});
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousDir === undefined) delete process.env.DEVELOPER_AUTHORING_DATA_DIR; else process.env.DEVELOPER_AUTHORING_DATA_DIR = previousDir;
    if (previousToken === undefined) delete process.env.RELIC_EDITOR_TOKEN; else process.env.RELIC_EDITOR_TOKEN = previousToken;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
