# Unified Effect Definition and Parameter Library

## Status and purpose

`shared/effectDefinitionRegistry.ts` is the shared, read-only authoring metadata library. It now supplies trigger/action labels, implementation status, event facts for the simple rule builder, and trigger/action compatibility to the Effect Creator and printer diagnostics. It does **not** execute combat: runtime handlers and `shared/relicEditorSchema.ts` remain the authority for actual behavior and required mechanic payloads.

The creator distinguishes a **trigger that is not emitted by the game** from an otherwise working trigger whose selected action is unsupported. Only the former is disabled. For example, `onHeal`, shield, mana, damage, and ailment triggers remain selectable; the action selector identifies whether the selected action can run from that particular event. This avoids falsely presenting working event triggers as incomplete.

The library must describe only mechanics that have an executor and a validator. A registered-but-incomplete item is visible to developers with an unavailable status and reason; it is never silently authorable.

## 1. Current execution pipeline

```text
gameplay receipt / combat event
  -> structuredRelics dispatch() or direct trigger adapter
  -> eventFacts() builds safe contextual facts
  -> trigger + condition/rule checks
  -> generic direct act or structured-mechanic handler
  -> action-result channel for combat-host-owned cooldown timers
  -> creature mutation / spell queue / hit packet
  -> downstream receipts, bounded by lineage node visits
```

Primary owners:

| Concern | Owner |
| --- | --- |
| Trigger and act identifiers | `client/src/lib/relicTypes.ts` |
| Basic trigger/act dispatch | `client/src/lib/relicEffects/triggers.ts`, `acts.ts`, `runtime.ts` |
| Completed receipts and event facts | `client/src/lib/structuredRelics.ts` |
| Conditions and expressions | `client/src/lib/relicEffects/conditions.ts`, `client/src/lib/combatRules.ts`, `shared/relicRuleConditions.ts` |
| Spell execution and spell-owned timings | `client/src/lib/relicSpellSystem.ts`, `periodicAuras.ts` |
| Data validation | `shared/relicEditorSchema.ts` |
| Mechanical descriptions | `client/src/lib/relicEffects/printer.ts`, `relicSpellPrinter.ts` |
| Effect authoring metadata | `shared/effectDefinitionRegistry.ts` |
| Direct-action result delivery | `client/src/lib/relicEffects/actionEvents.ts` |
| Current form creator | `client/src/developer/effect-creator/EffectTemplateBuilder.tsx` |

Effects remain serializable JSON. Runtime state such as cooldown deadlines, pending casts, counters, aura instances, and timed-buff expiration is deliberately not authored or saved inside a definition.

## 2. Trigger library

### 2.1 Lifecycle and direct triggers

| Trigger | Runtime status | Context available now | Notes |
| --- | --- | --- | --- |
| `onEquipe` | implemented | caster | Equipment-time stat application; not a repeating event. |
| `onDelete` | internal only | caster | Shared cleanup route used when a relic is removed, destroyed, or deactivated; it is not an Effect Creator trigger. |
| `onDisactivate`, `onDestroy` | registered, unavailable | none | Not independently emitted; do not author as separate gameplay paths. |
| `onActivate`, `onUpgrade` | registered, unavailable | none | No normal-game dispatch exists. |
| `onAutoAttack` | implemented | caster, target for structured routes | Means performed auto attack, not necessarily a landed hit. |
| `onDash` | implemented | caster | A committed dash event. Current runtime does not publish direction, distance, or duration. |
| `onIncomingHit` | implemented interception | incoming projectile speed, owner move speed, projectile policy | Runs before dodge/block resolution for one real hit. |
| `onDodge`, `onBlock` | implemented | caster and defender-hit facts where applicable | Only after a natural eligible dodge/block. |
| `onBeforeDeath` | narrow implementation | fatal HP / max HP facts | `structured.preventDeath` can revive at a configured HP percentage, restore mana, and grant invulnerability. |
| `onDeath` | narrow implementation | dead caster, living killer when known | Immediate `structured.grantAlliesResource`, `structured.grantAlliesTimedBuff`, or `structured.curseKiller`; normal casts and self-restoration do not run. |
| `periodically` | implemented, category-specific | caster, elapsed active combat time implicitly | See timing section; no invented generic event facts. |

### 2.2 Receipt/event triggers and factual context

The following are the safe fields currently emitted through `structuredRelics.eventFacts()` and its receipt adapters. A condition must only offer a field for a trigger that supplies it.

| Trigger family | Context fields currently usable in a combat rule | Notes |
| --- | --- | --- |
| Healing: `onHealingAttempt`, `onHeal`, `onOverheal` | `requestedHealing`, `receivedHealing`, `effectiveHealing`, `healing`, `overheal`, `suppressedHealing`, `potentialOverheal`, `healingAllowed`, `hpBeforeHeal`, `hpAfterHeal`, `maxHpAtHeal`, `healReason`, `healSourceId` | `onHeal` only fires when `healing > 0`; `onOverheal` only when `overheal > 0`. |
| Mana: `onManaOffered`, `onManaGained`, `onManaRegenerated`, `onManaGainedNonRegen` | `manaOffered`, `manaGained`, `manaOverflow`, `manaGainReason` | The gain routes distinguish actual restoration from an offer at capacity. |
| Mana spending: `onManaSpent` | `manaSpent`, `manaSpendReason`, cast facts when caused by a spell | Only committed payment is published. |
| HP/shield loss: `onHpLost`, `onShieldPointsLost` | `hpLost`, `hpLossReason`, `shieldPointsLost`, shield before/after fields when hit-backed | HP loss includes damage, costs, and relic consumption. |
| Defender damage: `onDamageTaken`, `onHpDamageTaken`, `onShieldDamageTaken`, `onDamageAbsorbed`, `onDamageReduced`, `onShieldBroken` | `incomingDamage`, `damageTaken`, `hpDamage`, `shieldDamage`, `manaDamage`, `absorbedDamage`, `storedAbsorbedPower`, `universalShieldDamage`, `shieldBeforeHit`, `shieldAfterHit` | Damage conditions are valid only where the relevant resolution snapshot exists. |
| Outgoing hit/damage: `onSpellHit`, `onDamageDealt`, `onKill` | `totalDamage`, `hpDamage`, `actualResourceDamage`, `damageByElement`, `hpDamageByElement`, `elements`, `hitElements`, `landed`, `targetWasFrozen`, `hitPowerBeforeMitigation` | Damage-over-time and secondary-damage flags are also provided. Kill-specific enemy rarity/overkill fields do not yet exist. |
| Spell: `onSpellCast`, `onSuccessfulSpellCast` | `castId`, `castOrigin`, `castManaBefore`, `castMaxManaBefore`, `castManaPercentBefore`, `castManaPaid`, `spellId`, `spellElements`, `originalSpellHit` when later hit-backed | A successful cast is a payment/cast receipt, not necessarily a hit. |
| Ailments: `onAilmentApplied`, `onAilmentReceived` | `ailmentId`, `newApplication`, `effectIncreased`, `ailmentEffectPercent` | Presently Burn/Shock routes are the active authored scope. |

Global event facts available when supplied by an event include `roomType`, `kind`, `projectile`, `damageClass`, `secondaryDamage`, `depth`, and lineage `tags`. `targetStatuses` is available only if a live target exists.

### 2.3 Trigger configuration versus event context

Trigger configuration is authored. Event context is produced at execution and may be read by conditions, formula values, or compatible actions.

| Trigger configuration | Current supported representation | Timing/modifier rule |
| --- | --- | --- |
| Periodic direct-action interval | `periodicIntervalSeconds: number[]` | Used by periodic resource gains and cooldown reductions. `periodicIntervalPolicy: "affected"` uses Haste only; it excludes spell cooldown reduction. `"fixed"` remains rank-scaled but ignores Haste. |
| Embedded periodic spell cadence | `spell.cooldown: number[]` | Spell-owned timer and spell modifier policy. |
| Aura pulse interval | `spell.aura.tickIntervalSeconds` | Fixed aura timing; not Haste-scaled. |
| Aura duration/upkeep | `durationSeconds`, `upkeep.intervalSeconds` | Aura-owned lifecycle and payment timing. |
| Structured internal cooldown | mechanic-specific `cooldown: number[]` | Existing structured cooldown resolver. |

`periodicIntervalSeconds` executes periodic `gainFlatAmountStat` resource actions and periodic `reduceCooldown` actions. It is deliberately not applied to live stat modifiers, auras, or spells because those already have distinct timing owners.

The Effect Creator exposes this distinction directly: a periodic resource gain or cooldown reduction gets a trigger interval (`periodicIntervalSeconds`), while a periodic `castSpell` gets **Cooldown between automatic casts** (`spell.cooldown`). Periodic `addFlatStat` and `giveStatsBasedOnStat` entries are continuous equipped modifiers, not recurring grants, so they correctly have no cooldown control.

## 3. Action library

| Action | Required inputs | Optional inputs | Compatible paths / restrictions |
| --- | --- | --- | --- |
| `addFlatStat` | `parameters.stat`, rank values | condition/rule on live periodic path | Equip/removal owns one-time reversible stats; periodic form is a live recalculated modifier, not repeated granting. |
| `gainFlatAmountStat` | destination resource/stat, rank values or `amount` formula | condition/rule; periodic interval for resource pools | A committed receipt can restore a resource or add to a persistent stat. Formula amounts and rule conditions can read only the selected trigger's facts, current/missing resources, and registered counter values. |
| `extraAutoAttack` | rank values | condition | Only performed auto attack; output needs the normal extra-attack adapter. |
| `giveStatsBasedOnStat` | granted stat, source stat, operation, rank values | step/operation parameter, conditions/bonuses | Continuous periodic ownership; no fixed source `constant`. |
| `giveStatsBasedOnStack` | stack ID, granted stat, multiply operation | source relic ID, condition | Equip grants reversible stat; completed events restore only allowed current pools. |
| `modifyHealingBasedOnStack` | stack ID, healing mode, rank values | condition/rule | Only `onHealingAttempt`; changes an offer before restoration. |
| `grantStacks` | destination relic ID, stack ID, integer values | condition/rule | Only stack-event routes; never arbitrary fractional stack grants. |
| `reduceCooldown` | target mode, amount unit, rank values or `amount` formula | specific spell ID or ordinary spell slot 1–5; periodic interval | All active timers, exact last-used slot, a specific spell, or one ordinary skill slot; milliseconds or base-cooldown percent. Any supported committed trigger can request the reduction. |
| `castSpell` | complete embedded spell definition | condition/rule | Periodic, event, auto, avoidance, and interception paths as validated. |
| `dodgeHit` | none | incoming-hit condition | Only marks the current eligible incoming hit as dodged; never grants future chance. |
| `structured` | one mechanic payload | effect condition/rule | See structured-mechanic table. |
| `addHitDamageMark` | hit-damage payload | rule/counter | Only auto attack or spell-cast hit-mark registration. |

### Structured mechanics

Implemented structured mechanic IDs are: `grantAlliesResource`, `grantAlliesTimedBuff`, `curseKiller`, `consumeStacksAndCast`, `firstHitDodge`, `grantTimedBuff`, `maintainStatFormula`, `applyDamageStatus`, `spreadDamageStatus`, `castFormulaSpell`, `armAutoChain`, `gainRoomReward`, `modifyEnemyReward`, `preventDeath`, `grantInvulnerability`, `gainResourceByFormula`, `refundManaCost`, `absorbHitDamage`, `gainResource`, `echoSpell`, `addStatus`, `grantTemporaryShield`, `grantElementalShield`, `gainResourceFromEvent`, `accumulateEvent`, `modifyProjectiles`, and `sequence`.

The schema is the exact required-field authority. Examples of important restrictions: `preventDeath` requires `onBeforeDeath`; `firstHitDodge` requires `onIncomingHit`; `refundManaCost` requires `onSuccessfulSpellCast`; status spread requires `onKill`; and timed buffs require a completed battle event. `sequence` is a bounded composition of existing mechanics, not a second untyped action language: it contains 1–8 `{ id, rules?, mechanic }` steps, executes them in declared order against the same event context, and permits at most four sequence levels. On finalized death, every nested leaf must be an immediate ally resource grant, ally buff, or killer curse.

## 4. Conditions and values

### Existing condition forms

`always`, `statComparison`, `statIsLessThanNumber`, `counterModulo`, `spellProjectileSpeedBelowMoveSpeedRatio`, `spellProjectileSpeedBelowMoveSpeedFormula`, and generic `rule` are implemented. The generic rule language supports comparison, equality, inclusion, explicit existence, `all`/AND, `any`/OR, NOT, safe nested event paths, resource values, counter values, stack values, rank arrays, percentage, rounding, and bounded arithmetic (`add`, `subtract`, `multiply`, `divide`, `min`, `max`, `modulo`).

It already safely expresses “on Heal where healing > 50” as:

```json
{
  "left": { "scope": "event", "path": "healing" },
  "op": "gt",
  "right": 50
}
```

It can also express values such as `event.healing × 2 + 10` without introducing script evaluation. Random ranges, clamp, and arbitrary remembered prior-event values are **not** implemented and must remain unavailable until dedicated bounded runtime support exists.

### Direct action amounts

Direct numeric actions may omit `amount` and use their ordinary rank `values`, or supply one safe `RuleValue` formula. A formula replaces the direct rank amount and can use rank arrays through `{ "levels": [...] }`, current caster/target values, and only the facts emitted by the selected trigger. For example, granting maximum HP equal to 50% of an actual heal is represented as:

```json
{
  "trigger": "onHeal",
  "act": "gainFlatAmountStat",
  "parameters": { "stat": "maxHp" },
  "values": [50, 60, 70, 80, 100],
  "amount": {
    "calc": "divide",
    "values": [
      { "calc": "multiply", "values": [
        { "scope": "event", "path": "healing" },
        { "levels": [50, 60, 70, 80, 100] }
      ] },
      100
    ]
  }
}
```

The creator has presets for **event value × rank %** and **event value + rank value**. Its advanced action-details panel remains the route for a more complex bounded formula.

## 5. Unavailable and partial capabilities

This table is a status record, not a roadmap. `missing` means **Unavailable** in the current runtime; `partial` means **Partial** and limited to the stated scope. It does not authorize implementation or authoring without an approved change.

| Candidate | Existing support | Required work |
| --- | --- | --- |
| Kill enemy rarity/type/overkill facts | missing | Add fields at death receipt and document their meaning. |
| Dash distance/duration/direction | missing | Extend dash receipt producer; no safe inferred values. |
| Generic per-trigger cooldown | partial | Periodic resource interval exists. Other trigger cooldowns need an explicit runtime scheduler/ownership rule. |
| “Next eligible hit” one-charge defense | missing | New consumable interception mechanic; do not misuse `dodgeHit`. |
| Random value/range | missing | Add deterministic seeded RNG policy and schema; never use arbitrary UI-side randomness. |
| Clamp/between convenience | partial | Can be represented by generic arithmetic/AND today; add aliases only if printer/editor usability needs them. |
| Prior event history/windowed combinations | partial | Stack tracks/counters cover some accumulation; new history state needs cleanup and lineage limits. |
| Entity references / summoned targets | missing for relic effects | Requires an entity-selection and lifetime contract. |

## 6. Shared registry architecture

`shared/effectDefinitionRegistry.ts` is a pure shared module consumed by the Effect Creator and printer diagnostics. It contains metadata only; executable handlers remain in their current runtime modules. The schema deliberately retains mechanic-specific checks rather than trusting UI metadata.

```ts
type ParameterDefinition = {
  id: string; label: string; description: string;
  type: "number" | "integer" | "boolean" | "string" | "enum" | "ruleValue" | "spell" | "mechanic";
  unit?: string; source: "config" | "event" | "caster" | "target";
  readableByCondition?: boolean; readableByAction?: boolean;
};
type TriggerDefinition = {
  id: string; status: "implemented" | "partial" | "unavailable";
  configuration: string[]; eventParameters: string[];
  compatibleActions: string[]; unavailableReason?: string;
};
type ActionDefinition = {
  id: string; status: "implemented" | "partial" | "unavailable";
  parameters: string[]; compatibleTriggers: string[];
  requiredPayload?: "spell" | "mechanic" | "hitDamage";
};
```

Adding a trigger/action must update its handler, schema, printer, and this metadata in one change. The Effect Creator must never retain its own compatibility or event-fact arrays. The registry derives its identifier vocabulary from the generated `relicEditorContract.json`, so a newly registered identifier is visible to developers; it stays disabled until metadata and a complete runtime path are supplied.

## 7. Completed work and guarded extensions

1. Completed: move existing trigger/action compatibility, supported event facts, statuses, and short authoring descriptions into the shared registry; the editor contract remains the generated ID vocabulary.
2. Completed: make Effect Creator select controls, simple event-rule builder, disabled states, and printer compatibility diagnostics consume that registry.
3. Current coverage in `scripts/tests/effect-definition-registry.test.ts` verifies registry coverage of generated IDs, event-fact and compatibility vocabulary, narrow structured paths, and every shipped relic JSON effect. Run it with `pnpm test:effect-registry`.
4. **Planned only if approved:** dedicated form panels for spell definitions and structured mechanics may be added while retaining advanced JSON for genuinely experimental data.
5. **Required gate for any approved new capability:** add its producer, executor, cleanup, persistence, printer, schema, registry entry, and tests together.

## 8. Compatibility and safety invariants

- Existing relic JSON remains valid; new optional fields receive existing behavior when absent.
- Rule reads use own-property-safe paths and bounded depth/node budgets.
- Trigger chains use lineage/node-visit protections; new actions must preserve them.
- Runtime state belongs to creatures/combat, never the authored JSON or template store.
- Generated Soul Relic copies preserve their own IDs and never retain a mutable reference to an effect template.
