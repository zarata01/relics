import vocabulary from "./relicEditorContract.json";
import { COMPLETED_BATTLE_TRIGGERS } from "./relicBattleCapabilities";

/**
 * Read-only authoring metadata for the relic effect system.
 *
 * Runtime handlers remain in client/src/lib/relicEffects. The schema remains
 * the authority for required fields and mechanic-specific restrictions. This
 * module deliberately describes those systems for authoring controls, previews
 * and diagnostics so they do not each maintain their own lists.
 */
export type EffectDefinitionStatus = "implemented" | "partial" | "unavailable";
export type EffectParameterSource = "config" | "event" | "caster" | "target";
export type EffectParameterType = "number" | "integer" | "boolean" | "string" | "enum" | "ruleValue" | "spell" | "mechanic" | "hitDamage";

export type EffectParameterDefinition = {
  id: string;
  label: string;
  description: string;
  type: EffectParameterType;
  source: EffectParameterSource;
  unit?: string;
};

export type TriggerDefinition = {
  id: string;
  label: string;
  description: string;
  status: EffectDefinitionStatus;
  unavailableReason?: string;
  configuration?: readonly string[];
  eventParameters?: readonly string[];
};

export type ActionDefinition = {
  id: string;
  label: string;
  description: string;
  status: EffectDefinitionStatus;
  parameters?: readonly string[];
  requiredPayload?: "spell" | "mechanic" | "hitDamage";
};

export type EffectPathInput = { act: string; mechanic?: { kind?: string } };

const definition = <T extends { id: string }>(items: readonly T[]) =>
  Object.fromEntries(items.map(item => [item.id, item])) as Record<string, T>;

/** Event-only values offered by the simple condition panel. Generic rules can
 * still use other schema-supported event fields through the advanced editor. */
export const EFFECT_PARAMETERS = definition([
  { id: "stat", label: "Stat or resource", description: "Choose what this effect changes, such as maximum HP, current mana, or fire damage.", type: "string", source: "config" },
  { id: "statGiven", label: "Granted stat path", description: "The destination stat for a calculated or stack-based bonus.", type: "string", source: "config" },
  { id: "statBased", label: "Source stat path", description: "The stat used as the source of a calculated bonus.", type: "string", source: "config" },
  { id: "operation", label: "Operation", description: "The supported calculation operation for this action.", type: "enum", source: "config" },
  { id: "operationParameter", label: "Operation parameter", description: "An optional numeric value or stat path used by the selected operation.", type: "ruleValue", source: "config" },
  { id: "step", label: "Calculation step", description: "The positive step size for a supported stat calculation.", type: "number", source: "config" },
  { id: "stackId", label: "Stack ID", description: "The stable stack-track identifier to read or grant.", type: "string", source: "config" },
  { id: "stackRelicId", label: "Stack relic ID", description: "The relic that owns the destination stack track.", type: "string", source: "config" },
  { id: "healingMode", label: "Healing mode", description: "Whether a stack-based healing action increases or absorbs the offered healing.", type: "enum", source: "config" },
  { id: "spellTarget", label: "Cooldown target", description: "All active timers, the exact last-used slot, a specific spell ID, or ordinary spell slot 1–5.", type: "enum", source: "config" },
  { id: "spellSlot", label: "Spell slot", description: "One ordinary creature spell slot, numbered 1–5.", type: "number", source: "config" },
  { id: "spell", label: "Spell ID", description: "The stable spell ID required when a cooldown action targets one spell.", type: "string", source: "config" },
  { id: "amountMode", label: "Cooldown reduction unit", description: "Milliseconds or percentage of the unmodified base cooldown.", type: "enum", source: "config" },
  { id: "amount", label: "Formula amount", description: "An optional bounded formula that replaces rank values and can read the selected trigger's event facts.", type: "ruleValue", source: "config" },
  { id: "requestedHealing", label: "Requested healing", description: "Healing offered before prevention or caps.", type: "number", source: "event", unit: "HP" },
  { id: "receivedHealing", label: "Received healing", description: "Healing accepted by the target.", type: "number", source: "event", unit: "HP" },
  { id: "effectiveHealing", label: "Effective healing", description: "Healing that can affect the target after the heal pipeline.", type: "number", source: "event", unit: "HP" },
  { id: "healing", label: "HP restored", description: "Actual HP restored by the completed heal.", type: "number", source: "event", unit: "HP" },
  { id: "overheal", label: "Overheal", description: "Healing that exceeded missing HP.", type: "number", source: "event", unit: "HP" },
  { id: "suppressedHealing", label: "Suppressed healing", description: "Healing prevented by the heal pipeline.", type: "number", source: "event", unit: "HP" },
  { id: "potentialOverheal", label: "Potential overheal", description: "Potential excess before the heal is finalized.", type: "number", source: "event", unit: "HP" },
  { id: "healingAllowed", label: "Healing allowed", description: "Whether this healing offer is allowed to restore HP.", type: "boolean", source: "event" },
  { id: "hpBeforeHeal", label: "HP before heal", description: "Target HP immediately before this heal.", type: "number", source: "event", unit: "HP" },
  { id: "hpAfterHeal", label: "HP after heal", description: "Target HP immediately after this heal.", type: "number", source: "event", unit: "HP" },
  { id: "maxHpAtHeal", label: "Maximum HP", description: "Target maximum HP at this heal.", type: "number", source: "event", unit: "HP" },
  { id: "manaOffered", label: "Mana offered", description: "Mana offered before the capacity check.", type: "number", source: "event", unit: "mana" },
  { id: "manaGained", label: "Mana gained", description: "Mana actually restored.", type: "number", source: "event", unit: "mana" },
  { id: "manaOverflow", label: "Mana overflow", description: "Offered mana that could not be restored.", type: "number", source: "event", unit: "mana" },
  { id: "manaSpent", label: "Mana spent", description: "Committed mana payment.", type: "number", source: "event", unit: "mana" },
  { id: "hpLost", label: "HP lost", description: "Committed HP loss from damage, costs, or consumption.", type: "number", source: "event", unit: "HP" },
  { id: "shieldPointsLost", label: "Shield points lost", description: "Committed shield loss.", type: "number", source: "event", unit: "shield" },
  { id: "incomingDamage", label: "Incoming damage", description: "Damage in the resolved defender hit snapshot.", type: "number", source: "event", unit: "damage" },
  { id: "damageTaken", label: "Damage taken", description: "Total damage received by the defender.", type: "number", source: "event", unit: "damage" },
  { id: "hpDamage", label: "HP damage", description: "Damage that reached HP in the event snapshot.", type: "number", source: "event", unit: "damage" },
  { id: "shieldDamage", label: "Shield damage", description: "Damage that reached shields in the event snapshot.", type: "number", source: "event", unit: "damage" },
  { id: "manaDamage", label: "Mana damage", description: "Damage that reached mana in the event snapshot.", type: "number", source: "event", unit: "damage" },
  { id: "absorbedDamage", label: "Damage absorbed", description: "Damage intercepted by absorption.", type: "number", source: "event", unit: "damage" },
  { id: "storedAbsorbedPower", label: "Absorbed power stored", description: "Absorbed power committed by this event.", type: "number", source: "event" },
  { id: "totalDamage", label: "Damage dealt", description: "Total outgoing damage in the completed hit.", type: "number", source: "event", unit: "damage" },
]);

const EVENT_PARAMETERS_BY_TRIGGER: Readonly<Record<string, readonly string[]>> = {
  onHealingAttempt: ["requestedHealing", "receivedHealing", "effectiveHealing", "healing", "overheal", "suppressedHealing", "potentialOverheal", "healingAllowed", "hpBeforeHeal", "hpAfterHeal", "maxHpAtHeal"],
  onHeal: ["requestedHealing", "receivedHealing", "effectiveHealing", "healing", "hpBeforeHeal", "hpAfterHeal", "maxHpAtHeal"],
  onOverheal: ["requestedHealing", "effectiveHealing", "overheal", "potentialOverheal", "hpBeforeHeal", "hpAfterHeal", "maxHpAtHeal"],
  onManaOffered: ["manaOffered", "manaGained", "manaOverflow"],
  onManaGained: ["manaOffered", "manaGained", "manaOverflow"],
  onManaRegenerated: ["manaOffered", "manaGained", "manaOverflow"],
  onManaGainedNonRegen: ["manaOffered", "manaGained", "manaOverflow"],
  onManaSpent: ["manaSpent"],
  onHpLost: ["hpLost"],
  onShieldPointsLost: ["shieldPointsLost"],
  onDamageTaken: ["incomingDamage", "damageTaken", "hpDamage", "shieldDamage", "manaDamage", "absorbedDamage", "storedAbsorbedPower"],
  onHpDamageTaken: ["incomingDamage", "damageTaken", "hpDamage", "shieldDamage", "manaDamage"],
  onShieldDamageTaken: ["incomingDamage", "damageTaken", "shieldDamage", "absorbedDamage"],
  onDamageAbsorbed: ["incomingDamage", "absorbedDamage", "storedAbsorbedPower"],
  onDamageReduced: ["incomingDamage", "damageTaken", "hpDamage", "shieldDamage", "manaDamage"],
  onSpellHit: ["totalDamage", "hpDamage"],
  onDamageDealt: ["totalDamage", "hpDamage"],
};

const TRIGGER_OVERRIDES: Readonly<Record<string, Omit<TriggerDefinition, "id">>> = {
  onEquipe: { label: "While equipped", description: "Applies equipment-time ownership changes.", status: "implemented" },
  onDelete: { label: "When removed", description: "Internal cleanup when the relic is removed, destroyed, or deactivated.", status: "unavailable", unavailableReason: "Removal reverses owned contributions automatically; it is not an authorable gameplay trigger." },
  onDisactivate: { label: "When deactivated", description: "Registered lifecycle name without its own runtime dispatch.", status: "unavailable", unavailableReason: "Removal currently uses the shared onDelete cleanup route." },
  onDestroy: { label: "When destroyed", description: "Registered lifecycle name without its own runtime dispatch.", status: "unavailable", unavailableReason: "Removal currently uses the shared onDelete cleanup route." },
  onActivate: { label: "When activated", description: "Registered lifecycle name without a normal-game event.", status: "unavailable", unavailableReason: "No normal-game event currently dispatches this trigger." },
  onUpgrade: { label: "When upgraded", description: "Registered lifecycle name without a normal-game event.", status: "unavailable", unavailableReason: "Relic upgrades rebuild effects but do not dispatch this trigger." },
  onBeforeDeath: { label: "Before death", description: "Fatal-hit interception phase.", status: "partial", unavailableReason: "Structured preventDeath can revive, restore mana, and grant temporary protection." },
  onDeath: { label: "On death", description: "Finalized death phase.", status: "partial", unavailableReason: "Structured ally resource grants, ally buffs, and killer curses execute immediately after death." },
  periodically: { label: "Periodically", description: "Continuous or timed periodic execution while equipped.", status: "implemented", configuration: ["periodicIntervalSeconds", "periodicIntervalPolicy"] },
};

export const TRIGGER_DEFINITIONS = definition((vocabulary.triggers as string[]).map(id => ({
  id,
  label: TRIGGER_OVERRIDES[id]?.label ?? id,
  description: TRIGGER_OVERRIDES[id]?.description ?? `When ${id}.`,
  status: TRIGGER_OVERRIDES[id]?.status ?? "implemented",
  unavailableReason: TRIGGER_OVERRIDES[id]?.unavailableReason,
  configuration: TRIGGER_OVERRIDES[id]?.configuration,
  eventParameters: EVENT_PARAMETERS_BY_TRIGGER[id] ?? [],
} satisfies TriggerDefinition)));

/** Triggers exposed by the Effect Creator. Internal lifecycle cleanup remains
 * registered in the runtime but must not be authored as gameplay behavior. */
export const EFFECT_CREATOR_TRIGGERS = (vocabulary.triggers as string[]).filter(
  trigger => TRIGGER_DEFINITIONS[trigger]?.status !== "unavailable",
);

const ACTION_OVERRIDES: Readonly<Record<string, Omit<ActionDefinition, "id">>> = {
  addFlatStat: { label: "Add flat stat", description: "Adds a flat stat.", status: "implemented", parameters: ["stat"] },
  gainFlatAmountStat: { label: "Gain resource or stat amount", description: "Restores a resource or changes a stat by rank value or a safe event formula.", status: "implemented", parameters: ["stat", "amount"] },
  extraAutoAttack: { label: "Perform extra auto attack", description: "Adds a performed auto attack from an auto-attack event.", status: "implemented" },
  giveStatsBasedOnStat: { label: "Grant stat based on stat", description: "Continuously calculates one stat from another.", status: "implemented", parameters: ["statGiven", "statBased", "operation", "operationParameter", "step"] },
  giveStatsBasedOnStack: { label: "Grant stat based on stacks", description: "Uses stack count for reversible stats or completed-event resource restoration.", status: "implemented", parameters: ["stackId", "stackRelicId", "statGiven", "operation"] },
  modifyHealingBasedOnStack: { label: "Modify healing based on stacks", description: "Changes a healing offer before HP restoration.", status: "implemented", parameters: ["stackId", "healingMode"] },
  grantStacks: { label: "Grant stacks", description: "Adds non-negative integer stacks to a named relic stack track.", status: "implemented", parameters: ["stackId", "stackRelicId"] },
  reduceCooldown: { label: "Reduce cooldown", description: "Reduces active spell timers now by rank value or a safe event formula; it never banks reduction.", status: "implemented", parameters: ["spellTarget", "spell", "spellSlot", "amountMode", "amount"] },
  castSpell: { label: "Cast spell", description: "Queues a complete embedded relic spell definition.", status: "implemented", requiredPayload: "spell" },
  dodgeHit: { label: "Dodge current hit", description: "Marks this real incoming hit as dodged; it is not a future dodge buff.", status: "implemented" },
  structured: { label: "Structured mechanic", description: "Executes one specifically supported structured mechanic.", status: "implemented", requiredPayload: "mechanic" },
  addHitDamageMark: { label: "Add hit damage mark", description: "Registers an additional damage mark for a compatible hit.", status: "implemented", requiredPayload: "hitDamage" },
};

export const ACTION_DEFINITIONS = definition((vocabulary.acts as string[]).map(id => ({
  id,
  label: ACTION_OVERRIDES[id]?.label ?? id,
  description: ACTION_OVERRIDES[id]?.description ?? `Execute ${id}.`,
  status: ACTION_OVERRIDES[id]?.status ?? "unavailable",
  parameters: ACTION_OVERRIDES[id]?.parameters,
  requiredPayload: ACTION_OVERRIDES[id]?.requiredPayload,
} satisfies ActionDefinition)));

/** Actions exposed by the Effect Creator. Runtime vocabulary deliberately
 * remains broader so existing relic definitions keep their current behavior. */
export const EFFECT_CREATOR_ACTIONS = (vocabulary.acts as string[]).filter(
  action => !["modifyHealingBasedOnStack", "dodgeHit"].includes(action),
);

const stackResourceTriggers = [
  "onAutoAttack", "onDodge", "onDash", "onBlock", "onKill", "onSpellCast", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent", "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal",
] as const;
/** onDeath has a receipt but is intentionally exclusive to grantAlliesResource;
 * it must not leak into the generic completed-event authoring paths. */
const standardCompletedBattleTriggers = COMPLETED_BATTLE_TRIGGERS.filter(trigger => trigger !== "onDeath");
/** Triggers the Effect Creator currently lets authors select. Keep this derived
 * from the shared trigger registration so a newly emitted trigger automatically
 * receives the same availability for the broadly reusable actions below. */
const availableAuthoringTriggers = EFFECT_CREATOR_TRIGGERS;

/** The shared compatibility map used by the creator and printer diagnostics.
 * Structured mechanics have intentionally narrow, mechanic-owned paths. */
export function compatibleTriggersForEffect(input: EffectPathInput): readonly string[] {
  switch (input.act) {
    case "addFlatStat": return availableAuthoringTriggers;
    case "gainFlatAmountStat": return ["onAutoAttack", "onDodge", "onDash", "onIncomingHit", "onEquipe", "periodically", ...standardCompletedBattleTriggers];
    case "extraAutoAttack":
    case "giveStatsBasedOnStat":
    case "grantStacks":
    case "castSpell": return availableAuthoringTriggers;
    case "modifyHealingBasedOnStack": return ["onHealingAttempt"];
    case "giveStatsBasedOnStack": return ["onEquipe", ...stackResourceTriggers];
    case "reduceCooldown": return ["onEquipe", "onAutoAttack", "onDodge", "onDash", "onIncomingHit", "periodically", ...standardCompletedBattleTriggers];
    case "dodgeHit": return ["onIncomingHit"];
    case "addHitDamageMark": return ["onAutoAttack", "onSpellCast"];
    case "structured": {
      switch (input.mechanic?.kind) {
        case "maintainStatFormula":
        case "modifyEnemyReward": return ["periodically"];
        case "firstHitDodge": return ["onIncomingHit"];
        case "preventDeath": return ["onBeforeDeath"];
        case "grantAlliesResource": return ["onDeath"];
        case "grantAlliesTimedBuff":
        case "curseKiller": return ["onDeath"];
        case "sequence": return [...standardCompletedBattleTriggers, "onDeath"];
        case "grantInvulnerability": return [...standardCompletedBattleTriggers, "periodically"];
        case "gainResourceByFormula": return [...standardCompletedBattleTriggers, "onAutoAttack", "periodically"];
        default: return standardCompletedBattleTriggers;
      }
    }
    default: return [];
  }
}

/** Broad authoring availability before a structured mechanic payload has been
 * selected. Exact compatibility remains mechanic-specific and is enforced by
 * the schema and `compatibleTriggersForEffect`. */
export function authorableTriggersForAction(action: string): readonly string[] {
  if (action !== "structured") return compatibleTriggersForEffect({ act: action });
  const triggerIds = new Set<string>();
  for (const kind of [undefined, ...(vocabulary.mechanicKinds as string[])]) {
    for (const trigger of compatibleTriggersForEffect({ act: "structured", mechanic: kind ? { kind } : undefined })) triggerIds.add(trigger);
  }
  return [...triggerIds];
}

export function isAuthorableTriggerActionPair(trigger: string, action: string) {
  return authorableTriggersForAction(action).includes(trigger);
}

export function isCompatibleEffectPath(trigger: string, input: EffectPathInput) {
  return compatibleTriggersForEffect(input).includes(trigger);
}

export function eventParametersForTrigger(trigger: string): readonly EffectParameterDefinition[] {
  return (TRIGGER_DEFINITIONS[trigger]?.eventParameters ?? [])
    .map(id => EFFECT_PARAMETERS[id])
    .filter((value): value is EffectParameterDefinition => Boolean(value));
}

export function triggerDefinition(trigger: string) {
  return TRIGGER_DEFINITIONS[trigger];
}

export function actionDefinition(action: string) {
  return ACTION_DEFINITIONS[action];
}
