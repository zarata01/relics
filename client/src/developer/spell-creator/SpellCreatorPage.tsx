import "../shared/authoringPolish.css";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { BookOpen, Clock3, Code2, Download, FolderOpen, Plus, Save, ShieldCheck, Sparkles, Swords, Target, Trash2, WandSparkles } from "lucide-react";
import { SpellVisualEditor, guidedAnimation } from "./SpellVisualEditor";
import { getDeveloperMode } from "@/lib/gameStorage";
import { describeRelicSpell } from "@/lib/relicSpellPrinter";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import { StructuredJsonEditor, type JsonValue } from "@/developer/shared/StructuredJsonEditor";
import { relicSpellSchema } from "@shared/relicEditorSchema";
import "./spellCreator.css";

type SpellDraft = Record<string, unknown>;
type Store = { version: 1; revision: string; updatedAt: string | null; spells: Record<string, SpellDraft> };
type Example = { key: string; label: string; spell: SpellDraft };
type Examples = { skills: Example[]; relics: Example[] };
const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const object = (value: unknown): value is SpellDraft => !!value && typeof value === "object" && !Array.isArray(value);
const newId = () => `spell-draft-${crypto.randomUUID()}`;
const blank = (): SpellDraft => ({ id: newId(), name: "New spell", description: "", type: "projectile", cooldown: [1], targeting: { mode: "nearestEnemy" }, element: "physical", damage: [1], projectileCount: [1] });

const groups = [
  { title: "Targeting & conditions", icon: Target, tone: "target", help: "Who can be targeted and when the spell can activate.", keys: ["targeting", "castCondition", "rules", "resourceSelection", "ai"] },
  { title: "Timing, costs & ranks", icon: Clock3, tone: "timing", help: "Cooldowns, resource costs, ranks and modifier policies.", keys: ["cooldown", "costs", "maxRank", "rankProgression", "modifierPolicy"] },
  { title: "Damage, actions & scaling", icon: Swords, tone: "actions", help: "Damage, effects, ailments, conditional bonuses and scaling.", keys: ["type", "element", "damage", "damages", "damageClass", "secondaryScaling", "effects", "conditionalBonuses", "ailmentChanceBonus", "ailmentEffectBonus", "targetStatusDamageBonus", "burnModifiers", "frozenShatterChance"] },
  { title: "Delivery & behavior", icon: WandSparkles, tone: "delivery", help: "Projectiles, areas, impact, aura and spatial program settings, including their visual assets.", keys: ["delivery", "deliveryProgram", "projectileVisual", "projectileCount", "projectileSpeed", "projectileScale", "projectileAcceleration", "projectileSpread", "scatterAngleDegrees", "projectileWaves", "launchPattern", "automaticProjectileOrigins", "randomScatter", "projectileDirectionChangeDegreesPerSecond", "randomProjectileDirectionChangeDegreesPerSecond", "returning", "pierce", "hits", "hitIntervalSeconds", "radius", "radiusMeters", "distanceUnit", "center", "onImpact", "aura", "spatialProgram", "elementalHit"] },
  { title: "Access & metadata", icon: BookOpen, tone: "access", help: "Unlock and catalog fields where present.", keys: ["access", "unlockedByDefault", "starter", "galleryCategory"] },
];
const identityKeys = ["id", "name", "description"];
function animationHiddenPaths(spell: SpellDraft): Record<string, readonly string[]> {
  const result: Record<string, string[]> = {};
  for (const [parent, keys] of Object.entries({ aura: ["pulseAnimation"], onImpact: ["animation"], spatialProgram: ["animation", "castAnimation", "targetAnimation"] })) {
    const value = spell[parent];
    if (object(value)) {
      const hidden = keys.filter(key => guidedAnimation(value[key]));
      if (hidden.length) result[`relic.spell.${parent}`] = hidden;
    }
  }
  return result;
}
/** A read-only inventory of embedded spell-shaped payloads, including threshold spells. */
function embeddedExamples(relics: unknown[]): Example[] {
  const result: Example[] = [];
  function walk(value: unknown, path: string, ownerId: string, ownerName: string) {
    if (Array.isArray(value)) { value.forEach((item, index) => walk(item, `${path}[${index}]`, ownerId, ownerName)); return; }
    if (!object(value)) return;
    if (typeof value.id === "string" && ["projectile", "aoe", "aura", "instant"].includes(String(value.type)) && "cooldown" in value && object(value.targeting)) {
      result.push({ key: `${ownerId}:${path}`, label: `${ownerName} · ${String(value.name ?? value.id)} (${path})`, spell: value });
    }
    Object.entries(value).forEach(([key, item]) => walk(item, path ? `${path}.${key}` : key, ownerId, ownerName));
  }
  relics.forEach(relic => { if (object(relic) && typeof relic.id === "string") walk(relic, "", relic.id, String(relic.name ?? relic.id)); });
  return result;
}

export default function SpellCreatorPage() {
  const [, navigate] = useLocation();
  const enabled = getDeveloperMode();
  const [store, setStore] = useState<Store | null>(null);
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState(() => pretty(blank()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [examples, setExamples] = useState<Examples | null>(null);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const [skillKey, setSkillKey] = useState("");
  const [relicKey, setRelicKey] = useState("");
  const parsed = useMemo(() => { try { const value: unknown = JSON.parse(draft); return object(value) ? { value, error: "" } : { value: null, error: "A spell draft must be a JSON object." }; } catch (reason) { return { value: null, error: String(reason) }; } }, [draft]);
  const compatibility = useMemo(() => parsed.value ? relicSpellSchema.safeParse(parsed.value) : null, [parsed.value]);
  const description = useMemo(() => {
    if (!compatibility?.success) return null;
    try { return describeRelicSpell(compatibility.data as RelicSpellDefinition, { rankMode: "selected", level: 1 }); } catch { return null; }
  }, [compatibility]);
  const dirty = selected ? draft !== pretty(store?.spells[selected]) : true;
  function mayDiscard() { return !dirty || window.confirm("Discard unsaved changes to this spell draft?"); }
  async function request(url: string, init: RequestInit = {}) {
    const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(String(data.error ?? `Request failed (${response.status})`));
    return data as Store;
  }
  async function reload(confirmDiscard = true) {
    if (confirmDiscard && !mayDiscard()) return;
    setBusy(true);
    try {
      const next = await request("/api/developer/spell-drafts");
      setStore(next);
      const id = selected && next.spells[selected] ? selected : Object.keys(next.spells)[0] ?? "";
      setSelected(id); setDraft(pretty(id ? next.spells[id] : blank())); setError("");
    } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  useEffect(() => { if (enabled) void reload(false); }, []);
  function change(value: SpellDraft) { setDraft(pretty(value)); setError(""); }
  function patch(key: string, value: unknown) { if (parsed.value) change({ ...parsed.value, [key]: value }); }
  function selectDraft(id: string) { if (!mayDiscard()) return; setSelected(id); setDraft(pretty(store?.spells[id])); setError(""); }
  function newDraft() { if (!mayDiscard()) return; setSelected(""); setDraft(pretty(blank())); setError(""); }
  async function save() {
    if (!store || !parsed.value) return;
    setBusy(true);
    try {
      const next = await request(selected ? `/api/developer/spell-drafts/${encodeURIComponent(selected)}` : "/api/developer/spell-drafts", { method: selected ? "PUT" : "POST", body: JSON.stringify({ revision: store.revision, spell: parsed.value }) });
      const id = String(parsed.value.id); setStore(next); setSelected(id); setDraft(pretty(next.spells[id])); setError("");
    } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  async function remove() {
    if (!store || !selected || !window.confirm("Delete this saved spell draft? Existing gameplay spells are not affected.")) return;
    setBusy(true);
    try {
      const next = await request(`/api/developer/spell-drafts/${encodeURIComponent(selected)}`, { method: "DELETE", body: JSON.stringify({ revision: store.revision }) });
      const first = Object.keys(next.spells)[0] ?? ""; setStore(next); setSelected(first); setDraft(pretty(first ? next.spells[first] : blank())); setError("");
    } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  async function loadExamples() {
    setLoadingExamples(true);
    try {
      const [skills, relics] = await Promise.all([import("@/config/spells/index"), import("@shared/relicCatalogDefaults.json")]);
      const registered = Object.entries(skills.default as Record<string, unknown>).flatMap(([id, value]) => object(value) ? [{ key: id, label: `${String(value.name ?? id)} (${id})`, spell: value }] : []);
      setExamples({ skills: registered, relics: embeddedExamples(relics.default as unknown[]) }); setError("");
    } catch (reason) { setError(String(reason)); } finally { setLoadingExamples(false); }
  }
  function copyExample(example: Example | undefined) {
    if (!example || !mayDiscard()) return;
    const copy = JSON.parse(JSON.stringify(example.spell)) as SpellDraft;
    copy.id = newId(); setSelected(""); setDraft(pretty(copy)); setError("");
  }
  function download() {
    if (!parsed.value) return;
    const file = new Blob([pretty(parsed.value) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(file), anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${String(parsed.value.id ?? "spell-draft").replace(/[^a-zA-Z0-9_-]/g, "-")}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  if (!enabled) return <main className="relic-editor-startup"><h1>Developer mode is off</h1><p>Enable Developer Mode to create spell drafts.</p><button onClick={() => navigate("/main")}>Back to Main</button></main>;
  return <main className="relic-editor-shell spell-creator">
    <header className="relic-editor-header"><div><p className="eyebrow">Developer / Authoring</p><h1>Spell Creator</h1><p>Draft spells independently of the live game catalog.</p></div><button onClick={() => { if (mayDiscard()) navigate("/main"); }}>Back to Main</button></header>
    <div className="spell-creator-notice"><strong><Sparkles size={18} aria-hidden="true" /> Draft workspace</strong><span>Saving here does not publish, equip, or make a spell playable. Relic compatibility is checked separately; ordinary spell validation is not available yet.</span></div>
    {error && <pre className="relic-editor-alert error" role="alert">{error}</pre>}
    <div className="relic-editor-layout">
      <aside className="relic-editor-catalog spell-creator-sidebar" aria-label="Spell drafts and examples">
        <button type="button" onClick={newDraft}><Plus size={16} /> New draft</button>
        <button type="button" disabled={busy} onClick={() => void reload()}>Reload drafts</button>
        <h2><FolderOpen size={16} aria-hidden="true" /> Saved drafts</h2>
        <div className="spell-draft-list">{Object.entries(store?.spells ?? {}).length ? Object.entries(store?.spells ?? {}).map(([id, item]) => <button key={id} type="button" className={selected === id ? "selected" : ""} onClick={() => selectDraft(id)}><strong>{String(item.name ?? id)}</strong><small>{id}</small></button>) : <p>No saved drafts yet.</p>}</div>
        <h2><BookOpen size={16} aria-hidden="true" /> Start from an example</h2>
        {!examples ? <button type="button" disabled={loadingExamples} onClick={() => void loadExamples()}>{loadingExamples ? "Loading…" : "Browse existing spells"}</button> : <>
          <label>Registered player and monster skills<select value={skillKey} onChange={event => setSkillKey(event.target.value)}><option value="">Choose a skill</option>{examples.skills.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <button type="button" disabled={!skillKey} onClick={() => copyExample(examples.skills.find(item => item.key === skillKey))}>Copy skill to new draft</button>
          <label>Registered relic spells<select value={relicKey} onChange={event => setRelicKey(event.target.value)}><option value="">Choose a relic spell</option>{examples.relics.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <button type="button" disabled={!relicKey} onClick={() => copyExample(examples.relics.find(item => item.key === relicKey))}>Copy relic spell to new draft</button>
          <small>Copies the original payload with a new draft ID; source content is not modified. Generated and overridden relics are not listed.</small>
        </>}
      </aside>
      <section className="relic-editor-workspace spell-creator-workspace" aria-label="Spell draft editor">
        <div className="spell-creator-toolbar"><div><h2>Spell draft</h2><small>{selected ? "Saved draft" : "New unsaved draft"}{dirty && selected ? " · Unsaved changes" : ""}</small></div><div><button className="primary" disabled={busy || !store || !parsed.value} onClick={() => void save()}><Save size={16} /> Save draft</button><button disabled={!parsed.value} onClick={download}><Download size={16} /> Export JSON</button></div></div>
        {parsed.value ? <>
          <div className="spell-creator-panel"><h3><Sparkles size={18} aria-hidden="true" /> Identity</h3><div className="spell-creator-fields">
            <label>Name<input value={typeof parsed.value.name === "string" ? parsed.value.name : ""} onChange={event => patch("name", event.target.value)} /></label>
            <label>Stable draft ID<input value={typeof parsed.value.id === "string" ? parsed.value.id : ""} readOnly={!!selected} onChange={event => patch("id", event.target.value)} /></label>
            <label className="wide">Description<textarea rows={3} value={typeof parsed.value.description === "string" ? parsed.value.description : ""} onChange={event => patch("description", event.target.value)} /></label>
          </div></div>
          <SpellVisualEditor spell={parsed.value} onChange={change} />
          <div className="spell-definition-heading"><h3>Spell definition</h3><p>Fields are grouped by purpose. Open an object to edit its details, or add a field where needed. Existing spell paths determine what actually works.</p></div>
          {groups.map(group => {
            const Icon = group.icon;
            const keys = Object.keys(parsed.value!).filter(key => group.keys.includes(key));
            return <details key={group.title} className={`spell-creator-panel spell-section spell-section-${group.tone}`} open={keys.length > 0 && ["target", "timing", "actions"].includes(group.tone)}>
              <summary><span><Icon size={18} aria-hidden="true" /> {group.title}</span><small>{keys.length} {keys.length === 1 ? "field" : "fields"}</small></summary>
              <div className="spell-section-body"><p>{group.help}</p>{!keys.length && <p>No fields in this section yet. Add one below if your spell path supports it.</p>}
                <StructuredJsonEditor compactNumberArrays value={parsed.value as JsonValue} onChange={value => { if (object(value)) change(value); }} where="relic.spell" hiddenRootKeys={Object.keys(parsed.value!).filter(key => !group.keys.includes(key))} hiddenKeysByPath={animationHiddenPaths(parsed.value!)} lockRootIdentity={false} />
              </div></details>;
          })}
          {(() => {
            const known = new Set([...identityKeys, ...groups.flatMap(group => group.keys), ...(guidedAnimation(parsed.value!.animation) ? ["animation"] : [])]);
            const extra = Object.keys(parsed.value!).filter(key => !known.has(key));
            return <details className="spell-creator-panel spell-section spell-section-other" open={extra.length > 0}><summary><span><Code2 size={18} aria-hidden="true" /> Other fields</span><small>{extra.length} {extra.length === 1 ? "field" : "fields"}</small></summary><div className="spell-section-body"><p>Preserved fields not assigned to a section. Adding a field does not add runtime support.</p><StructuredJsonEditor compactNumberArrays value={parsed.value as JsonValue} onChange={value => { if (object(value)) change(value); }} where="relic.spell" hiddenRootKeys={Object.keys(parsed.value!).filter(key => known.has(key))} lockRootIdentity={false} /></div></details>;
          })()}
        </> : <p>Fix the JSON below to return to the structured editor.</p>}
        <details className="spell-creator-panel"><summary><Code2 size={18} aria-hidden="true" /> Advanced JSON</summary><label>Complete spell draft<textarea className="spell-creator-json" spellCheck={false} value={draft} onChange={event => { setDraft(event.target.value); setError(""); }} /></label>{parsed.error && <p role="alert">{parsed.error}</p>}</details>
        {selected && <button type="button" disabled={busy} onClick={() => void remove()}><Trash2 size={16} /> Delete draft</button>}
      </section>
      <aside className="relic-editor-preview spell-creator-preview"><h2><ShieldCheck size={18} aria-hidden="true" /> Compatibility</h2><p>Relic spell payload only</p>
        {!parsed.value ? <p>Enter a JSON object to inspect compatibility.</p> : compatibility?.success ? <><strong className="spell-creator-good">Valid relic payload shape</strong><p>This checks the existing schema, not the trigger, required context, or gameplay behavior.</p>{description && <div className="spell-preview-description"><h3>Relic description</h3><p>{description.summary}</p>{description.details.map((text, index) => <p key={index}>{text}</p>)}{description.warnings.map((text, index) => <p key={`warning-${index}`}>{text}</p>)}</div>}</> : <><strong className="spell-creator-warning">Not a valid relic payload</strong><p>Ordinary skills may use fields outside the relic schema. They can still be saved as drafts.</p>{compatibility?.error.issues.slice(0, 8).map((issue, index) => <p key={index}><code>{issue.path.join(".") || "spell"}</code> — {issue.message}</p>)}{(compatibility?.error.issues.length ?? 0) > 8 && <p>More compatibility issues are present.</p>}</>}
        <hr /><h3>Not yet available</h3><p>Publishing to the game, ID-based casts from relics, general formula arguments, and live combat simulation.</p>
      </aside>
    </div>
  </main>;
}
