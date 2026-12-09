import { useState, type CSSProperties } from "react";
import { Film, Play } from "lucide-react";
import { getEffectAnimation, listEffectAnimations } from "@/lib/effectAnimations";

type Draft = Record<string, unknown>;
const isObject = (value: unknown): value is Draft => !!value && typeof value === "object" && !Array.isArray(value);
type Slot = { label: string; parent?: string; field: string; help: string };
const rootSlot: Slot = { label: "Cast animation", field: "animation", help: "The shared cast animation, when used by this spell's runtime path." };

/** Only hide shapes that the guided control can edit without losing additional data. */
export function guidedAnimation(value: unknown): boolean {
  return isObject(value) && typeof value.id === "string" && Object.keys(value).every(key => key === "id" || key === "durationMs") && (value.durationMs === undefined || (typeof value.durationMs === "number" && Number.isFinite(value.durationMs)));
}

function AnimationSlot({ spell, slot, onChange }: { spell: Draft; slot: Slot; onChange: (next: Draft) => void }) {
  const [replay, setReplay] = useState(0);
  const parent = slot.parent ? spell[slot.parent] : spell;
  if (!isObject(parent)) return null;
  const existing = parent[slot.field];
  const usable = existing === undefined || guidedAnimation(existing);
  const animation = isObject(existing) ? existing : undefined;
  const id = typeof animation?.id === "string" ? animation.id : "";
  const definition = getEffectAnimation(id);
  const duration = typeof animation?.durationMs === "number" ? animation.durationMs : undefined;
  function update(value: unknown) {
    if (!isObject(parent)) return;
    const next = { ...parent };
    if (value === undefined) delete next[slot.field]; else next[slot.field] = value;
    onChange(slot.parent ? { ...spell, [slot.parent]: next } : next);
  }
  return <div className="spell-animation-slot">
    <div><h4>{slot.label}</h4><p>{slot.help}</p><code>{slot.parent ? `${slot.parent}.` : ""}{slot.field}</code></div>
    {!usable ? <p className="spell-creator-warning">This value has a different shape. Edit it in the definition or Advanced JSON; it will be preserved.</p> : <>
      <label>Animation ID<select value={id} onChange={event => {
        const nextId = event.target.value;
        if (!nextId) { if (existing !== undefined && !window.confirm(`Remove ${slot.label.toLowerCase()} from this draft?`)) return; update(undefined); }
        else update({ ...(animation ?? {}), id: nextId });
      }}><option value="">Not specified</option>{id && !definition && <option value={id}>{id} (not registered)</option>}{listEffectAnimations().map(item => <option value={item.id} key={item.id}>{item.name} · {item.id}</option>)}</select></label>
      {id && <label>Duration override (milliseconds)<input type="number" min="0" step="1" value={duration ?? ""} placeholder="Use animation default" onChange={event => {
        const text = event.target.value; const next: Draft = { ...animation, id };
        if (text === "") delete next.durationMs;
        else { const number = Number(text); if (!Number.isFinite(number) || number < 0) return; next.durationMs = number; }
        update(next);
      }} /></label>}
      {id && !definition && <p className="spell-creator-warning">This ID is not in the current animation registry. It is preserved; a preview is unavailable. Runtime behavior depends on the spell path.</p>}
      {definition && <div className="spell-animation-sample"><div className="spell-animation-thumb"><img src={definition.asset} alt="" /></div><div><strong>{definition.name}</strong><p>Registered asset · default {definition.durationMs} ms</p><button type="button" onClick={() => setReplay(value => value + 1)}><Play size={16} aria-hidden="true" /> Play visual sample</button></div><div className="spell-animation-stage" aria-hidden="true"><div key={`${id}-${replay}`} className={`spell-animation spell-animation-${definition.type} spell-animation-${definition.id}`} style={{ left: "50%", top: "50%", width: 112, height: 112, "--effect-color": definition.color, "--effect-duration": `${Math.max(80, Math.min(4000, duration ?? definition.durationMs))}ms` } as CSSProperties}><span className="spell-animation-bloom" /><img className="spell-animation-image" src={definition.asset} alt="" /><span className="spell-animation-rim" /></div></div></div>}
    </>}
  </div>;
}

export function SpellVisualEditor({ spell, onChange }: { spell: Draft; onChange: (next: Draft) => void }) {
  const slots: Slot[] = [rootSlot];
  const aura = isObject(spell.aura) ? spell.aura : null;
  const impact = isObject(spell.onImpact) ? spell.onImpact : null;
  const spatial = isObject(spell.spatialProgram) ? spell.spatialProgram : null;
  if (aura && (!("periodicDamage" in aura) || "pulseAnimation" in aura)) slots.push({ label: "Aura pulse animation", parent: "aura", field: "pulseAnimation", help: "Pulse visual for compatible aura paths." });
  if (impact && (impact.type === "area" || "animation" in impact)) slots.push({ label: "Impact animation", parent: "onImpact", field: "animation", help: "Visual used by supported area impact behavior." });
  if (spatial) {
    if (spatial.type === "targetRelic" || "castAnimation" in spatial) slots.push({ label: "Spatial cast animation", parent: "spatialProgram", field: "castAnimation", help: "Used by compatible spatial programs." });
    if (spatial.type === "targetedStrikes" || "targetAnimation" in spatial) slots.push({ label: "Spatial target animation", parent: "spatialProgram", field: "targetAnimation", help: "Used by compatible targeted-strikes programs." });
    if (["targetRelic", "targetedStrikes"].includes(String(spatial.type)) || "animation" in spatial) slots.push({ label: "Spatial animation", parent: "spatialProgram", field: "animation", help: "Meaning depends on the spatial program." });
  }
  return <details className="spell-creator-panel spell-section spell-section-visual" open><summary><span><Film size={18} aria-hidden="true" /> Visuals &amp; animation</span><small>{slots.length} available {slots.length === 1 ? "slot" : "slots"}</small></summary><div className="spell-section-body"><p>Select registered animations for supported paths. If no cast animation is specified, the game may choose a fallback; projectiles can use their own travel visuals. Other visual assets and program-specific settings remain in the definition.</p><p>Samples show the shared visual treatment only—not targeting, timing in combat, projectiles, or special program effects. The combat renderer clamps durations to 80–4000 ms.</p>{slots.map(slot => <AnimationSlot key={`${slot.parent ?? "root"}.${slot.field}`} spell={spell} slot={slot} onChange={onChange} />)}</div></details>;
}
