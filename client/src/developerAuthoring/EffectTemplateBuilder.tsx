import { StructuredJsonEditor, type JsonValue } from "@/components/developer/StructuredJsonEditor";
import {
  ACTION_DEFINITIONS,
  compatibleTriggersForEffect,
  EFFECT_CREATOR_ACTIONS,
  EFFECT_CREATOR_TRIGGERS,
  eventParametersForTrigger,
  authorableTriggersForAction,
  isAuthorableTriggerActionPair,
  TRIGGER_DEFINITIONS,
} from "@shared/effectDefinitionRegistry";
import { RELIC_EDITOR_CONTRACT as contract } from "@shared/relicEditorSchema";
import { useEffect, useState } from "react";

type Template = Record<string, any>;
type Effect = Record<string, any>;

const numeric = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const ranks = (maxLevel: number, first = 1) => Array.from({ length: Math.max(1, maxLevel) }, () => first);
const comparisonOperators = ["gt", "gte", "lt", "lte", "eq", "ne"] as const;

function effectDraft(trigger: string, act: string, levelCount: number): Effect {
  const base: Effect = { trigger, act, parameters: {}, values: ranks(levelCount) };
  if (act === "gainFlatAmountStat") return {
    ...base,
    parameters: { stat: "currentMana" },
  };
  if (act === "addFlatStat") return { ...base, parameters: { stat: "maxHp" } };
  if (act === "giveStatsBasedOnStat") return { ...base, parameters: { statGiven: "maxHp", statBased: "maxMana" } };
  if (["giveStatsBasedOnStack", "modifyHealingBasedOnStack", "grantStacks"].includes(act)) return { ...base, parameters: { stackId: "new-stack" } };
  if (act === "reduceCooldown") return { ...base, parameters: { spellTarget: "allSpells", amountMode: "milliseconds" } };
  if (act === "castSpell") return { ...base, spell: { id: "new-spell", name: "New Spell", type: "projectile", cooldown: ranks(levelCount), targeting: { mode: "nearestEnemy" }, element: "physical", damage: ranks(levelCount), projectileCount: ranks(levelCount) } };
  if (act === "structured") {
    if (trigger === "onBeforeDeath") return { ...base, mechanic: { kind: "preventDeath", group: "deathPrevention", healthPercent: ranks(levelCount, 25), manaPercent: ranks(levelCount, 25), invulnerabilitySeconds: ranks(levelCount, 2), cooldown: ranks(levelCount, 60) } };
    if (trigger === "onDeath") return { ...base, mechanic: { kind: "grantAlliesResource", resource: "health", amount: ranks(levelCount, 25), rangeMeters: 8, includeSelf: false } };
    return { ...base, mechanic: { kind: "firstHitDodge" } };
  }
  if (act === "addHitDamageMark") return { ...base, hitDamage: { id: "new-hit-mark", appliesTo: "any", element: "physical", damageType: "normal", formula: { levels: ranks(levelCount) } } };
  return base;
}

function effectDraftForAction(act: string, levelCount: number, preferredTrigger?: string): Effect {
  const provisional = effectDraft("", act, levelCount);
  const supported = act === "structured"
    ? authorableTriggersForAction(act)
    : compatibleTriggersForEffect({ act: String(provisional.act), mechanic: provisional.mechanic });
  return effectDraft(supported.includes(preferredTrigger ?? "") ? preferredTrigger! : supported[0] ?? "onEquipe", act, levelCount);
}

function conditionDraft(type: string) {
  if (type === "always") return { type, parameters: {} };
  if (type === "statComparison") return { type, parameters: { stat: "currentHp", operator: "lt", number: 50 } };
  if (type === "statIsLessThanNumber") return { type, parameters: { stat: "currentHp", number: 50 } };
  if (type === "counterModulo") return { type, parameters: { counter: "casts", divisor: 5, remainder: 0 } };
  if (type === "spellProjectileSpeedBelowMoveSpeedRatio") return { type, parameters: { speedRatio: 1 } };
  if (type === "spellProjectileSpeedBelowMoveSpeedFormula") return { type, parameters: { speedScale: 1, moveSpeedPower: 1, percentages: [100] } };
  return { type, parameters: { rule: { left: { resource: { scope: "caster", pool: "hp", measure: "missing" } }, op: "gt", right: 0 } } };
}

function TriggerOptions() {
  return <>
    {EFFECT_CREATOR_TRIGGERS.map(trigger => {
      const definition = TRIGGER_DEFINITIONS[trigger];
      const disabled = definition?.status === "unavailable";
      const suffix = definition?.status === "unavailable"
        ? ` — not completed: ${definition.unavailableReason}`
        : definition?.status === "partial" ? ` — limited: ${definition.unavailableReason}` : "";
      return <option key={trigger} value={trigger} disabled={disabled}>{definition?.label ?? trigger}{suffix}</option>;
    })}
  </>;
}

type Variable = { id: string; label: string; description: string; value: Record<string, unknown>; type: "number" | "boolean" };

/** These are the same bounded RuleValue sources the runtime reads.  The
 * selected trigger only contributes its own facts; counters and live resource
 * measurements are always current and therefore stay useful on every trigger. */
function variablesFor(effect: Effect): Variable[] {
  const facts = eventParametersForTrigger(String(effect.trigger)).filter(fact => fact.type === "number" || fact.type === "boolean");
  const eventVariables: Variable[] = facts.map(fact => ({
    id: `event:${fact.id}`, label: fact.label, description: fact.description,
    value: { scope: "event", path: fact.id }, type: fact.type === "boolean" ? "boolean" : "number",
  }));
  const resources: Array<[string, string, string, string]> = [
    ["hp", "missing", "Missing health", "Your maximum HP minus current HP."],
    ["hp", "current", "Current health", "Your current HP."],
    ["hp", "maximum", "Maximum health", "Your maximum HP."],
    ["mana", "missing", "Missing mana", "Your maximum mana minus current mana."],
    ["mana", "current", "Current mana", "Your current mana."],
    ["mana", "maximum", "Maximum mana", "Your maximum mana."],
    ["shield", "current", "Current shield", "Your current universal shield."],
    ["shield", "maximum", "Maximum shield", "Your maximum universal shield."],
  ];
  const resourceVariables = resources.map(([pool, measure, label, description]) => ({
    id: `resource:${pool}:${measure}`, label, description,
    value: { resource: { scope: "caster", pool, measure } }, type: "number" as const,
  }));
  const counterVariables = contract.counterKeys.map(counter => ({
    id: `counter:${counter}`, label: counterLabel(counter),
    description: "A registered counter on the relic owner.",
    value: { counter: { scope: "caster", id: counter } }, type: "number" as const,
  }));
  return [...eventVariables, ...resourceVariables, ...counterVariables];
}

function sameVariable(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function counterLabel(counter: string) {
  const labels: Record<string, string> = {
    "autoAttacksPerformedNumber.thisCreature_all": "Auto attacks — this creature, all time",
    "autoAttacksPerformedNumber.thisRoom": "Auto attacks — this room",
    "autoAttacksPerformedNumber.thisRun": "Auto attacks — this run",
    "autoAttacksPerformedNumber.lastSecond": "Auto attacks — last second",
    "autoAttacksPerformedNumber.last4Seconds": "Auto attacks — last 4 seconds",
    "autoAttacksPerformedNumber.last10Seconds": "Auto attacks — last 10 seconds",
  };
  return labels[counter] ?? counter.replace(/\./g, " · ");
}

function VariableOptions({ variables }: { variables: Variable[] }) {
  const event = variables.filter(variable => variable.id.startsWith("event:"));
  const resources = variables.filter(variable => variable.id.startsWith("resource:"));
  const counters = variables.filter(variable => variable.id.startsWith("counter:"));
  return <>
    {event.length > 0 && <optgroup label="This trigger">{event.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>}
    <optgroup label="Your current resources">{resources.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>
    <optgroup label="Registered counters">{counters.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>
  </>;
}

function RuleVariableCondition({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.condition?.type !== "rule") return null;
  const variables = variablesFor(effect);
  const rule = effect.condition.parameters?.rule;
  const selected = variables.find(variable => sameVariable(variable.value, rule?.left)) ?? variables[0];
  if (!selected) return null;
  const update = (changes: Record<string, unknown>) => onChange({
    ...effect,
    condition: { ...effect.condition, parameters: { ...effect.condition.parameters, rule: { left: selected.value, op: "gt", right: 0, ...rule, ...changes } } },
  });
  return <section className="relic-editor-connection">
    <label>Condition variable
      <select value={selected.id} onChange={event => {
        const variable = variables.find(item => item.id === event.target.value) ?? selected;
        update({ left: variable.value, right: variable.type === "boolean" ? true : 0 });
      }}>
        <VariableOptions variables={variables} />
      </select>
    </label>
    <label>Comparison
      <select value={rule?.op ?? "gt"} onChange={event => update({ op: event.target.value })}>
        {comparisonOperators.map(operator => <option value={operator} key={operator}>{operator}</option>)}
      </select>
    </label>
    <label>Value
      {selected.type === "boolean"
        ? <select value={String(rule?.right ?? true)} onChange={event => update({ right: event.target.value === "true" })}><option value="true">true</option><option value="false">false</option></select>
        : <input type="number" step="any" value={numeric(rule?.right)} onChange={event => update({ right: numeric(event.target.value) })} />}
    </label>
    <small>{selected.description}</small>
  </section>;
}

function DynamicStatSource({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.act !== "giveStatsBasedOnStat") return null;
  const parameters = effect.parameters ?? {};
  return <section className="relic-editor-connection">
    <label>Source variable
      <select value={parameters.statBased ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, statBased: event.target.value } })}>
        {contract.statSources.map(source => <option key={source} value={source}>{source.replace(/\./g, " · ")}</option>)}
      </select>
    </label>
    <small>This live value is recalculated while the relic is equipped. It includes current and missing resources plus every registered counter; use a direct action’s Variable picker for one event’s Overheal, healing, or damage amount.</small>
  </section>;
}

type FormulaMode = "ranks" | "variablePercent" | "variablePlusRanks" | "custom";
function formulaMode(effect: Effect): FormulaMode {
  if (!effect.amount) return "ranks";
  const root = effect.amount;
  if (root?.calc === "divide" && root.values?.[0]?.calc === "multiply") return "variablePercent";
  if (root?.calc === "add") return "variablePlusRanks";
  return "custom";
}
function formulaVariable(effect: Effect) {
  const root = effect.amount;
  return root?.values?.[0]?.calc === "multiply" ? root.values[0].values?.[0] : root?.values?.[0];
}
function variableAmountFormula(source: Record<string, unknown>, values: unknown[], mode: Exclude<FormulaMode, "ranks" | "custom">) {
  const ranks = { levels: values.map(value => numeric(value)) };
  return mode === "variablePlusRanks"
    ? { calc: "add", values: [source, ranks] }
    : { calc: "divide", values: [{ calc: "multiply", values: [source, ranks] }, 100] };
}
/** Direct actions resolve these formulas in their owning runtime handler. */
function FormulaAmount({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (!["addFlatStat", "gainFlatAmountStat", "reduceCooldown"].includes(effect.act)) return null;
  const variables = variablesFor(effect).filter(variable => variable.type === "number");
  const mode = formulaMode(effect);
  const selected = variables.find(variable => sameVariable(variable.value, formulaVariable(effect))) ?? variables[0];
  if (!selected) return null;
  const setMode = (next: FormulaMode) => {
    if (next === "ranks") { const { amount: _amount, ...withoutAmount } = effect; onChange(withoutAmount); return; }
    if (next === "custom") { onChange({ ...effect, amount: { levels: Array.isArray(effect.values) ? effect.values : [0] } }); return; }
    onChange({ ...effect, amount: variableAmountFormula(selected.value, Array.isArray(effect.values) ? effect.values : [0], next) });
  };
  const setVariable = (id: string) => {
    const variable = variables.find(item => item.id === id);
    if (variable && (mode === "variablePercent" || mode === "variablePlusRanks")) onChange({ ...effect, amount: variableAmountFormula(variable.value, Array.isArray(effect.values) ? effect.values : [0], mode) });
  };
  return <section className="relic-editor-connection">
    <label>Amount source
      <select value={mode} onChange={event => setMode(event.target.value as FormulaMode)}>
        <option value="ranks">Rank values</option>
        <option value="variablePercent">Variable × rank %</option>
        <option value="variablePlusRanks">Variable + rank value</option>
        <option value="custom">Custom safe formula</option>
      </select>
    </label>
    {(mode === "variablePercent" || mode === "variablePlusRanks") && <label>Variable
      <select value={selected.id} onChange={event => setVariable(event.target.value)}><VariableOptions variables={variables} /></select>
    </label>}
    <small>{mode === "variablePercent" ? `Each rank value is a percentage of ${selected.label}.` : mode === "variablePlusRanks" ? `Each rank value is added to ${selected.label}.` : mode === "custom" ? "This saved formula is preserved. Choose a simple source above to replace it." : "The rank values below are used directly as the action amount."}</small>
  </section>;
}

function CooldownParameters({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.act !== "reduceCooldown") return null;
  const parameters = effect.parameters ?? {};
  return <section className="relic-editor-connection">
    <label>Cooldown target
      <select value={parameters.spellTarget ?? "allSpells"} onChange={event => onChange({ ...effect, parameters: { ...parameters, spellTarget: event.target.value, ...(event.target.value === "specificSpell" ? {} : { spell: undefined }) } })}>
        <option value="allSpells">All active spell timers</option>
        <option value="lastSpellUsed">Exact last-used spell slot</option>
        <option value="specificSpell">One specific spell ID</option>
      </select>
    </label>
    {parameters.spellTarget === "specificSpell" && <label>Spell ID<input value={parameters.spell ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, spell: event.target.value } })} placeholder="registered-spell-id" /></label>}
    <label>Reduction unit
      <select value={parameters.amountMode ?? "milliseconds"} onChange={event => onChange({ ...effect, parameters: { ...parameters, amountMode: event.target.value } })}>
        <option value="milliseconds">Milliseconds</option>
        <option value="baseCooldownPercent">% of base cooldown</option>
      </select>
    </label>
    <small>Only currently active cooldowns change. Reductions cannot be saved for later; percentage uses the unmodified base cooldown.</small>
  </section>;
}

function CompactRankValues({ values, maxLevel, onChange, minimum }: { values: unknown[]; maxLevel: number; onChange: (next: number[]) => void; minimum?: number }) {
  const normalized = ranks(maxLevel).map((_, index) => numeric(values[index] ?? values[values.length - 1], minimum ?? 0));
  const display = `[${normalized.join(", ")}]`;
  const [draft, setDraft] = useState(display);
  useEffect(() => setDraft(display), [display]);
  const commit = () => {
    try {
      const parsed = JSON.parse(draft);
      if (Array.isArray(parsed) && parsed.every(value => Number.isFinite(Number(value)))) {
        onChange(ranks(maxLevel).map((_, index) => Math.max(minimum ?? -Infinity, numeric(parsed[index] ?? parsed[parsed.length - 1], minimum ?? 0))));
        return;
      }
    } catch { /* Restore the last valid value below. */ }
    setDraft(display);
  };
  return <input aria-label="Rank values" value={draft} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") { event.currentTarget.blur(); } }} placeholder="[0, 0, 0]" />;
}

/** Periodic is not one universal timer: resource pulses own a trigger interval,
 * while automatic spells own their normal ranked spell cooldown. */
function PeriodicTiming({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  if (effect.trigger !== "periodically") return null;
  if (["gainFlatAmountStat", "reduceCooldown"].includes(effect.act)) {
    const enabled = Array.isArray(effect.periodicIntervalSeconds) && effect.periodicIntervalSeconds.length > 0;
    const toggle = (checked: boolean) => {
      if (checked) onChange({ ...effect, periodicIntervalSeconds: ranks(maxLevel, 1), periodicIntervalPolicy: "affected" });
      else onChange(removePeriodicTiming(effect));
    };
    return <section className="relic-editor-template">
      <label className="relic-json-check"><input type="checkbox" checked={enabled} onChange={event => toggle(event.target.checked)} />Use a trigger cooldown</label>
      {enabled && <>
        <label>Cooldown for each level<CompactRankValues values={effect.periodicIntervalSeconds} maxLevel={maxLevel} minimum={0.1} onChange={periodicIntervalSeconds => onChange({ ...effect, periodicIntervalSeconds })} /></label>
        <label className="relic-json-check"><input type="checkbox" checked={effect.periodicIntervalPolicy === "fixed"} onChange={event => onChange({ ...effect, periodicIntervalPolicy: event.target.checked ? "fixed" : "affected" })} />Fixed cooldown (ignore Haste)</label>
      </>}
    </section>;
  }
  if (effect.act === "castSpell" && effect.spell) {
    const spell = effect.spell;
    return <section>
      <label>Spell cooldown for each level<CompactRankValues values={Array.isArray(spell.cooldown) ? spell.cooldown : ranks(maxLevel)} maxLevel={maxLevel} minimum={0.1} onChange={cooldown => onChange({ ...effect, spell: { ...spell, cooldown } })} /></label>
      <label className="relic-json-check"><input type="checkbox" checked={spell.modifierPolicy?.cooldown === "fixed"} onChange={event => onChange({ ...effect, spell: { ...spell, modifierPolicy: { ...spell.modifierPolicy, cooldown: event.target.checked ? "fixed" : "affected" } } })} />Fixed cooldown (ignore Haste and cooldown reduction)</label>
    </section>;
  }
  if (["addFlatStat", "giveStatsBasedOnStat"].includes(effect.act)) return <small>This periodic effect is a continuous equipped modifier, so it has no repeated cooldown.</small>;
  return <small>This periodic mechanic owns its timing in its mechanic payload. Open the action details to edit that supported cooldown.</small>;
}

const repeatableEventTriggers = new Set(["onAutoAttack", "onDash", "onIncomingHit", "onShieldPointsLost", "onSpellCast", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent", "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal", "onDodge", "onBlock", "onKill"]);
function EventCooldown({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  if (!repeatableEventTriggers.has(String(effect.trigger)) || ["castSpell", "addHitDamageMark"].includes(effect.act)) return null;
  const enabled = Array.isArray(effect.internalCooldownSeconds) && effect.internalCooldownSeconds.length > 0;
  const toggle = (checked: boolean) => {
    if (checked) onChange({ ...effect, internalCooldownSeconds: ranks(maxLevel, 1), internalCooldownPolicy: "affected" });
    else {
      const { internalCooldownSeconds: _seconds, internalCooldownPolicy: _policy, ...withoutCooldown } = effect;
      onChange(withoutCooldown);
    }
  };
  return <section className="relic-editor-template">
    <label className="relic-json-check"><input type="checkbox" checked={enabled} onChange={event => toggle(event.target.checked)} />Use an internal cooldown for this effect</label>
    {enabled && <>
      <label>Cooldown for each level<CompactRankValues values={effect.internalCooldownSeconds} maxLevel={maxLevel} minimum={0.1} onChange={internalCooldownSeconds => onChange({ ...effect, internalCooldownSeconds })} /></label>
      <label className="relic-json-check"><input type="checkbox" checked={effect.internalCooldownPolicy === "fixed"} onChange={event => onChange({ ...effect, internalCooldownPolicy: event.target.checked ? "fixed" : "affected" })} />Fixed cooldown (ignore Haste and cooldown reduction)</label>
    </>}
  </section>;
}

function removePeriodicTiming(effect: Effect) {
  const { periodicIntervalSeconds: _interval, periodicIntervalPolicy: _policy, ...withoutTiming } = effect;
  return withoutTiming;
}

function EffectCard({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  const values = Array.isArray(effect.values) ? effect.values : ranks(maxLevel);
  const action = ACTION_DEFINITIONS[effect.act];
  const changeAction = (act: string) => {
    const next = effectDraftForAction(act, maxLevel, effect.trigger);
    onChange({ ...next, condition: effect.condition });
  };
  const changeTrigger = (trigger: string) => onChange(trigger === "periodically" ? { ...effect, trigger } : { ...removePeriodicTiming(effect), trigger });
  const setValues = (nextValues: number[]) => {
    const mode = formulaMode(effect), source = formulaVariable(effect);
    onChange({ ...effect, values: nextValues, amount: (mode === "variablePercent" || mode === "variablePlusRanks") && source ? variableAmountFormula(source, nextValues, mode) : effect.amount });
  };
  const setCondition = (type: string) => onChange(type
    ? { ...effect, condition: conditionDraft(type) }
    : Object.fromEntries(Object.entries(effect).filter(([key]) => key !== "condition")));
  const trigger = TRIGGER_DEFINITIONS[effect.trigger];
  return <details className="relic-editor-template" open>
    <summary>{trigger?.label ?? String(effect.trigger ?? "choose trigger")} → {action?.label ?? String(effect.act ?? "choose action")}</summary>
    <div className="relic-editor-toolbar">
      <p>{effect.act === "dodgeHit" ? "This can only resolve one real incoming hit. It is not a future 100% dodge buff." : action?.description ?? ""}</p>
    </div>
    <div className="relic-editor-connection">
      <label>When / trigger
        <select value={effect.trigger ?? ""} onChange={event => changeTrigger(event.target.value)}>
          <TriggerOptions />
        </select>
      </label>
      <label>Do / action
        <select value={effect.act ?? ""} onChange={event => changeAction(event.target.value)}>
          {EFFECT_CREATOR_ACTIONS.map(act => {
            const definition = ACTION_DEFINITIONS[act];
            const compatible = isAuthorableTriggerActionPair(String(effect.trigger), act);
            const unavailable = definition?.status === "unavailable";
            const note = unavailable ? " — not completed" : compatible ? "" : " — not supported by this trigger";
            return <option key={act} value={act} disabled={unavailable || !compatible}>{definition?.label ?? act}{note}</option>;
          })}
        </select>
      </label>
      <label>Condition
        <select value={effect.condition?.type ?? ""} onChange={event => setCondition(event.target.value)}>
          <option value="">No condition</option>
          {contract.conditions.map(condition => <option key={condition} value={condition}>{condition === "rule" ? "Variable comparison" : condition}</option>)}
        </select>
      </label>
    </div>
    {action?.requiredPayload && <small>This action requires a {action.requiredPayload} payload. Edit it in the expandable details below.</small>}
    {effect.act === "structured" && <small>Structured mechanics are typed game operations. To combine operations, set <code>mechanic.kind</code> to <code>sequence</code>, then add ordered <code>steps</code>; each step has a stable <code>id</code>, optional <code>rules</code>, and one nested typed <code>mechanic</code>. Steps share this effect’s trigger context, run in order, and can nest only four levels deep.</small>}
    <CooldownParameters effect={effect} onChange={onChange} />
    <PeriodicTiming effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <EventCooldown effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <FormulaAmount effect={effect} onChange={onChange} />
    <DynamicStatSource effect={effect} onChange={onChange} />
    <RuleVariableCondition effect={effect} onChange={onChange} />
    <section>
      <label>Rank values<CompactRankValues values={values} maxLevel={maxLevel} onChange={setValues} /></label>
      <small>One number for each level. These are the action’s base values; cooldowns and other ranked settings appear only when that feature is enabled.</small>
    </section>
    <details>
      <summary>Additional supported action settings</summary>
      <p>Only fields already supported by this action are shown here. Use Advanced JSON only for an intentionally unsupported or experimental change.</p>
      <StructuredJsonEditor value={effect as JsonValue} where="template.effects.0" hiddenRootKeys={["trigger","act","values","condition","amount","rules","periodicIntervalSeconds","periodicIntervalPolicy","internalCooldownSeconds","internalCooldownPolicy"]} allowAdd={false} onChange={value => onChange(value as Effect)} />
    </details>
  </details>;
}

/** Form-first authoring UI. Raw JSON remains an escape hatch, not the normal workflow. */
export function EffectTemplateBuilder({ template, onChange }: { template: Template; onChange: (next: Template) => void }) {
  const maxLevel = Math.max(1, Math.floor(numeric(template.maxLevel, 10)));
  const effects = Array.isArray(template.effects) ? template.effects.slice(0, 1) : [];
  const update = (changes: Partial<Template>) => onChange({ ...template, ...changes });
  const resizeRanks = (nextMax: number) => update({
    maxLevel: nextMax,
    effects: effects.map((effect: Effect) => ({
      ...effect,
      values: ranks(nextMax).map((_, index) => effect.values?.[index] ?? effect.values?.[effect.values.length - 1] ?? 0),
      periodicIntervalSeconds: effect.periodicIntervalSeconds
        ? ranks(nextMax).map((_, index) => effect.periodicIntervalSeconds[index] ?? effect.periodicIntervalSeconds[effect.periodicIntervalSeconds.length - 1] ?? 1)
        : undefined,
      internalCooldownSeconds: effect.internalCooldownSeconds
        ? ranks(nextMax).map((_, index) => effect.internalCooldownSeconds[index] ?? effect.internalCooldownSeconds[effect.internalCooldownSeconds.length - 1] ?? 1)
        : undefined,
    })),
  });
  const effect = effects[0] ?? effectDraft("onEquipe", "addFlatStat", maxLevel);
  return <div className="relic-editor-form-builder">
    <section className="relic-editor-template relic-editor-general">
      <h2>General</h2>
      <div className="relic-editor-connection">
        <label>Name<input value={String(template.name ?? "")} onChange={event => update({ name: event.target.value })} /></label>
        <label>Levels<input type="number" min={1} max={64} value={maxLevel} onChange={event => resizeRanks(Math.max(1, Math.min(64, Math.floor(numeric(event.target.value, maxLevel)))))} /></label>
      </div>
      <label>Description<textarea value={String(template.description ?? "")} onChange={event => update({ description: event.target.value })} placeholder="Developer-written flavor text" /></label>
    </section>
    <EffectCard effect={effect} maxLevel={maxLevel} onChange={next => update({ effects: [next] })} />
  </div>;
}
