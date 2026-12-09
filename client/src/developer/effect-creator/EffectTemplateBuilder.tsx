import { StructuredJsonEditor, type JsonValue } from "@/developer/shared/StructuredJsonEditor";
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
import React, { useEffect, useState } from "react";
import { mechanicDraft } from "./mechanicDrafts";
import { rulesAreUsed } from "@/lib/relicEffects/printer";
import type { RelicEffect } from "@/lib/relicTypes";

type Template = Record<string, any>;
type Effect = Record<string, any>;

const numeric = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const ranks = (maxLevel: number, first = 1) => Array.from({ length: Math.max(1, maxLevel) }, () => first);
const comparisonOperators = ["gt", "gte", "lt", "lte", "eq", "ne"] as const;

export function effectDraft(trigger: string, act: string, levelCount: number): Effect {
  const base: Effect = { trigger, act, parameters: {}, values: ranks(levelCount) };
  if (act === "gainFlatAmountStat") return {
    ...base,
    parameters: { stat: "currentMana" },
  };
  if (act === "addFlatStat") return { ...base, parameters: { stat: "maxHp" } };
  if (act === "giveStatsBasedOnStat") return { ...base, parameters: { statGiven: "maxHp", statBased: "maxMana", operation: "multiply", operationParameter: 1 } };
  if (act === "grantStacks") return { ...base, parameters: { stackId: "new-stack", stackRelicId: "" } };
  if (act === "giveStatsBasedOnStack") return { ...base, parameters: { stackId: "new-stack", statGiven: trigger === "onEquipe" ? "maxHp" : "currentMana", operation: "multiply" } };
  if (act === "modifyHealingBasedOnStack") return { ...base, parameters: { stackId: "new-stack", healingMode: "increase" } };
  if (act === "reduceCooldown") return { ...base, parameters: { spellTarget: "allSpells", amountMode: "milliseconds" } };
  if (act === "castSpell") return { ...base, spell: { id: "new-spell", name: "New Spell", type: "projectile", cooldown: ranks(levelCount), targeting: { mode: "nearestEnemy" }, element: "physical", damage: ranks(levelCount), projectileCount: ranks(levelCount) } };
  if (act === "structured") {
    const kind = trigger === "onBeforeDeath" ? "preventDeath" : trigger === "onDeath" ? "grantAlliesResource" : trigger === "onIncomingHit" ? "firstHitDodge" : trigger === "periodically" ? "maintainStatFormula" : "gainResourceByFormula";
    return { ...base, mechanic: mechanicDraft(kind, levelCount, trigger) };
  }
  if (act === "addHitDamageMark") return { ...base, hitDamage: { id: "new-hit-mark", appliesTo: "any", element: "physical", damageType: "normal", formula: { levels: ranks(levelCount) } } };
  return base;
}

function effectDraftForAction(act: string, levelCount: number, preferredTrigger?: string): Effect {
  const provisional = effectDraft("", act, levelCount);
  const supported = act === "grantStacks"
    ? contract.stackBasedResourceTriggers
    : act === "structured"
    ? authorableTriggersForAction(act)
    : compatibleTriggersForEffect({ act: String(provisional.act), mechanic: provisional.mechanic });
  return effectDraft(supported.includes(preferredTrigger ?? "") ? preferredTrigger! : supported[0] ?? "onEquipe", act, levelCount);
}

function conditionDraft(type: string) {
  if (type === "always") return { type, parameters: {} };
  if (type === "statComparison") return { type, parameters: { stat: "currentHp", operator: "lt", number: 50 } };
  if (type === "statIsLessThanNumber") return { type, parameters: { stat: "currentHp", number: 50 } };
  if (type === "counterModulo") return { type, parameters: { counter: contract.counterKeys[0], divisor: 5, remainder: 0 } };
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
  const absorbedPowerVariables: Variable[] = contract.elements.flatMap(element => (["current", "maximum"] as const).map(measure => ({
    id: `resource:absorbedPower:${element}:${measure}`,
    label: `${element} absorbed power — ${measure}`,
    description: `The owner's ${measure} absorbed power for ${element}.`,
    value: { resource: { scope: "caster", pool: "absorbedPower", element, measure } },
    type: "number" as const,
  })));
  const statVariables: Variable[] = contract.statPaths.map(path => ({
    id: `stat:${path}`, label: path.replace(/\./g, " · "),
    description: "The current value of this registered creature stat.",
    value: { scope: "caster", path }, type: "number",
  }));
  const counterVariables = contract.counterKeys.map(counter => ({
    id: `counter:${counter}`, label: counterLabel(counter),
    description: "A registered counter on the relic owner.",
    value: { counter: { scope: "caster", id: counter } }, type: "number" as const,
  }));
  return [...eventVariables, ...resourceVariables, ...absorbedPowerVariables, ...statVariables, ...counterVariables];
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
  const stats = variables.filter(variable => variable.id.startsWith("stat:"));
  const counters = variables.filter(variable => variable.id.startsWith("counter:"));
  return <>
    {event.length > 0 && <optgroup label="This trigger">{event.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>}
    <optgroup label="Your current resources">{resources.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>
    <optgroup label="Your stats">{stats.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>
    <optgroup label="Registered counters">{counters.map(variable => <option value={variable.id} key={variable.id}>{variable.label}</option>)}</optgroup>
  </>;
}

function RuleVariableCondition({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.condition?.type !== "rule") return null;
  const variables = variablesFor(effect);
  const rule = effect.condition.parameters?.rule;
  const selected = variables.find(variable => sameVariable(variable.value, rule?.left));
  if (!selected || !comparisonOperators.includes(rule?.op) || typeof rule?.right !== selected.type) {
    return <small>This condition is advanced or uses a variable unavailable for the selected trigger. It is preserved in Advanced JSON; the simple controls cannot safely edit it.</small>;
  }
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
  const destinationChoices = contract.statPaths.filter(path => !path.split(".").some(part => part.startsWith("current")));
  const sourceChoices = contract.statSources.filter(source => source !== "shielded" && source !== "attackSpeedIncreasePercent" && !/\.(?:totalResistance|cappedResistance)$/.test(source));
  return <section className="relic-editor-connection">
    <label>Stat to grant
      <select value={parameters.statGiven ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, statGiven: event.target.value } })}>
        {!destinationChoices.includes(parameters.statGiven) && <option value={parameters.statGiven ?? ""}>{parameters.statGiven || "Choose a stat"} (saved)</option>}
        {destinationChoices.map(stat => <option key={stat} value={stat}>{stat.replace(/\./g, " · ")}</option>)}
      </select>
    </label>
    <label>Source variable
      <select value={parameters.statBased ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, statBased: event.target.value } })}>
        {!sourceChoices.includes(parameters.statBased) && <option value={parameters.statBased ?? ""}>{parameters.statBased || "Choose a source"} (saved)</option>}
        {sourceChoices.map(source => <option key={source} value={source}>{source.replace(/\./g, " · ")}</option>)}
      </select>
    </label>
    <label>Calculation
      <select value={parameters.operation ?? "multiply"} onChange={event => onChange({ ...effect, parameters: { ...parameters, operation: event.target.value, ...(event.target.value === "perMissingStatStep" && !parameters.step ? { step: 100 } : {}) } })}>
        <option value="multiply">Source × coefficient</option>
        <option value="perMissingStatStep">For each complete source step</option>
      </select>
    </label>
    {parameters.operation === "perMissingStatStep" && <label>Source step size
      <input type="number" min="1" step="any" value={parameters.step ?? 100} onChange={event => onChange({ ...effect, parameters: { ...parameters, step: numeric(event.target.value, 100) } })} />
    </label>}
    <label>Coefficient type
      <select value={typeof parameters.operationParameter === "string" ? "variable" : "number"} onChange={event => onChange({ ...effect, parameters: { ...parameters, operationParameter: event.target.value === "variable" ? sourceChoices[0] : 1 } })}>
        <option value="number">Number</option><option value="variable">Variable</option>
      </select>
    </label>
    <label>Coefficient
      {typeof parameters.operationParameter === "string" ? <select value={parameters.operationParameter} onChange={event => onChange({ ...effect, parameters: { ...parameters, operationParameter: event.target.value } })}>
        {!sourceChoices.includes(parameters.operationParameter) && <option value={parameters.operationParameter}>{parameters.operationParameter} (saved)</option>}
        {sourceChoices.map(source => <option key={source} value={source}>{source.replace(/\./g, " · ")}</option>)}
      </select> : <input type="number" step="any" value={parameters.operationParameter ?? 0} onChange={event => onChange({ ...effect, parameters: { ...parameters, operationParameter: numeric(event.target.value) } })} />}
    </label>
    <small>Rank values scale the calculated result as percentages.</small>
    {effect.trigger !== "periodically" && <small>This action is a maintained modifier only on the periodic path. Other trigger paths do not provide that continuous behavior.</small>}
  </section>;
}

type FormulaMode = "ranks" | "variablePercent" | "variablePlusRanks" | "custom";
function formulaMode(effect: Effect): FormulaMode {
  if (effect.amount === undefined) return "ranks";
  const root = effect.amount;
  const source = root?.calc === "divide" ? root.values?.[0]?.values?.[0] : root?.values?.[0];
  if (source && Array.isArray(effect.values)) {
    if (sameVariable(root, variableAmountFormula(source, effect.values, "variablePercent"))) return "variablePercent";
    if (sameVariable(root, variableAmountFormula(source, effect.values, "variablePlusRanks"))) return "variablePlusRanks";
  }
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
  const matchingVariable = variables.find(variable => sameVariable(variable.value, formulaVariable(effect)));
  const selected = matchingVariable ?? variables[0];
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
      <select value={matchingVariable?.id ?? "__unavailable__"} onChange={event => setVariable(event.target.value)}>
        {!matchingVariable && <option value="__unavailable__" disabled>Saved variable unavailable for this trigger</option>}
        <VariableOptions variables={variables} />
      </select>
    </label>}
    <small>{(mode === "variablePercent" || mode === "variablePlusRanks") && !matchingVariable ? "The saved variable is preserved but is not available for this trigger. Choose a supported variable or restore its original trigger." : mode === "variablePercent" ? `Each rank value is a percentage of ${selected.label}.` : mode === "variablePlusRanks" ? `Each rank value is added to ${selected.label}.` : mode === "custom" ? "This saved formula is preserved. Edit it in Advanced JSON, or choose a simple source above to replace it." : "The rank values below are used directly as the action amount."}</small>
  </section>;
}

function DirectStatTarget({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (!["addFlatStat", "gainFlatAmountStat"].includes(effect.act)) return null;
  const parameters = effect.parameters ?? {};
  const selected = parameters.stat ?? parameters.statGiven ?? "";
  const regularStats = contract.statPaths.filter(path => !path.split(".").some(part => part.startsWith("current")));
  const choices = effect.act === "gainFlatAmountStat"
    ? [...regularStats, "currentHp", "currentMana", "currentShield", "currentSpellShields", ...contract.resourceStatAliases]
    : regularStats;
  return <section className="relic-editor-connection">
    <label>Stat or current resource to gain
      <select value={selected} onChange={event => onChange({ ...effect, parameters: { ...parameters, stat: event.target.value } })}>
        {!choices.includes(selected) && <option value={selected}>{selected || "Choose a destination"}</option>}
        {choices.map(stat => <option key={stat} value={stat}>{stat.replace(/\./g, " · ")}</option>)}
      </select>
    </label>
    {effect.act === "addFlatStat" && <small>Use the direct gain action for current resources; a flat stat modifier is not a resource restore.</small>}
    {effect.act === "gainFlatAmountStat" && effect.trigger === "onEquipe" && !["currentHp", "currentMana", "currentShield", "currentSpellShields", ...contract.resourceStatAliases].includes(selected) && <small>For an equipped regular stat bonus, use Add flat stat so removal can reverse the contribution.</small>}
    <small>Absorbed power is currently restored by the structured resource mechanic, not this direct destination selector.</small>
  </section>;
}

function StackGrantParameters({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.act !== "grantStacks") return null;
  const parameters = effect.parameters ?? {};
  return <section className="relic-editor-connection">
    <label>Recipient relic ID
      <input value={parameters.stackRelicId ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, stackRelicId: event.target.value } })} placeholder="recipient-relic-id" />
    </label>
    <label>Stack ID
      <input value={parameters.stackId ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, stackId: event.target.value } })} placeholder="stack-id" />
    </label>
    <small>Rank values below are whole stack counts. The recipient relic must be equipped and have that enabled completed-stack ID; its cap applies. Contributions belong to the granting relic.</small>
  </section>;
}

function StackBasedParameters({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.act !== "giveStatsBasedOnStack") return null;
  const parameters = effect.parameters ?? {};
  const isEquip = effect.trigger === "onEquipe";
  const destinations = isEquip
    ? contract.statPaths.filter(path => !path.split(".").some(part => part.startsWith("current")))
    : contract.stackBasedResourceStats;
  const destination = parameters.statGiven ?? "";
  const operation = parameters.operation ?? "";
  const set = (key: string, value: string) => onChange({ ...effect, parameters: { ...parameters, [key]: value } });
  const setSourceRelic = (value: string) => {
    const next = { ...parameters };
    if (value) next.stackRelicId = value;
    else delete next.stackRelicId;
    onChange({ ...effect, parameters: next });
  };
  return <section className="relic-editor-connection">
    <label>Completed stack ID
      <input value={parameters.stackId ?? ""} onChange={event => set("stackId", event.target.value)} placeholder="stack-id" />
    </label>
    <label>Source relic ID (optional)
      <input value={parameters.stackRelicId ?? ""} onChange={event => setSourceRelic(event.target.value)} placeholder="Blank: all contributions to this stack ID" />
    </label>
    <label>{isEquip ? "Reversible stat to grant" : "Current resource to restore"}
      <select value={destination} onChange={event => set("statGiven", event.target.value)}>
        {!destinations.includes(destination) && <option value={destination} disabled>{destination ? `${destination} — not valid for this trigger` : "Choose a destination"}</option>}
        {destinations.map(stat => <option key={stat} value={stat}>{stat.replace(/\./g, " · ")}</option>)}
      </select>
    </label>
    <label>Calculation
      <select value={operation} onChange={event => set("operation", event.target.value)}>
        {operation !== "multiply" && <option value={operation} disabled>{operation ? `${operation} — not supported` : "Choose an operation"}</option>}
        <option value="multiply">Completed stacks × rank value</option>
      </select>
    </label>
    <small>{isEquip
      ? "Maintains a reversible stat contribution while equipped, updated as completed stacks change."
      : "Restores the selected current resource when this supported event occurs; it does not consume stacks."} Rank values are literal units per completed stack, not percentages.</small>
    <small>Leave the source relic ID blank to read the shared stack ID across contributors, or enter a relic ID to restrict the source. Changing trigger does not rewrite an existing destination.</small>
  </section>;
}

function OtherConditionParameters({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  const condition = effect.condition;
  if (!condition || condition.type === "rule" || condition.type === "always") return null;
  return <details className="relic-editor-template" open>
    <summary>Condition parameters</summary>
    <StructuredJsonEditor compactNumberArrays value={(condition.parameters ?? {}) as JsonValue} where="template.effects.0.condition.parameters" allowAdd={false}
      onChange={parameters => onChange({ ...effect, condition: { ...condition, parameters } })} />
  </details>;
}

/** Effect-level rules are separate from the legacy condition; both must pass. */
function EffectRules({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  const used = rulesAreUsed(effect as RelicEffect);
  if (!effect.rules && !used) return null;
  if (!effect.rules) return <button type="button" onClick={() => onChange({ ...effect, rules: { left: { resource: { scope: "caster", pool: "hp", measure: "percent" } }, op: "lt", right: 50 } })}>Add effect rule</button>;
  return <details className="relic-editor-template" open>
    <summary>Effect rule</summary>
    {!used && <p className="relic-editor-alert error">This action and trigger do not currently evaluate this rule. It is preserved, but will not gate the effect.</p>}
    <StructuredJsonEditor compactNumberArrays value={effect.rules as JsonValue} where="template.effects.0.rules" lockRootIdentity={false} allowAdd={false} onChange={rules => onChange({ ...effect, rules })} />
    <button type="button" onClick={() => { if (window.confirm("Remove this effect rule?")) { const { rules: _rules, ...rest } = effect; onChange(rest); } }}>Remove effect rule</button>
  </details>;
}

function StructuredMechanicParameters({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  if (effect.act !== "structured") return null;
  const mechanic = effect.mechanic;
  const kind = mechanic?.kind ?? "";
  const defaults = mechanicDraft(kind, maxLevel, String(effect.trigger));
  const missingFields = defaults ? Object.keys(defaults).filter(key => mechanic?.[key] === undefined) : [];
  const chooseKind = (nextKind: string) => {
    if (nextKind === kind) return;
    if (mechanic && !window.confirm("Replace this mechanic and its settings with a new draft?")) return;
    const next = mechanicDraft(nextKind, maxLevel, String(effect.trigger));
    if (next) onChange({ ...effect, mechanic: next });
  };
  const updateResource = (resource: string) => {
    const next = { ...mechanic, resource };
    if (resource === "absorbedPower") next.element = mechanic.element ?? contract.elements[0];
    else delete next.element;
    onChange({ ...effect, mechanic: next });
  };
  return <details className="relic-editor-template" open>
    <summary>Structured mechanic parameters</summary>
    <label>Mechanic
      <select value={kind} onChange={event => chooseKind(event.target.value)}>
        {!contract.mechanicKinds.includes(kind) && <option value={kind} disabled>{kind || "Choose a mechanic"}</option>}
        {contract.mechanicKinds.map(option => <option value={option} key={option}>{option}</option>)}
      </select>
    </label>
    {kind === "gainResourceByFormula" && <div className="relic-editor-connection">
      <label>Resource
        <select value={mechanic.resource} onChange={event => updateResource(event.target.value)}>{contract.resourceActionPools.map(resource => <option key={resource} value={resource}>{resource}</option>)}</select>
      </label>
      {mechanic.resource === "absorbedPower" && <label>Absorbed power element
        <select value={mechanic.element ?? ""} onChange={event => onChange({ ...effect, mechanic: { ...mechanic, element: event.target.value } })}>
          {!mechanic.element && <option value="" disabled>Choose an element</option>}
          {contract.elements.map(element => <option key={element} value={element}>{element}</option>)}
        </select>
      </label>}
    </div>}
    {mechanic && <StructuredJsonEditor compactNumberArrays value={mechanic as JsonValue} where="template.effects.0.mechanic"
      hiddenRootKeys={kind === "gainResourceByFormula" ? ["kind", "resource", "element"] : ["kind"]}
      lockRootIdentity={false} allowAdd={false} onChange={next => onChange({ ...effect, mechanic: next })} />}
    {missingFields.length > 0 && <button type="button" onClick={() => onChange({ ...effect, mechanic: { ...Object.fromEntries(missingFields.map(key => [key, defaults![key]])), ...mechanic } })}>Restore missing draft fields</button>}
    {kind === "sequence" && <small>Sequence steps use typed nested mechanics. Changing a nested kind does not create its required fields; edit those through Advanced JSON.</small>}
  </details>;
}

function HitMarkPayloadParameters({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  if (effect.act !== "addHitDamageMark") return null;
  const mark = effect.hitDamage;
  if (!mark) return <button type="button" onClick={() => onChange({ ...effect, hitDamage: effectDraft(effect.trigger, "addHitDamageMark", maxLevel).hitDamage })}>Add missing hit-damage payload</button>;
  const defaults = effectDraft(effect.trigger, "addHitDamageMark", maxLevel).hitDamage;
  const missing = Object.keys(defaults).filter(key => mark[key] === undefined);
  return <details className="relic-editor-template" open>
    <summary>Hit-damage mark parameters</summary>
    <StructuredJsonEditor compactNumberArrays value={mark as JsonValue} where="template.effects.0.hitDamage" lockRootIdentity={false} allowAdd={false} onChange={next => onChange({ ...effect, hitDamage: next })} />
    {missing.length > 0 && <button type="button" onClick={() => onChange({ ...effect, hitDamage: { ...Object.fromEntries(missing.map(key => [key, defaults[key]])), ...mark } })}>Restore missing required fields</button>}
    {!mark.counter && <button type="button" onClick={() => onChange({ ...effect, hitDamage: { ...mark, counter: { key: "landedAutoHits", scope: "sameTarget", divisor: 3, remainder: 0 } } })}>Add landed-hit counter</button>}
    <small>The counter draft follows the existing Silver Bolts pattern. Formulas and other advanced rule shapes can be edited in Advanced JSON.</small>
  </details>;
}

function SpellPayloadParameters({ effect, maxLevel, onChange }: { effect: Effect; maxLevel: number; onChange: (next: Effect) => void }) {
  const [field, setField] = useState("radius");
  if (effect.act !== "castSpell") return null;
  const spell = effect.spell;
  if (!spell) return <button type="button" onClick={() => onChange({ ...effect, spell: effectDraft(effect.trigger, "castSpell", maxLevel).spell })}>Add missing spell payload</button>;
  const spellDefaults = effectDraft(effect.trigger, "castSpell", maxLevel).spell;
  const missingRequired = ["id", "name", "type", "cooldown", "targeting"].filter(key => spell[key] === undefined);
  const optionalFields: Record<string, () => unknown> = {
    damage: () => ranks(maxLevel),
    projectileCount: () => ranks(maxLevel),
    radius: () => ranks(maxLevel, 3),
    hits: () => ranks(maxLevel),
    hitIntervalSeconds: () => 1,
    center: () => "caster",
    delivery: () => ({ origin: "caster", speed: 1 }),
    aura: () => ({ durationSeconds: ranks(maxLevel, 5), tickIntervalSeconds: 1 }),
    modifierPolicy: () => ({ cooldown: "affected", projectileCount: "affected" }),
  };
  const missing = Object.keys(optionalFields).filter(key => spell[key] === undefined);
  const selected = missing.includes(field) ? field : missing[0];
  const damage = spell.damage;
  const damageMode = typeof damage === "number" || Array.isArray(damage) ? "flat" : damage && typeof damage === "object" && typeof damage.context === "string" ? "context" : damage && typeof damage === "object" && typeof damage.stat === "string" ? "stat" : "other";
  const changeDamageMode = (mode: string) => {
    if (mode === damageMode || !window.confirm("Replace the current spell damage calculation?")) return;
    const next = mode === "stat" ? { stat: "maxHp", percentages: ranks(maxLevel, 10) } : mode === "context" ? { context: "consumedResource", percentages: ranks(maxLevel, 10) } : ranks(maxLevel);
    onChange({ ...effect, spell: { ...spell, damage: next } });
  };
  return <details className="relic-editor-template" open>
    <summary>Spell parameters</summary>
    {damage !== undefined && <label>Damage calculation
      <select value={damageMode} onChange={event => changeDamageMode(event.target.value)}>
        {damageMode === "other" && <option value="other" disabled>Existing advanced calculation</option>}
        <option value="flat">Flat damage</option><option value="stat">Percentage of a stat or stack count</option><option value="context">Percentage of spell context</option>
      </select>
    </label>}
    {damageMode === "context" && <small>The selected spell context must be supplied by the cast; unavailable values do not produce damage.</small>}
    {(damageMode === "stat" || damageMode === "context") && !damage.flat && <button type="button" onClick={() => onChange({ ...effect, spell: { ...spell, damage: { ...damage, flat: ranks(maxLevel, 0) } } })}>Add flat damage by rank</button>}
    <StructuredJsonEditor compactNumberArrays value={spell as JsonValue} where="template.effects.0.spell" lockRootIdentity={false} allowAdd={false} onChange={next => onChange({ ...effect, spell: next })} />
    {missingRequired.length > 0 && <button type="button" onClick={() => onChange({ ...effect, spell: { ...Object.fromEntries(missingRequired.map(key => [key, spellDefaults[key]])), ...spell } })}>Restore missing required fields</button>}
    {missing.length > 0 && <div className="relic-editor-connection">
      <label>Add a supported spell setting
        <select value={selected} onChange={event => setField(event.target.value)}>{missing.map(key => <option value={key} key={key}>{key}</option>)}</select>
      </label>
      <button type="button" onClick={() => onChange({ ...effect, spell: { ...spell, [selected]: optionalFields[selected]() } })}>Add setting</button>
    </div>}
    <small>Aura spells require aura timing. Other optional or more complex spell fields remain editable in Advanced JSON; adding a setting never removes existing spell data.</small>
  </details>;
}

function CooldownParameters({ effect, onChange }: { effect: Effect; onChange: (next: Effect) => void }) {
  if (effect.act !== "reduceCooldown") return null;
  const parameters = effect.parameters ?? {};
  const target = parameters.spellTarget ?? (parameters.spell === "last" ? "lastSpellUsed" : parameters.spell && parameters.spell !== "all" ? "specificSpell" : "allSpells");
  return <section className="relic-editor-connection">
    <label>Cooldown target
      <select value={target} onChange={event => onChange({ ...effect, parameters: { ...parameters, spellTarget: event.target.value, ...(event.target.value === "specificSpell" ? {} : { spell: undefined }), ...(event.target.value === "spellSlot" ? { spellSlot: parameters.spellSlot ?? 1 } : { spellSlot: undefined }) } })}>
        <option value="allSpells">All active spell timers</option>
        <option value="lastSpellUsed">Exact last-used spell slot</option>
        <option value="specificSpell">One specific spell ID</option>
        <option value="spellSlot">Ordinary spell slot 1–5</option>
      </select>
    </label>
    {target === "specificSpell" && <label>Spell ID<input value={parameters.spell ?? ""} onChange={event => onChange({ ...effect, parameters: { ...parameters, spell: event.target.value } })} placeholder="registered-spell-id" /></label>}
    {parameters.spellTarget === "spellSlot" && <label>Spell slot<select value={parameters.spellSlot ?? 1} onChange={event => onChange({ ...effect, parameters: { ...parameters, spellSlot: Number(event.target.value) } })}>{[1, 2, 3, 4, 5].map(slot => <option key={slot} value={slot}>{slot}</option>)}</select></label>}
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

function authoringPairIsSupported(trigger: string, action: string) {
  return action === "grantStacks"
    ? contract.stackBasedResourceTriggers.includes(trigger)
    : isAuthorableTriggerActionPair(trigger, action);
}

const controlledParameters: Record<string, string[]> = { addFlatStat: ["stat", "statGiven"], gainFlatAmountStat: ["stat"], giveStatsBasedOnStat: ["statGiven", "statBased", "operation", "operationParameter", "step"], giveStatsBasedOnStack: ["statGiven", "stackId", "stackRelicId", "operation"], grantStacks: ["stackId", "stackRelicId"], reduceCooldown: ["spellTarget", "spell", "spellSlot", "amountMode"] };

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
  const hiddenEffectFields = ["trigger","act","values","condition","amount","rules","periodicIntervalSeconds","periodicIntervalPolicy","internalCooldownSeconds","internalCooldownPolicy",...(effect.act === "structured" ? ["mechanic"] : []),...(effect.act === "castSpell" ? ["spell"] : []),...(effect.act === "addHitDamageMark" ? ["hitDamage"] : [])];
  const hasExtraParameters = Object.keys(effect.parameters ?? {}).some(key => !(controlledParameters[effect.act] ?? []).includes(key));
  if (!hasExtraParameters) hiddenEffectFields.push("parameters");
  const hasExtraSettings = Object.keys(effect).some(key => !hiddenEffectFields.includes(key));
  return <details className="relic-editor-template" open>
    <summary>{trigger?.label ?? String(effect.trigger ?? "choose trigger")} → {action?.label ?? String(effect.act ?? "choose action")}</summary>
    <div className="relic-editor-toolbar">
      <p>{effect.act === "dodgeHit" ? "This can only resolve one real incoming hit. It is not a future 100% dodge buff." : action?.description ?? ""}</p>
    </div>
    {!authoringPairIsSupported(String(effect.trigger), String(effect.act)) && <p className="relic-editor-alert error">This trigger and action combination is not supported by the current authoring contract. Select a supported trigger or action.</p>}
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
            const compatible = authoringPairIsSupported(String(effect.trigger), act);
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
    <CooldownParameters effect={effect} onChange={onChange} />
    <PeriodicTiming effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <EventCooldown effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <DirectStatTarget effect={effect} onChange={onChange} />
    <StackGrantParameters effect={effect} onChange={onChange} />
    <StackBasedParameters effect={effect} onChange={onChange} />
    <StructuredMechanicParameters effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <SpellPayloadParameters effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <HitMarkPayloadParameters effect={effect} maxLevel={maxLevel} onChange={onChange} />
    <FormulaAmount effect={effect} onChange={onChange} />
    <DynamicStatSource effect={effect} onChange={onChange} />
    <RuleVariableCondition effect={effect} onChange={onChange} />
    <EffectRules effect={effect} onChange={onChange} />
    <OtherConditionParameters effect={effect} onChange={onChange} />
    <section>
      <label>{effect.act === "giveStatsBasedOnStack" ? "Units per completed stack, by rank" : effect.act === "grantStacks" ? "Stacks granted, by rank" : "Rank values"}<CompactRankValues values={values} maxLevel={maxLevel} onChange={setValues} /></label>
      <small>{effect.act === "giveStatsBasedOnStack" ? "Each rank value is multiplied by the completed stack count." : effect.act === "grantStacks" ? "Use nonnegative whole numbers." : effect.act === "extraAutoAttack" ? "This action queues one extra auto attack; rank values are not used as an attack count." : "One number for each level. These are the action’s base values; cooldowns and other ranked settings appear only when that feature is enabled."}</small>
    </section>
    {hasExtraSettings && <details>
      <summary>Additional supported action settings</summary>
      <StructuredJsonEditor compactNumberArrays value={effect as JsonValue} where="template.effects.0" hiddenKeysByPath={{ "template.effects.0.parameters": controlledParameters[effect.act] ?? [] }} hiddenRootKeys={hiddenEffectFields} allowAdd={false} onChange={value => onChange(value as Effect)} />
    </details>}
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
