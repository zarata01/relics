import express, { type Request } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { validateRelicDefinition } from "../shared/relicEditorSchema";

type Template = Record<string, unknown>;
type Store = { version: 1; revision: string; updatedAt: string | null; templates: Record<string, Template> };
type SoulRelicStore = { version: 1; revision: string; updatedAt: string | null; relics: Record<string, Template> };
const empty = (): Store => ({ version: 1, revision: "0", updatedAt: null, templates: {} });
const emptySoulRelics = (): SoulRelicStore => ({ version: 1, revision: "0", updatedAt: null, relics: {} });
const GENERATED_SOUL_RELIC_IMAGE = "/relics/soul-heartwood.svg";
/** Templates are effect blueprints, not reward relics.  Tier is supplied only
 * when a separate relic is created from one. */
function withoutTemplateTier(template: Template): Template {
  if (!template || typeof template !== "object" || Array.isArray(template)) return {};
  const { tier: _tier, ...stored } = template;
  return stored;
}

/** Developer-only, standalone template storage. Templates are not runtime relics:
 * a tree later instantiates an independent soul-relic copy from this source. */
export function createDeveloperAuthoringRouter(options: { projectRoot: string; enabled?: boolean }) {
  const router = express.Router();
  const directory = path.resolve(process.env.DEVELOPER_AUTHORING_DATA_DIR || path.join(options.projectRoot, "data", "developer-authoring"));
  const filename = path.join(directory, "effect-templates.json");
  const soulRelicFilename = path.join(directory, "generated-soul-relics.json");
  let writes: Promise<unknown> = Promise.resolve();
  const enabled = options.enabled ?? process.env.RELIC_EDITOR_ENABLED === "1";
  const token = process.env.RELIC_EDITOR_TOKEN;
  const local = (req: Request) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");
  const authorized = (req: Request) => {
    if (!enabled) return false;
    if (token) { const supplied = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || ""; const a = Buffer.from(supplied), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a, b); }
    const host = (req.headers.host || "").replace(/:\d+$/, "");
    return local(req) && ["localhost", "127.0.0.1", "[::1]"].includes(host) && !req.headers["x-forwarded-for"] && !req.headers.forwarded;
  };
  async function load(): Promise<Store> {
    try {
      const value = JSON.parse(await fs.readFile(filename, "utf8")) as Store;
      if (value.version !== 1 || typeof value.revision !== "string" || !value.templates || typeof value.templates !== "object" || Array.isArray(value.templates)) throw new Error("Invalid developer authoring store");
      const templates = Object.fromEntries(Object.entries(value.templates).map(([id, template]) => [id, withoutTemplateTier(template)]));
      if (Object.values(value.templates).some(template => template && typeof template === "object" && !Array.isArray(template) && Object.prototype.hasOwnProperty.call(template, "tier"))) {
        const migrated: Store = { ...value, revision: randomUUID(), updatedAt: new Date().toISOString(), templates };
        await persist(migrated);
        return migrated;
      }
      return value;
    } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return empty(); throw error; }
  }
  async function persist(next: Store) {
    await fs.mkdir(directory, { recursive: true });
    const temp = path.join(directory, `.${randomUUID()}.tmp`);
    try { await fs.writeFile(temp, JSON.stringify(next, null, 2) + "\n", { flag: "wx", mode: 0o600 }); await fs.rename(temp, filename); }
    finally { await fs.unlink(temp).catch(() => {}); }
  }
  async function loadSoulRelics(): Promise<SoulRelicStore> {
    try {
      const value = JSON.parse(await fs.readFile(soulRelicFilename, "utf8")) as SoulRelicStore;
      if (value.version !== 1 || typeof value.revision !== "string" || !value.relics || typeof value.relics !== "object" || Array.isArray(value.relics)) throw new Error("Invalid generated soul relic store");
      return value;
    } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptySoulRelics(); throw error; }
  }
  async function persistSoulRelics(next: SoulRelicStore) {
    await fs.mkdir(directory, { recursive: true });
    const temp = path.join(directory, `.${randomUUID()}.tmp`);
    try { await fs.writeFile(temp, JSON.stringify(next, null, 2) + "\n", { flag: "wx", mode: 0o600 }); await fs.rename(temp, soulRelicFilename); }
    finally { await fs.unlink(temp).catch(() => {}); }
  }
  function issues(template: Template) {
    const definition = { tags: [], tier: "common", ...template, id: "template-validation", type: "normal", dropRestricted: true };
    const validationIssues = validateRelicDefinition(definition).map(issue => ({ ...issue, path: issue.path.replace(/^relic\./, "template.") }));
    const effects = template.effects;
    if (!Array.isArray(effects) || effects.length !== 1) validationIssues.push({ path: "template.effects", message: "An effect template must contain exactly one effect." });
    return validationIssues;
  }
  router.use("/developer", (req, res, next) => {
    if (!authorized(req)) { res.status(403).json({ error: "Developer authoring is disabled or access was denied." }); return; }
    if (req.headers.origin) { try { if (new URL(req.headers.origin).host !== req.headers.host) { res.status(403).json({ error: "Cross-origin authoring requests are denied." }); return; } } catch { res.status(403).json({ error: "Invalid origin." }); return; } }
    res.setHeader("Cache-Control", "no-store"); next();
  });
  router.get("/developer/effect-templates", (_req, res) => { writes = writes.then(async () => { try { const store = await load(); res.json(store); } catch (error) { res.status(503).json({ error: String(error) }); } }); });
  router.use("/developer/effect-templates", express.json({ limit: "2mb", strict: true }));
  const save = (req: express.Request, res: express.Response, id?: string) => { writes = writes.then(async () => {
    const submitted = req.body?.template as Template;
    if (!submitted || typeof submitted !== "object" || Array.isArray(submitted)) { res.status(422).json({ error: "A template object is required." }); return; }
    const templateId = id ?? (typeof submitted?.id === "string" ? submitted.id : "");
    if (!templateId || !/^[a-zA-Z0-9_-]+$/.test(templateId)) { res.status(422).json({ error: "A stable template ID is required." }); return; }
    const template = withoutTemplateTier(submitted);
    const found = issues({ ...template, id: templateId }); if (found.length) { res.status(422).json({ error: "Template validation failed", issues: found }); return; }
    const store = await load(); if (req.body?.revision !== store.revision) { res.status(409).json({ error: "Templates changed on the server. Reload before saving." }); return; }
    const next: Store = { version: 1, revision: randomUUID(), updatedAt: new Date().toISOString(), templates: { ...store.templates, [templateId]: { ...template, id: templateId } } };
    await persist(next); res.json(next);
  }).catch(error => { console.error("Developer template save failed", error); res.status(500).json({ error: "Template save failed." }); }); };
  router.post("/developer/effect-templates", (req, res) => save(req, res));
  router.put("/developer/effect-templates/:id", (req, res) => save(req, res, req.params.id));
  router.delete("/developer/effect-templates/:id", (req, res) => { writes = writes.then(async () => { const store = await load(); if (req.body?.revision !== store.revision) { res.status(409).json({ error: "Templates changed on the server. Reload before deleting." }); return; } const { [req.params.id]: _, ...templates } = store.templates; const next: Store = { version: 1, revision: randomUUID(), updatedAt: new Date().toISOString(), templates }; await persist(next); res.json(next); }); });
  router.get("/developer/soul-relics", (_req, res) => { writes = writes.then(async () => { try { res.json(await loadSoulRelics()); } catch (error) { res.status(503).json({ error: String(error) }); } }); });
  router.use("/developer/soul-relics", express.json({ limit: "2mb", strict: true }));
  router.post("/developer/effect-templates/:templateId/instantiate", (req, res) => { writes = writes.then(async () => {
    const templates = await load();
    const template = templates.templates[req.params.templateId];
    if (!template) { res.status(404).json({ error: "The requested effect template no longer exists." }); return; }
    const supplied = req.body?.relic;
    if (!supplied || typeof supplied !== "object" || Array.isArray(supplied)) { res.status(422).json({ error: "Soul Relic name and presentation fields are required." }); return; }
    const id = `soul-dev-${randomUUID()}`;
    const relic = { tags: [], tier: "common", ...template, ...supplied as Template, id, type: "soul", dropRestricted: true, image: GENERATED_SOUL_RELIC_IMAGE, effects: template.effects };
    const found = validateRelicDefinition(relic);
    if (found.length) { res.status(422).json({ error: "Generated Soul Relic validation failed", issues: found }); return; }
    const store = await loadSoulRelics();
    if (req.body?.revision !== store.revision) { res.status(409).json({ error: "Generated Soul Relics changed on the server. Reload before creating another copy." }); return; }
    const next: SoulRelicStore = { version: 1, revision: randomUUID(), updatedAt: new Date().toISOString(), relics: { ...store.relics, [id]: relic } };
    await persistSoulRelics(next); res.status(201).json({ store: next, relic });
  }).catch(error => { console.error("Soul Relic instantiation failed", error); res.status(500).json({ error: "Soul Relic instantiation failed." }); }); });
  router.put("/developer/soul-relics/:id", (req, res) => { writes = writes.then(async () => {
    const store = await loadSoulRelics();
    const existing = store.relics[req.params.id];
    if (!existing) { res.status(404).json({ error: "Generated Soul Relic not found." }); return; }
    if (req.body?.revision !== store.revision) { res.status(409).json({ error: "Generated Soul Relics changed on the server. Reload before editing." }); return; }
    const relic = { ...req.body?.relic as Template, id: req.params.id, type: "soul", dropRestricted: true, image: GENERATED_SOUL_RELIC_IMAGE };
    const found = validateRelicDefinition(relic);
    if (found.length) { res.status(422).json({ error: "Generated Soul Relic validation failed", issues: found }); return; }
    const next: SoulRelicStore = { version: 1, revision: randomUUID(), updatedAt: new Date().toISOString(), relics: { ...store.relics, [relic.id as string]: relic } };
    await persistSoulRelics(next); res.json(next);
  }).catch(error => { console.error("Soul Relic update failed", error); res.status(500).json({ error: "Soul Relic update failed." }); }); });
  return router;
}
