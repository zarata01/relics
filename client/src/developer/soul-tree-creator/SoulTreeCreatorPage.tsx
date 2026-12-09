import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type DragEvent as ReactDragEvent } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, CirclePlus, ImagePlus, Link2, Save, Sparkles, Trash2, Unlink } from "lucide-react";
import { getDeveloperMode } from "@/lib/gameStorage";
import { StructuredJsonEditor, type JsonValue } from "@/developer/shared/StructuredJsonEditor";
import { starterTemplates } from "@/developer/effect-creator/starterTemplates";
import { validateRelicDefinition } from "@shared/relicEditorSchema";
import { normalizeRelicDefinition } from "@shared/readableRelic.mjs";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { getRelicMaxLevel, type Relic } from "@/lib/relicTypes";
import "../shared/authoringPolish.css";
import "./soulTreeCreator.css";

type RelicDraft = Record<string, unknown> & { id: string; name: string; description: string; effects: unknown[] };
type Point = { id: string; x: number; y: number };
type Link = { from: string; to: string };
type Tree = { version: 1; classId: string; name: string; revision: string; rootId: string; nodes: Point[]; links: Link[]; background: string | null };
type Model = { tree: Tree; relics: Record<string, RelicDraft> };
type Templates = { templates: Record<string, Record<string, unknown>>; folders?: string[]; templateFolders?: Record<string, string> };
type ImageDraft = { mime: string; base64: string; preview: string };
type View = { x: number; y: number; width: number; height: number };
type Drag = { pointer: number; kind: "node" | "pan"; id?: string; worldX: number; worldY: number; nodeX?: number; nodeY?: number };
const json = (v: unknown) => JSON.stringify(v);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const DEFAULT_ICON = "/relics/soul-healer-vitality.svg";
const TEMPLATE_DRAG_TYPE = "application/x-relic-effect-template";
const iconPath = (value: unknown) => typeof value === "string" && /^\/relics\/[a-zA-Z0-9_-]+\.(?:svg|png)$/i.test(value) ? value : DEFAULT_ICON;
// New nodes start on concentric rings; authors may still drag them freely.
function nextRingPoint(count: number): { x: number; y: number } {
  let ring = 1; while (count > 4 * ring * (ring + 1)) ring++;
  const offset = count - 4 * ring * (ring - 1) - 1;
  const angle = -Math.PI / 2 + offset * 2 * Math.PI / (8 * ring);
  return { x: Math.round(220 * ring * Math.cos(angle)), y: Math.round(220 * ring * Math.sin(angle)) };
}
const blankRelic = (id: string): RelicDraft => ({ id, name: "New Soul Relic", description: "", type: "soul", tier: "common", maxLevel: 1, tags: [], effects: [], image: DEFAULT_ICON, dropRestricted: true });
async function request(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }, cache: "no-store" });
  const value = await response.json(); if (!response.ok) throw new Error(String(value.error ?? `Request failed (${response.status})`)); return value;
}
function graphReachable(tree: Tree) {
  const reached = new Set([tree.rootId]); let changed = true;
  while (changed) { changed = false; for (const node of tree.nodes) { const incoming = tree.links.filter(link => link.to === node.id); if (!reached.has(node.id) && incoming.length > 0 && incoming.every(link => reached.has(link.from))) { reached.add(node.id); changed = true; } } }
  return reached;
}
function wouldCycle(tree: Tree, from: string, to: string) {
  const reached = new Set([to]); let changed = true;
  while (changed) { changed = false; for (const link of tree.links) if (reached.has(link.from) && !reached.has(link.to)) { reached.add(link.to); changed = true; } }
  return reached.has(from);
}

export default function SoulTreeCreatorPage() {
  const [, navigate] = useLocation(); const enabled = getDeveloperMode();
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [model, setModel] = useState<Model | null>(null); const [baseline, setBaseline] = useState(""); const [selected, setSelected] = useState("");
  const [className, setClassName] = useState(""); const [source, setSource] = useState(""); const [templateId, setTemplateId] = useState("");
  const [icons, setIcons] = useState<string[]>([DEFAULT_ICON]);
  const [templates, setTemplates] = useState<Templates | null>(null); const [catalog, setCatalog] = useState<Record<string, unknown>[]>([]);
  const [image, setImage] = useState<ImageDraft | null>(null); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>({ x: -600, y: -380, width: 1200, height: 760 });
  const svg = useRef<SVGSVGElement>(null); const drag = useRef<Drag | null>(null);
  const dirty = !!model && (json(model) !== baseline || !!image);
  const relic = model?.relics[selected]; const node = model?.tree.nodes.find(item => item.id === selected);
  const issues = useMemo(() => relic ? validateRelicDefinition(relic) : [], [relic]);
  const reached = useMemo(() => model ? graphReachable(model.tree) : new Set<string>(), [model]);
  const savedChoices = Object.entries(templates?.templates ?? {});
  const previewRelic = useMemo(() => { if (!relic || issues.length) return null; try { return normalizeRelicDefinition(relic) as Relic; } catch { return null; } }, [relic, issues]);
  function mayDiscard() { return !dirty || window.confirm("Discard unsaved changes to this class tree?"); }
  async function refreshClasses() { const data = await request("/api/developer/soul-trees"); setClasses(data.classes); }
  useEffect(() => { if (!enabled) return; void (async () => { try { await refreshClasses(); const [saved, registered] = await Promise.all([request("/api/developer/effect-templates"), import("@shared/relicCatalogDefaults.json")]); setTemplates(saved); setCatalog(registered.default as unknown as Record<string, unknown>[]); try { const data = await request("/api/developer/soul-trees/icons"); if (Array.isArray(data.icons)) setIcons(data.icons.filter((value: unknown): value is string => typeof value === "string" && iconPath(value) === value)); } catch { setNotice("Icon list unavailable; the default healer icon remains available."); } } catch (reason) { setError(String(reason)); } })(); }, []);
  useEffect(() => { const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } }; window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);
  useEffect(() => { const el = svg.current; if (!el || !model) return; const wheel = (event: WheelEvent) => { event.preventDefault(); const point = worldPoint(event.clientX, event.clientY); if (!point) return; setView(old => { const factor = Math.exp(Math.max(-1, Math.min(1, event.deltaY * .0015))); const width = Math.min(10000, Math.max(240, old.width * factor)), ratio = width / old.width; return { x: point.x - (point.x - old.x) * ratio, y: point.y - (point.y - old.y) * ratio, width, height: old.height * ratio }; }); }; el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel); }, [model?.tree.classId]);
  function worldPoint(x: number, y: number) { const matrix = svg.current?.getScreenCTM(); return matrix ? new DOMPoint(x, y).matrixTransform(matrix.inverse()) : null; }
  function loadModel(next: Model) { setModel(next); setBaseline(json(next)); setSelected(next.tree.rootId); setSource(""); setImage(null); setError(""); setNotice(""); setView({ x: -600, y: -380, width: 1200, height: 760 }); }
  async function openClass(id: string) { if (!id || !mayDiscard()) return; setBusy(true); try { loadModel(await request(`/api/developer/soul-trees/${encodeURIComponent(id)}`)); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  async function createClass() { if (!mayDiscard()) return; setBusy(true); try { const next = await request("/api/developer/soul-trees", { method: "POST", body: json({ name: className }) }); loadModel(next); setClassName(""); await refreshClasses(); setNotice("Class folder created with one empty starting relic."); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  async function save() { if (!model) return; setBusy(true); try { const result = await request(`/api/developer/soul-trees/${encodeURIComponent(model.tree.classId)}`, { method: "PUT", body: json({ revision: model.tree.revision, tree: model.tree, relics: model.relics, background: image ? { mime: image.mime, base64: image.base64 } : null }) }); const next: Model = { tree: result.tree, relics: result.relics }; setModel(next); setBaseline(json(next)); setImage(null); setError(""); setNotice("Saved to the class folder. Drafts are not published into gameplay."); await refreshClasses(); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  function patchRelic(changes: Partial<RelicDraft>) { setModel(old => old && old.relics[selected] ? { ...old, relics: { ...old.relics, [selected]: { ...old.relics[selected], ...changes } } } : old); setNotice(""); }
  function addNode() { if (!model || model.tree.nodes.length >= 500) { setError("A tree can contain at most 500 nodes."); return; } const id = `soul-${model.tree.classId}-${crypto.randomUUID()}`; const center = model.tree.nodes.find(item => item.id === model.tree.rootId)!; const position = nextRingPoint(model.tree.nodes.length); const point = { id, x: Math.max(-100000, Math.min(100000, center.x + position.x)), y: Math.max(-100000, Math.min(100000, center.y + position.y)) }; setModel(old => old ? { tree: { ...old.tree, nodes: [...old.tree.nodes, point] }, relics: { ...old.relics, [id]: blankRelic(id) } } : old); setSelected(id); setSource(""); setNotice("Node added. Connect it to a prerequisite and save."); }
  function deleteNode() {
    if (!model || !relic || selected === model.tree.rootId || busy) return;
    const id = selected;
    const linkCount = model.tree.links.filter(link => link.from === id || link.to === id).length;
    if (!window.confirm(`Delete “${relic.name || "this node"}” and its ${linkCount} connected link(s)? Other nodes may become disconnected. Save the class to apply this change. Only the last saved relic file is archived; unsaved edits to this node will be lost.`)) return;
    setModel(old => {
      if (!old || id === old.tree.rootId) return old;
      const relics = { ...old.relics }; delete relics[id];
      return { tree: { ...old.tree, nodes: old.tree.nodes.filter(item => item.id !== id), links: old.tree.links.filter(link => link.from !== id && link.to !== id) }, relics };
    });
    setSelected(model.tree.rootId); setSource(""); setError(""); setNotice("Node removed from the draft. Save to apply; connected nodes may need new prerequisites.");
  }
  function link() { if (!model || !source || !selected) return; if (source === selected || selected === model.tree.rootId || wouldCycle(model.tree, source, selected)) { setError("That link is invalid or creates a prerequisite cycle."); return; } if (model.tree.links.some(item => item.from === source && item.to === selected)) { setError("This prerequisite is already linked."); return; } setModel(old => old ? { ...old, tree: { ...old.tree, links: [...old.tree.links, { from: source, to: selected }] } } : old); setError(""); }
  function unlink(from: string) { setModel(old => old ? { ...old, tree: { ...old.tree, links: old.tree.links.filter(item => !(item.from === from && item.to === selected)) } } : old); }
  function findTemplate(id: string): Record<string, unknown> | undefined {
    if (id.startsWith("saved:")) return templates?.templates[id.slice(6)];
    if (!id.startsWith("starter:")) return undefined;
    const item = starterTemplates[Number(id.slice(8))]; const found = catalog.find(value => value.id === item?.relicId);
    return found && item && Array.isArray(found.effects) && found.effects[item.effectIndex] ? { name: item.label, effects: [found.effects[item.effectIndex]], maxLevel: found.maxLevel } : undefined;
  }
  function copyEffect(id: string, targetId: string, point?: { x: number; y: number }) {
    if (!model || busy) return;
    const template = findTemplate(id), effect = Array.isArray(template?.effects) ? template.effects[0] : undefined;
    if (!isObject(effect)) { setError("That template does not contain an effect. Refresh templates and try again."); return; }
    const existing = model.relics[targetId];
    if (existing && existing.effects.length >= 64) { setError("A relic can contain at most 64 effects."); return; }
    if (!existing && (!point || model.tree.nodes.length >= 500)) { setError("A tree can contain at most 500 nodes."); return; }
    setModel(old => {
      if (!old) return old;
      const current = old.relics[targetId];
      if (!current && !point) return old;
      const base = current ?? { ...blankRelic(targetId), name: typeof template?.name === "string" ? template.name : "New Soul Relic" };
      const next = { ...base, effects: [...base.effects, clone(effect)], ...(base.effects.length === 0 && typeof template?.maxLevel === "number" ? { maxLevel: template.maxLevel } : {}) };
      return { tree: current ? old.tree : { ...old.tree, nodes: [...old.tree.nodes, { id: targetId, x: point!.x, y: point!.y }] }, relics: { ...old.relics, [targetId]: next } };
    });
    setSelected(targetId); setSource(""); setError(""); setNotice(point ? "Template copied into a new node. Add a prerequisite and save." : "Effect copied. Review rank values and stack dependencies, then save.");
  }
  function addEffect() { if (templateId && selected) copyEffect(templateId, selected); }
  function startTemplateDrag(event: ReactDragEvent<HTMLButtonElement>, id: string) { event.dataTransfer.setData(TEMPLATE_DRAG_TYPE, id); event.dataTransfer.effectAllowed = "copy"; }
  function dropTemplate(event: ReactDragEvent<SVGSVGElement>) {
    if (!model || busy || !event.dataTransfer.types.includes(TEMPLATE_DRAG_TYPE)) return;
    event.preventDefault(); const id = event.dataTransfer.getData(TEMPLATE_DRAG_TYPE);
    const group = (event.target as Element).closest("[data-node-id]"); const target = group?.getAttribute("data-node-id");
    if (target && model.relics[target]) { copyEffect(id, target); return; }
    const position = worldPoint(event.clientX, event.clientY); if (!position) return;
    const point = { x: Math.round(Math.max(-100000, Math.min(100000, position.x))), y: Math.round(Math.max(-100000, Math.min(100000, position.y))) };
    copyEffect(id, `soul-${model.tree.classId}-${crypto.randomUUID()}`, point);
  }
  async function chooseImage(file: File | undefined) {
    if (!file) return; if (!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) { setError("Choose a PNG, JPEG, WebP or GIF under 5 MB."); return; }
    setBusy(true); try { const preview = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Could not read the selected picture.")); reader.readAsDataURL(file); }); setImage({ mime: file.type, base64: preview.slice(preview.indexOf(",") + 1), preview }); setError(""); setNotice("Background selected. Save to copy it into the class folder."); } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  function pointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (!model || busy || event.button !== 0) return; const pos = worldPoint(event.clientX, event.clientY); if (!pos) return;
    const group = (event.target as Element).closest("[data-node-id]"); const id = group?.getAttribute("data-node-id") ?? undefined; const found = model.tree.nodes.find(item => item.id === id);
    if (found) { setSelected(found.id); drag.current = { pointer: event.pointerId, kind: "node", id, worldX: pos.x, worldY: pos.y, nodeX: found.x, nodeY: found.y }; }
    else drag.current = { pointer: event.pointerId, kind: "pan", worldX: pos.x, worldY: pos.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const active = drag.current, pos = worldPoint(event.clientX, event.clientY); if (!active || active.pointer !== event.pointerId || !pos) return;
    if (active.kind === "node") { const x = Math.round((active.nodeX ?? 0) + pos.x - active.worldX), y = Math.round((active.nodeY ?? 0) + pos.y - active.worldY); setModel(old => old ? { ...old, tree: { ...old.tree, nodes: old.tree.nodes.map(item => item.id === active.id ? { ...item, x: Math.max(-100000, Math.min(100000, x)), y: Math.max(-100000, Math.min(100000, y)) } : item) } } : old); }
    else setView(old => ({ ...old, x: old.x + active.worldX - pos.x, y: old.y + active.worldY - pos.y }));
  }
  function endPointer(event: ReactPointerEvent<SVGSVGElement>) { if (drag.current?.pointer === event.pointerId) drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }
  const background = image?.preview ?? (model?.tree.background ? `/api/developer/soul-trees/${encodeURIComponent(model.tree.classId)}/background?revision=${encodeURIComponent(model.tree.revision)}` : "");
  if (!enabled) return <main className="relic-editor-startup"><h1>Developer mode is off</h1><p>Enable Developer Mode to open the Soul Tree Creator.</p><button onClick={() => navigate("/main")}>Back to Main</button></main>;
  return <main className="relic-editor-shell soul-creator">
    <header className="relic-editor-header"><div><p className="eyebrow">Developer / Class authoring</p><h1>Soul Tree Creator</h1><p>Create class drafts from independent Soul Relics and effect templates.</p></div><button onClick={() => { if (mayDiscard()) navigate("/main"); }}><ArrowLeft size={16} /> Back to Main</button></header>
    <div className="soul-creator-notice"><Sparkles size={18} /><span><strong>Drafts only.</strong> Saved class folders are not registered or playable in the current game. Links describe prerequisites; they do not modify character progression.</span></div>
    {error && <pre role="alert" className="relic-editor-alert error">{error}</pre>}{notice && <p role="status" className="relic-editor-alert">{notice}</p>}
    <div className="soul-creator-layout">
      <aside className="soul-creator-panel soul-creator-sidebar" tabIndex={0} aria-label="Classes and effect templates"><h2>Classes</h2><label>New class name<input value={className} disabled={busy} maxLength={100} placeholder="e.g. Healer" onChange={event => setClassName(event.target.value)} /></label><button disabled={busy || !className.trim()} onClick={() => void createClass()}><CirclePlus size={16} /> Create class</button><label>Open class<select value={model?.tree.classId ?? ""} disabled={busy} onChange={event => void openClass(event.target.value)}><option value="">Choose a class</option>{classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><p>Each class has a folder with <code>tree.json</code>, a <code>relics/</code> folder and its chosen background.</p><button disabled={!model || busy} onClick={() => model && void openClass(model.tree.classId)}>Reload saved class</button>
        <div className="soul-template-library"><h3>Effect templates</h3><p>Drag onto a node to add an effect, or onto empty canvas to make a node. You can also select a template and use Add copied effect.</p>
        {["Basic", "Combat", "Advanced"].map(group => <details key={group} open={group === "Basic"}><summary>{group} starters</summary>{starterTemplates.map((item, index) => item.group === group ? <button type="button" className="soul-template-card" key={index} disabled={!model || busy} draggable={!!model && !busy} onDragStart={event => startTemplateDrag(event, `starter:${index}`)} onClick={() => setTemplateId(`starter:${index}`)}><span aria-hidden="true">⋮⋮</span>{item.label}</button> : null)}</details>)}
        <details><summary>Saved templates ({savedChoices.length})</summary>{savedChoices.length ? savedChoices.map(([id, item]) => <button type="button" className="soul-template-card" key={id} disabled={!model || busy} draggable={!!model && !busy} onDragStart={event => startTemplateDrag(event, `saved:${id}`)} onClick={() => setTemplateId(`saved:${id}`)}><span aria-hidden="true">⋮⋮</span>{templates?.templateFolders?.[id] ? `${templates.templateFolders[id]} · ` : ""}{String(item.name ?? id)}</button>) : <p>No saved templates yet.</p>}</details></div>
      </aside>
      <section className="soul-creator-panel soul-creator-main"><div className="soul-creator-toolbar"><div><h2>{model?.tree.name ?? "Choose a class"}</h2><small>{model ? dirty ? "Unsaved changes" : "Saved draft" : "Create a class to begin"}</small></div><div><button disabled={!model || busy} onClick={addNode}><CirclePlus size={16} /> Add node</button><button className="primary" disabled={!model || busy || !dirty} onClick={() => void save()}><Save size={16} /> Save class</button></div></div>
        {model ? <><label className="soul-class-name">Class name<input value={model.tree.name} disabled={busy} onChange={event => setModel(old => old ? { ...old, tree: { ...old.tree, name: event.target.value } } : old)} /></label>
        <div className="soul-canvas-hint">Drag templates onto nodes or empty space · drag a node to move it · drag empty space to pan · scroll to zoom.</div>
        <svg ref={svg} className="soul-creator-canvas" viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} role="group" aria-label="Soul tree canvas. Drag nodes, drag the background to pan, scroll to zoom. Select nodes for editing." onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={endPointer} onPointerCancel={endPointer} onDragOver={event => { if (!busy && event.dataTransfer.types.includes(TEMPLATE_DRAG_TYPE)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }} onDrop={dropTemplate}>
          <defs><marker id="soul-tree-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#a8cfbf" /></marker></defs>
          {background && <image href={background} x={-1200} y={-760} width={2400} height={1520} opacity="0.33" preserveAspectRatio="xMidYMid slice" pointerEvents="none" />}
          {model.tree.links.map(link => { const a = model.tree.nodes.find(item => item.id === link.from), b = model.tree.nodes.find(item => item.id === link.to); if (!a || !b) return null; const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1; return <line key={`${link.from}:${link.to}`} x1={a.x + dx / length * 50} y1={a.y + dy / length * 50} x2={b.x - dx / length * 54} y2={b.y - dy / length * 54} stroke="#a8cfbf" strokeWidth={3} markerEnd="url(#soul-tree-arrow)" pointerEvents="none" />; })}
          {model.tree.nodes.map(item => { const value = model.relics[item.id]; const clipId = `clip-${item.id}`; return <g key={item.id} data-node-id={item.id} className={`soul-tree-node ${selected === item.id ? "selected" : ""}`} tabIndex={0} role="button" aria-pressed={selected === item.id} aria-label={`${value?.name ?? item.id}${item.id === model.tree.rootId ? ", starting node" : ""}${!reached.has(item.id) ? ", not connected to start" : ""}`} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(item.id); } }}>
            <defs><clipPath id={clipId}><circle cx={item.x} cy={item.y} r={42} /></clipPath></defs>
            <circle className="node-ring" cx={item.x} cy={item.y} r={49} />
            <image href={iconPath(value?.image)} x={item.x - 42} y={item.y - 42} width={84} height={84} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" pointerEvents="none" />
            <text x={item.x} y={item.y + 68} textAnchor="middle">{(value?.name || "Unnamed").slice(0, 20)}</text>
            <text x={item.x} y={item.y + 84} textAnchor="middle" className="node-subtitle">{item.id === model.tree.rootId ? "START" : reached.has(item.id) ? `${value?.effects?.length ?? 0} effects` : "NOT CONNECTED"}</text>
          </g>; })}
        </svg><div className="soul-canvas-tools"><button onClick={() => setView({ x: -600, y: -380, width: 1200, height: 760 })}>Reset view</button><label className="soul-upload"><ImagePlus size={16} /> Choose background <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={event => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><small>Choose an image from your computer, including your <code>images/progressiontree</code> folder. Max 5 MB.</small></div></> : <div className="soul-empty"><Sparkles size={28} /><p>Create a class to begin with one empty node at the center.</p></div>}
      </section>
      <aside className="soul-creator-panel soul-creator-inspector" tabIndex={0} aria-label="Selected relic editor"><h2>Selected relic</h2>{relic && node && model ? <fieldset disabled={busy}>
        <small>{node.id === model.tree.rootId ? "Starting node" : reached.has(node.id) ? "Connected to the start" : "Not connected to the start"}</small>
        <div className="soul-selected-heading"><img src={iconPath(relic.image)} alt="" /><div><strong>{relic.name || "Unnamed relic"}</strong><small>{relic.description || "No description yet"}</small></div></div>
        {node.id !== model.tree.rootId && <button type="button" className="soul-delete-node" onClick={deleteNode}><Trash2 size={16} /> Delete node</button>}
        <section className="soul-relic-preview"><h3>Effect preview</h3>{previewRelic ? <>{previewRelic.effects.length === 0 && !previewRelic.stacking?.length && <p>This relic has no effects yet.</p>}<RelicStackingDisplay relic={previewRelic} level={1} inline />{previewRelic.effects.map((effect, index) => <RelicEffectDisplay key={index} effect={effect} level={1} maxLevel={getRelicMaxLevel(previewRelic)} rankMode="inline" showWarnings />)}</> : <p>Fix the validation issues below to preview this relic safely.</p>}</section>
        <label>Node icon<select value={typeof relic.image === "string" ? relic.image : DEFAULT_ICON} onChange={event => patchRelic({ image: event.target.value })}>{typeof relic.image === "string" && !icons.includes(relic.image) && <option value={relic.image}>Current icon: {relic.image}</option>}{icons.map(icon => <option key={icon} value={icon}>{icon === DEFAULT_ICON ? "Healer's life bloom (default)" : icon.replace("/relics/", "")}</option>)}</select></label>
        <label>Name<input value={relic.name} disabled={busy} onChange={event => patchRelic({ name: event.target.value })} /></label><label>Description<textarea rows={3} value={relic.description} disabled={busy} onChange={event => patchRelic({ description: event.target.value })} /></label><label>Maximum level<input type="number" min={1} max={100} value={typeof relic.maxLevel === "number" ? relic.maxLevel : 1} disabled={busy} onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1 && value <= 100) patchRelic({ maxLevel: value }); }} /></label>
        <div className="soul-coordinates"><label>X<input type="number" value={node.x} disabled={busy} onChange={event => { const value = Number(event.target.value); if (Number.isFinite(value) && Math.abs(value) <= 100000) setModel(old => old ? { ...old, tree: { ...old.tree, nodes: old.tree.nodes.map(item => item.id === selected ? { ...item, x: value } : item) } } : old); }} /></label><label>Y<input type="number" value={node.y} disabled={busy} onChange={event => { const value = Number(event.target.value); if (Number.isFinite(value) && Math.abs(value) <= 100000) setModel(old => old ? { ...old, tree: { ...old.tree, nodes: old.tree.nodes.map(item => item.id === selected ? { ...item, y: value } : item) } } : old); }} /></label></div>
        <section><h3><Link2 size={16} /> Prerequisites</h3><p>Every incoming link is a prerequisite. The arrow points from prerequisite to this relic.</p>{model.tree.links.filter(item => item.to === selected).map(item => <div className="soul-link-row" key={item.from}><span>{model.relics[item.from]?.name ?? item.from}</span><button disabled={busy} onClick={() => unlink(item.from)} aria-label={`Remove prerequisite ${model.relics[item.from]?.name ?? item.from}`}><Unlink size={15} /> Remove</button></div>)}{selected !== model.tree.rootId && <><label>Requires<select value={source} disabled={busy} onChange={event => setSource(event.target.value)}><option value="">Choose a node</option>{model.tree.nodes.filter(item => item.id !== selected).map(item => <option key={item.id} value={item.id}>{model.relics[item.id]?.name || item.id}</option>)}</select></label><button disabled={!source || busy} onClick={link}><Link2 size={16} /> Add prerequisite</button></>}</section>
        <section><h3><Sparkles size={16} /> Effects</h3><p>Copy individual effects from existing templates. Each copy is independent; review its values and any stack-track dependencies.</p><label>Effect template<select value={templateId} disabled={busy} onChange={event => setTemplateId(event.target.value)}><option value="">Choose an effect</option><optgroup label="Starter templates">{starterTemplates.map((item, index) => <option key={index} value={`starter:${index}`}>{item.group} · {item.label}</option>)}</optgroup>{savedChoices.length > 0 && <optgroup label="Saved templates">{savedChoices.map(([id, item]) => <option key={id} value={`saved:${id}`}>{templates?.templateFolders?.[id] ? `${templates.templateFolders[id]} · ` : ""}{String(item.name ?? id)}</option>)}</optgroup>}</select></label><button disabled={!templateId || busy} onClick={addEffect}><CirclePlus size={16} /> Add copied effect</button>{relic.effects.map((effect, index) => <div className="soul-effect" key={index}><details><summary>Effect {index + 1}: {isObject(effect) ? `${String(effect.trigger ?? "?")} → ${String(effect.act ?? "?")}` : "Invalid effect"}</summary><StructuredJsonEditor value={effect as JsonValue} where={`relic.effects.${index}`} compactNumberArrays protectEffectIdentity onChange={value => patchRelic({ effects: relic.effects.map((item, position) => position === index ? value : item) })} lockRootIdentity={false} /></details><button type="button" className="soul-remove-effect" aria-label={`Remove effect ${index + 1}`} title={`Remove effect ${index + 1}`} disabled={busy} onClick={() => { if (window.confirm("Remove this effect from this relic? The original template is unchanged.")) patchRelic({ effects: relic.effects.filter((_, position) => position !== index) }); }}>×</button></div>)}</section>
        <details><summary>Advanced relic fields</summary><p>Use these fields for supported stack tracks and other existing relic properties. Changing a field does not add runtime support.</p><StructuredJsonEditor value={relic as unknown as JsonValue} where="relic" compactNumberArrays hiddenRootKeys={["id", "name", "description", "effects", "maxLevel", "type", "image"]} onChange={value => { if (isObject(value)) setModel(old => old ? { ...old, relics: { ...old.relics, [selected]: value as RelicDraft } } : old); }} lockRootIdentity={false} /></details>
        <section><h3>Relic validation</h3>{issues.length ? <><p>This draft can be saved, but it has {issues.length} schema issue(s):</p>{issues.slice(0, 8).map((issue, i) => <p key={i}><code>{issue.path}</code> — {issue.message}</p>)}{issues.length > 8 && <p>More issues are present.</p>}</> : <p>Relic shape is valid. This does not verify gameplay support or tree prerequisites.</p>}<small>ID: {relic.id}</small></section>
      </fieldset> : <p>Select a node to edit its relic and prerequisites.</p>}</aside>
    </div>
  </main>;
}
