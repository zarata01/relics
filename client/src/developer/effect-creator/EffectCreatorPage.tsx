import "../shared/authoringPolish.css";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Plus, Save, Trash2 } from "lucide-react";
import { getDeveloperMode } from "@/lib/gameStorage";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { getRelicMaxLevel, type Relic } from "@/lib/relicTypes";
import { normalizeRelicDefinition } from "@shared/readableRelic.mjs";
import { validateRelicDefinition } from "@shared/relicEditorSchema";
import { EffectTemplateBuilder } from "./EffectTemplateBuilder";
import { starterTemplates as starters } from "./starterTemplates";
import { EFFECT_CREATOR_ACTIONS } from "@shared/effectDefinitionRegistry";

type Store = { version: 1; revision: string; updatedAt: string | null; templates: Record<string, Record<string, unknown>>; folders?: string[]; templateFolders?: Record<string, string> };
// References to registered relic effects, not duplicate authored definitions.

const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const blank = () => ({ id: `template-${crypto.randomUUID()}`, name: "New Effect Template", description: "Developer-authored effect template.", tags: ["spell"], maxLevel: 10, effects: [{ trigger: "onEquipe", act: "addFlatStat", parameters: { stat: "maxHp" }, values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] }] });

type RelicPickerProps = {
  kind: "normal" | "soul";
  examples: Relic[] | null;
  loading: boolean;
  generatedWarning: string;
  canCopyIntoDraft: boolean;
  onLoad: () => void;
  onCopy: (relic: Relic, index: number) => void;
  onStart: (relic: Relic, index: number, label: string) => void;
};

function RelicEffectPicker({ kind, examples, loading, generatedWarning, canCopyIntoDraft, onLoad, onCopy, onStart }: RelicPickerProps) {
  const [selectedId, setSelectedId] = useState("");
  const [effectIndex, setEffectIndex] = useState(0);
  const relics = examples?.filter(relic => relic.type === kind) ?? [];
  const relic = relics.find(item => item.id === selectedId) ?? relics[0];
  const effect = relic?.effects[effectIndex];
  const available = !!effect && EFFECT_CREATOR_ACTIONS.includes(effect.act);
  const name = kind === "normal" ? "normal" : "Soul";
  return <details>
    <summary>Start from a {name} relic effect</summary>
    {!examples ? <button type="button" disabled={loading} onClick={onLoad}>{loading ? "Loading…" : `Browse ${name} relics`}</button> : <>
      <button type="button" disabled={loading} onClick={onLoad}>{loading ? "Loading…" : "Refresh relic list"}</button>
      {kind === "soul" && generatedWarning && <small>{generatedWarning}</small>}
      {relics.length ? <>
        <label>{kind === "normal" ? "Normal" : "Soul"} relic<select value={relic?.id ?? ""} onChange={event => { setSelectedId(event.target.value); setEffectIndex(0); }}>
          {relics.map(item => <option key={item.id} value={item.id}>{item.name}{item.id.startsWith("soul-dev-") ? " (generated)" : ""}</option>)}
        </select></label>
        {relic?.effects.length ? <label>Effect<select value={effectIndex} onChange={event => setEffectIndex(Number(event.target.value))}>
          {relic.effects.map((item, index) => <option key={index} value={index}>{index + 1}. {item.trigger} → {item.act}{item.mechanic ? ` / ${item.mechanic.kind}` : ""}</option>)}
        </select></label> : <p>This relic has no individual effect to copy.</p>}
        {effect && !available && <p>This action is intentionally unavailable in the creator.</p>}
        <button type="button" disabled={!available} onClick={() => relic && onStart(relic, effectIndex, `${relic.name} effect ${effectIndex + 1}`)}>Create new template</button>
        <button type="button" disabled={!available || !canCopyIntoDraft} onClick={() => relic && onCopy(relic, effectIndex)}>Copy effect into current draft</button>
        <small>Copies one effect only. Review its IDs, formulas, stack dependencies and validation; other effects and stack tracks are not copied.</small>
      </> : <p>No {name} relics are available.</p>}
    </>}
  </details>;
}

/** Developer-only template authoring. The server turns a template into a
 * separate Soul Relic only when a future tree creator asks it to do so. */
export default function EffectCreatorPage() {
  const [, navigate] = useLocation(); const [store, setStore] = useState<Store | null>(null); const [selected, setSelected] = useState(""); const [draft, setDraft] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const developerMode = getDeveloperMode();
  const [examples, setExamples] = useState<Relic[] | null>(null); const [loadingExamples, setLoadingExamples] = useState(false); const [generatedWarning, setGeneratedWarning] = useState("");
  const parsed = useMemo(() => { try { return { value: JSON.parse(draft) as Record<string, unknown>, error: "" }; } catch (reason) { return { value: null, error: String(reason) }; } }, [draft]);
  const issues = useMemo(() => {
    if (!parsed.value) return [];
    const validationIssues = validateRelicDefinition({ tags: [], tier: "common", ...parsed.value, id: "template-validation", type: "normal", dropRestricted: true });
    if (!Array.isArray(parsed.value.effects) || parsed.value.effects.length !== 1) validationIssues.push({ path: "template.effects", message: "An effect template must contain exactly one effect." });
    return validationIssues;
  }, [parsed.value]);
  const preview = useMemo(() => !issues.length && parsed.value ? normalizeRelicDefinition({ tags: [], tier: "common", ...parsed.value, id: "template-preview", type: "normal", dropRestricted: true }) as Relic : null, [issues.length, parsed.value]);
  async function request(url: string, init: RequestInit = {}) { const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }, cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error([data.error, ...(data.issues ?? []).map((issue: { path: string; message: string }) => `${issue.path}: ${issue.message}`)].filter(Boolean).join("\n")); return data as Store; }
  async function load() { setBusy(true); try { const next = await request("/api/developer/effect-templates"); setStore(next); const first = selected && next.templates[selected] ? selected : Object.keys(next.templates)[0] ?? ""; setSelected(first); setDraft(first ? pretty(next.templates[first]) : ""); setError(""); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  useEffect(() => { if (developerMode) void load(); }, []);
  function select(id: string) { setSelected(id); setDraft(pretty(store?.templates[id] ?? {})); setError(""); }
  async function save() { if (!store || !parsed.value || issues.length) return; setBusy(true); try { const next = await request(selected ? `/api/developer/effect-templates/${encodeURIComponent(selected)}` : "/api/developer/effect-templates", { method: selected ? "PUT" : "POST", body: JSON.stringify({ revision: store.revision, template: parsed.value }) }); setStore(next); const id = String(parsed.value.id); setSelected(id); setDraft(pretty(next.templates[id])); setError(""); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  async function loadExamples() {
    setLoadingExamples(true);
    try {
      const catalog = await import("@shared/relicCatalogDefaults.json");
      const registered = (catalog.default as unknown as Relic[]).filter(relic => relic.type === "normal" || relic.type === "soul");
      let generated: Relic[] = [];
      try {
        const response = await fetch("/api/developer/soul-relics", { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!data.relics || typeof data.relics !== "object" || Array.isArray(data.relics)) throw new Error("Invalid generated Soul relic store");
        generated = Object.values(data.relics).filter((value): value is Relic => !!value && typeof value === "object" && (value as Relic).type === "soul" && typeof (value as Relic).id === "string" && Array.isArray((value as Relic).effects));
        setGeneratedWarning("");
      } catch {
        setGeneratedWarning("Generated Soul relics could not be loaded; registered Soul relics are still available. Refresh the relic list to retry.");
      }
      const registeredIds = new Set(registered.map(relic => relic.id));
      setExamples([...registered, ...generated.filter(relic => !registeredIds.has(relic.id))]); setError("");
    } catch (reason) { setError(String(reason)); } finally { setLoadingExamples(false); }
  }
  function copyExample(source: Relic, index: number) {
    const effect = source.effects[index];
    if (!parsed.value || !effect || !EFFECT_CREATOR_ACTIONS.includes(effect.act)) return;
    if (!window.confirm("Replace this draft's effect and level count with the selected relic effect? Stack tracks and other effects are not copied.")) return;
    setDraft(pretty({ ...parsed.value, maxLevel: getRelicMaxLevel(source), effects: [JSON.parse(JSON.stringify(effect))] }));
    setError("");
  }
  function startFromExample(source: Relic, effectIndex: number, label: string) {
    const effect = source.effects[effectIndex];
    if (!effect || !EFFECT_CREATOR_ACTIONS.includes(effect.act)) return;
    if (draft && !window.confirm("Replace the current draft with a new template? Unsaved changes will be lost.")) return;
    setSelected("");
    setDraft(pretty({ ...blank(), name: label, maxLevel: getRelicMaxLevel(source), effects: [JSON.parse(JSON.stringify(effect))] }));
    setError("");
  }
  async function updateFolders(folders: string[], templateFolders: Record<string, string>) {
    if (!store) return;
    setBusy(true);
    try {
      const next = await request("/api/developer/effect-template-folders", { method: "PUT", body: JSON.stringify({ revision: store.revision, folders, templateFolders }) });
      setStore(next); setError("");
    } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  function createFolder() {
    if (!store) return;
    const name = window.prompt("New folder name")?.trim();
    if (!name) return;
    if (name.length > 80 || name.toLowerCase() === "unfiled" || (store.folders ?? []).includes(name)) { setError("Choose a unique folder name of at most 80 characters; Unfiled is reserved."); return; }
    void updateFolders([...(store.folders ?? []), name], store.templateFolders ?? {});
  }
  function deleteFolder(folder: string) {
    if (!store || !window.confirm(`Delete folder "${folder}"? Its templates will move to Unfiled, not be deleted.`)) return;
    const assignments = Object.fromEntries(Object.entries(store.templateFolders ?? {}).filter(([, value]) => value !== folder));
    void updateFolders((store.folders ?? []).filter(name => name !== folder), assignments);
  }
  function moveTemplate(folder: string) {
    if (!store || !selected) return;
    const assignments = { ...(store.templateFolders ?? {}) };
    if (folder) assignments[selected] = folder; else delete assignments[selected];
    void updateFolders(store.folders ?? [], assignments);
  }
  async function remove() { if (!store || !selected || !window.confirm("Delete this reusable template? Generated Soul Relics will remain independent.")) return; setBusy(true); try { const next = await request(`/api/developer/effect-templates/${encodeURIComponent(selected)}`, { method: "DELETE", body: JSON.stringify({ revision: store.revision }) }); setStore(next); const first = Object.keys(next.templates)[0] ?? ""; setSelected(first); setDraft(first ? pretty(next.templates[first]) : ""); } catch (reason) { setError(String(reason)); } finally { setBusy(false); } }
  if (!developerMode) return <main className="relic-editor-startup"><h1>Developer mode is off</h1><p>Enable Developer Mode to author reusable effect templates.</p><button onClick={() => navigate("/main")}>Back to Main</button></main>;
  return <main className="relic-editor-shell effect-creator"><header className="relic-editor-header"><div><p className="eyebrow">Developer / Authoring</p><h1>Effect Creator</h1><p>Build reusable trigger, action, condition and spell templates with the game’s supported choices.</p></div><button onClick={() => navigate("/main")}>Back to Main</button></header>{error && <pre className="relic-editor-alert error">{error}</pre>}<div className="relic-editor-layout"><aside className="relic-editor-catalog"><button onClick={() => { const next = blank(); setSelected(""); setDraft(pretty(next)); }}><Plus size={14} /> New template</button><button disabled={busy} onClick={() => void load()}>Reload</button><button disabled={busy || !store} onClick={createFolder}>Create folder</button>
      {selected && <label>Move selected template<select disabled={busy} value={store?.templateFolders?.[selected] ?? ""} onChange={event => moveTemplate(event.target.value)}><option value="">Unfiled</option>{(store?.folders ?? []).map(folder => <option key={folder} value={folder}>{folder}</option>)}</select></label>}
      <div className="relic-editor-catalog-list">
        <details><summary>Starter templates</summary>
          {!examples ? <button type="button" disabled={loadingExamples} onClick={() => void loadExamples()}>{loadingExamples ? "Loading…" : "Load starter templates"}</button> : <>
            <small>Each starter copies one normal relic effect into a new draft; review its IDs and dependencies.</small>
            {["Basic", "Combat", "Advanced"].map(group => <details key={group}><summary>{group}</summary>{starters.filter(starter => starter.group === group).map(starter => {
              const source = examples.find(relic => relic.id === starter.relicId && relic.type === "normal");
              const effect = source?.effects[starter.effectIndex];
              return <button type="button" key={`${starter.relicId}-${starter.effectIndex}`} disabled={!effect || !EFFECT_CREATOR_ACTIONS.includes(effect.act)} onClick={() => source && startFromExample(source, starter.effectIndex, starter.label)}>{starter.label}{source ? ` — ${source.name}` : " (source unavailable)"}</button>;
            })}</details>)}
          </>}
        </details>
        <RelicEffectPicker kind="normal" examples={examples} loading={loadingExamples} generatedWarning={generatedWarning} canCopyIntoDraft={!!parsed.value} onLoad={() => void loadExamples()} onCopy={copyExample} onStart={startFromExample} />
        <RelicEffectPicker kind="soul" examples={examples} loading={loadingExamples} generatedWarning={generatedWarning} canCopyIntoDraft={!!parsed.value} onLoad={() => void loadExamples()} onCopy={copyExample} onStart={startFromExample} />
        {["", ...(store?.folders ?? [])].map(folder => {
        const entries = Object.entries(store?.templates ?? {}).filter(([id]) => (store?.templateFolders?.[id] ?? "") === folder);
        return <details key={folder || "unfiled"} open={folder === ""}><summary>{folder || "Unfiled"} ({entries.length})</summary>
          {entries.map(([id, value]) => <button key={id} className={selected === id ? "selected" : ""} onClick={() => select(id)}><strong>{String(value.name ?? id)}</strong><small>{id}</small></button>)}
          {folder && <button disabled={busy} onClick={() => deleteFolder(folder)}>Delete folder</button>}
        </details>;
      })}</div></aside><section className="relic-editor-workspace"><div className="relic-editor-toolbar"><button className="primary" disabled={busy || !parsed.value || !!issues.length} onClick={() => void save()}><Save size={14} /> Save template</button></div>{parsed.value ? <EffectTemplateBuilder template={parsed.value} onChange={next => { setDraft(pretty(next)); setError(""); }} /> : <p>Fix the advanced JSON before returning to the builder.</p>}<details className="relic-editor-template"><summary>Advanced JSON (only for unsupported or experimental fields)</summary><label className="relic-editor-raw-label">Template JSON<textarea spellCheck={false} value={draft} onChange={event => setDraft(event.target.value)} /></label></details><div className="relic-editor-validation"><strong>{parsed.error || issues.length ? "Cannot save" : "Valid template"}</strong><p>{parsed.error}</p>{issues.slice(0, 20).map(issue => <p key={`${issue.path}:${issue.message}`}><code>{issue.path}</code> — {issue.message}</p>)}</div>{selected && <button disabled={busy} onClick={() => void remove()}><Trash2 size={14} /> Delete template</button>}</section><aside className="relic-editor-preview"><h2>Mechanical preview</h2>{preview ? <><h3>{preview.name}</h3><p>{preview.description}</p><RelicStackingDisplay relic={preview} inline />{preview.effects.map((effect, index) => <RelicEffectDisplay key={index} effect={effect} maxLevel={getRelicMaxLevel(preview)} rankMode="inline" showWarnings />)}</> : <p>Fix validation errors to preview the exact existing printer output.</p>}</aside></div></main>;
}
