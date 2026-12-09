/** Developer-only class tree drafts; not a gameplay registry or publication API. */
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { validateRelicDefinition } from "../shared/relicEditorSchema";

type JsonObject = Record<string, unknown>;
type Point = { id: string; x: number; y: number };
type Link = { from: string; to: string };
type Tree = { version: 1; classId: string; name: string; revision: string; rootId: string; nodes: Point[]; links: Link[]; background: string | null };
const isObject = (v: unknown): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);
const safeId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(v) && !["__proto__", "prototype", "constructor"].includes(v.toLowerCase());
const absent = async (file: string) => { try { await fs.lstat(file); return false; } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return true; throw e; } };
async function noLinks(file: string): Promise<void> {
  const info = await fs.lstat(file);
  if (info.isSymbolicLink()) throw new Error("Symbolic links are not permitted in a class folder.");
  if (info.isDirectory()) for (const entry of await fs.readdir(file)) await noLinks(path.join(file, entry));
}
function graphProblem(tree: Tree): string | null {
  if (!Array.isArray(tree.nodes) || !tree.nodes.length || tree.nodes.length > 500 || !Array.isArray(tree.links) || tree.links.length > 2000) return "The tree needs 1–500 nodes and at most 2,000 links.";
  const ids = new Set<string>(); const caseFoldedIds = new Set<string>();
  for (const n of tree.nodes) {
    if (!n || !safeId(n.id) || caseFoldedIds.has(n.id.toLowerCase()) || !Number.isFinite(n.x) || !Number.isFinite(n.y) || Math.abs(n.x) > 100000 || Math.abs(n.y) > 100000) return "Node IDs and coordinates must be unique and valid.";
    ids.add(n.id); caseFoldedIds.add(n.id.toLowerCase());
  }
  if (!ids.has(tree.rootId)) return "The starting node cannot be removed.";
  const keys = new Set<string>(); const adjacent = new Map<string, string[]>();
  for (const l of tree.links) {
    if (!l || !ids.has(l.from) || !ids.has(l.to) || l.from === l.to || l.to === tree.rootId) return "Links must connect different existing nodes and cannot point into the starting node.";
    const key = `${l.from}:${l.to}`; if (keys.has(key)) return "Duplicate links are not allowed."; keys.add(key);
    adjacent.set(l.from, [...(adjacent.get(l.from) ?? []), l.to]);
  }
  const visiting = new Set<string>(), visited = new Set<string>();
  function cycle(id: string): boolean { if (visiting.has(id)) return true; if (visited.has(id)) return false; visiting.add(id); for (const target of adjacent.get(id) ?? []) if (cycle(target)) return true; visiting.delete(id); visited.add(id); return false; }
  return [...ids].some(cycle) ? "A prerequisite link cannot create a cycle." : null;
}
function imageFrom(data: unknown): { ext: string; bytes: Buffer } | null {
  if (data == null) return null;
  if (!isObject(data) || typeof data.base64 !== "string" || typeof data.mime !== "string" || data.base64.length > 7_000_000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data.base64)) throw new Error("Choose a PNG, JPEG, WebP or GIF image of at most 5 MB.");
  const bytes = Buffer.from(data.base64, "base64"); if (!bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error("Image must be at most 5 MB.");
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const gif = ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString("ascii"));
  const webp = bytes.subarray(0,4).toString("ascii") === "RIFF" && bytes.subarray(8,12).toString("ascii") === "WEBP";
  const ext = data.mime === "image/png" && png ? "png" : data.mime === "image/jpeg" && jpg ? "jpg" : data.mime === "image/gif" && gif ? "gif" : data.mime === "image/webp" && webp ? "webp" : "";
  if (!ext) throw new Error("Image type and file content do not match a supported format."); return { ext, bytes };
}

/** Uses the parent developer router's authentication and same-origin checks. */
export function createSoulTreeRouter(options: { projectRoot: string }) {
  const router = express.Router();
  router.use((req, res, next) => { if (req.headers["sec-fetch-site"] === "cross-site") { res.status(403).json({ error: "Cross-site requests are not allowed." }); return; } next(); });
  const base = path.resolve(process.env.DEVELOPER_SOUL_TREE_DIR || path.join(options.projectRoot, "client", "src", "config", "soulTrees"));
  let queue: Promise<unknown> = Promise.resolve();
  const run = (job: () => Promise<void>) => { queue = queue.then(job, job).catch(error => { console.error("Soul tree authoring failed", error); }); };
  const directory = (id: string) => path.join(base, id);
  async function recover(id: string) { const target = directory(id), backup = path.join(base, `.${id}.backup`); if (await absent(target) && !(await absent(backup))) await fs.rename(backup, target); }
  async function read(id: string) {
    if (!safeId(id)) throw new Error("Invalid class ID."); await recover(id); const folder = directory(id); await noLinks(folder);
    const tree = JSON.parse(await fs.readFile(path.join(folder, "tree.json"), "utf8")) as Tree;
    if (tree.version !== 1 || tree.classId !== id || typeof tree.name !== "string" || typeof tree.revision !== "string" || !safeId(tree.rootId) || graphProblem(tree) || (tree.background !== null && (typeof tree.background !== "string" || !/^background\.(png|jpg|webp|gif)$/.test(tree.background)))) throw new Error("The class tree file is invalid; restore a backup.");
    const relics: Record<string, JsonObject> = {};
    for (const node of tree.nodes) { const item: unknown = JSON.parse(await fs.readFile(path.join(folder, "relics", `${node.id}.json`), "utf8")); if (!isObject(item) || item.id !== node.id) throw new Error(`Relic ${node.id} is invalid; restore a backup.`); relics[node.id] = item; }
    return { tree, relics };
  }
  async function writeJson(file: string, data: unknown) { await fs.writeFile(file, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 }); }
  router.get("/", (_req, res) => run(async () => {
    try { await fs.mkdir(base, { recursive: true }); let entries = await fs.readdir(base, { withFileTypes: true });
      for (const entry of entries) { const match = /^\.([a-zA-Z0-9_-]+)\.backup$/.exec(entry.name); if (entry.isDirectory() && match && safeId(match[1])) await recover(match[1]); }
      entries = await fs.readdir(base, { withFileTypes: true }); const classes: Array<{ id: string; name: string }> = [];
      for (const entry of entries) if (entry.isDirectory() && safeId(entry.name)) { try { const item = await read(entry.name); classes.push({ id: entry.name, name: item.tree.name }); } catch { classes.push({ id: entry.name, name: `${entry.name} (cannot load)` }); } }
      res.json({ classes });
    } catch (error) { res.status(503).json({ error: String(error) }); }
  }));
  router.use(express.json({ limit: "8mb", strict: true }));
  router.post("/", (req, res) => run(async () => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name || name.length > 100) { res.status(422).json({ error: "Enter a class name of 1–100 characters." }); return; }
    try {
      await fs.mkdir(base, { recursive: true });
      const slug = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
      const id = slug && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9]|prototype|constructor)$/.test(slug) ? slug : `class-${randomUUID().slice(0,8)}`;
      await recover(id);
      const folder = directory(id); try { await fs.mkdir(folder); } catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") { res.status(409).json({ error: "A class folder with this name already exists." }); return; } throw error; }
      try { const rootId = `soul-${id}-root`; const tree: Tree = { version: 1, classId: id, name, revision: randomUUID(), rootId, nodes: [{ id: rootId, x: 0, y: 0 }], links: [], background: null };
        const root = { id: rootId, name: "Start", description: "", type: "soul", tier: "common", maxLevel: 1, tags: [], effects: [], image: "/relics/soul-healer-vitality.svg", dropRestricted: true };
        await fs.mkdir(path.join(folder, "relics")); await writeJson(path.join(folder, "relics", `${rootId}.json`), root); await writeJson(path.join(folder, "tree.json"), tree); res.status(201).json({ tree, relics: { [rootId]: root } });
      } catch (error) { await fs.rm(folder, { recursive: true, force: true }); throw error; }
    } catch (error) { res.status(500).json({ error: String(error) }); }
  }));
  // Only list existing local public relic artwork; uploaded class backgrounds remain separate.
  router.get("/icons", (_req, res) => run(async () => {
    try { const files = await fs.readdir(path.join(options.projectRoot, "client", "public", "relics"), { withFileTypes: true });
      const icons = files.filter(file => file.isFile() && /^[a-zA-Z0-9_-]+\.(?:svg|png)$/i.test(file.name)).map(file => `/relics/${file.name}`).sort();
      res.json({ icons });
    } catch (error) { res.status(503).json({ error: `Could not list relic icons: ${String(error)}` }); }
  }));
  router.get("/:id/background", (req, res) => run(async () => {
    try { const { tree } = await read(req.params.id); if (!tree.background) { res.status(404).end(); return; } res.setHeader("X-Content-Type-Options", "nosniff"); res.sendFile(path.join(directory(req.params.id), tree.background)); }
    catch { res.status(404).json({ error: "Background unavailable." }); }
  }));
  router.get("/:id", (req, res) => run(async () => { try { res.json(await read(req.params.id)); } catch (error) { res.status(404).json({ error: String(error) }); } }));
  router.put("/:id", (req, res) => run(async () => {
    const id = req.params.id; if (!safeId(id)) { res.status(422).json({ error: "Invalid class ID." }); return; }
    try {
      const current = await read(id); if (req.body?.revision !== current.tree.revision) { res.status(409).json({ error: "This class changed on the server. Reload before saving; your draft remains open." }); return; }
      const input = req.body?.tree, relics = req.body?.relics;
      if (!isObject(input) || !isObject(relics) || input.classId !== id || input.rootId !== current.tree.rootId || typeof input.name !== "string" || !input.name.trim() || input.name.length > 100) { res.status(422).json({ error: "Invalid class tree or relic records." }); return; }
      const tree: Tree = { ...current.tree, name: input.name.trim(), nodes: input.nodes as Point[], links: input.links as Link[], revision: randomUUID() };
      const problem = graphProblem(tree); if (problem) { res.status(422).json({ error: problem }); return; }
      const nodeIds = new Set(tree.nodes.map(n => n.id));
      if (Object.keys(relics).length !== nodeIds.size || Object.entries(relics).some(([key, value]) => !nodeIds.has(key) || !isObject(value) || value.id !== key || value.type !== "soul" || !Array.isArray(value.effects) || value.effects.length > 64 || typeof value.name !== "string" || typeof value.description !== "string")) { res.status(422).json({ error: "Each node needs a Soul Relic draft with the same ID and at most 64 effects." }); return; }
      const issues = Object.fromEntries(Object.entries(relics).map(([nodeId, relic]) => [nodeId, validateRelicDefinition(relic)]).filter(([, list]) => Array.isArray(list) && list.length));
      let image: ReturnType<typeof imageFrom>; try { image = imageFrom(req.body?.background); } catch (error) { res.status(422).json({ error: String(error) }); return; }
      if (image) tree.background = `background.${image.ext}`;
      const target = directory(id), backup = path.join(base, `.${id}.backup`), stage = path.join(base, `.${id}.stage-${randomUUID()}`);
      if (!(await absent(backup))) { res.status(409).json({ error: "A recovery backup exists for this class. Back it up and resolve it before saving." }); return; }
      try {
        await fs.cp(target, stage, { recursive: true, errorOnExist: true, force: false });
        // Remove only records explicitly removed from the previous manifest, while
        // keeping a recoverable copy in the same atomic class-folder transaction.
        const removed = current.tree.nodes.filter(node => !nodeIds.has(node.id));
        if (removed.length) {
          const archive = path.join(stage, "archive", "relics");
          await fs.mkdir(archive, { recursive: true });
          for (const node of removed) await fs.rename(path.join(stage, "relics", `${node.id}.json`), path.join(archive, `${node.id}-${randomUUID()}.json`));
        }
        for (const node of tree.nodes) await writeJson(path.join(stage, "relics", `${node.id}.json`), relics[node.id]);
        if (image && tree.background) await fs.writeFile(path.join(stage, tree.background), image.bytes, { mode: 0o600 });
        await writeJson(path.join(stage, "tree.json"), tree);
        await fs.rename(target, backup);
        try { await fs.rename(stage, target); } catch (error) { await fs.rename(backup, target); throw error; }
        await fs.rm(backup, { recursive: true, force: true }).catch(error => console.error("Soul tree backup retained", error));
      } finally { await fs.rm(stage, { recursive: true, force: true }).catch(() => {}); }
      res.json({ tree, relics, issues });
    } catch (error) { console.error("Soul tree save failed", error); res.status(500).json({ error: "Could not save the class tree. Existing files were retained; check server logs." }); }
  }));
  return router;
}
