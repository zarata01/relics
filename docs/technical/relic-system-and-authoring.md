# Relic System and Authoring Technical Reference

> **Source Authority:** `client/src/lib/relics.ts`, `client/src/lib/relicTypes.ts`, `client/src/lib/structuredRelics.ts`, `client/src/lib/relicEffects/runtime.ts`, `shared/relicEditorSchema.ts`, `shared/readableRelic.mjs`, `server/relicEditor.ts`.
> **Primary Catalogs:** [`client/src/config/relics/`](file:///client/src/config/relics/), [`client/src/config/bodyAscensionRelics/`](file:///client/src/config/bodyAscensionRelics/), [`client/src/config/progressionTrees/`](file:///client/src/config/progressionTrees/).

---

## 1. Relic Data Architecture

Relics are data-driven items that grant passive stats, react to combat events, accumulate stack progress, or trigger structured gameplay mechanics.

### Three Distinct Relic Catalogs:
1. **General & Curse Relics:** Authored in `client/src/config/relics/<id>.json`. Curation and ordering are strictly controlled in [`client/src/lib/relics.ts`](file:///client/src/lib/relics.ts):
   - `ALL_RELICS`: Master registered array.
   - `PLACEHOLDER_RELICS`: Campaign reward pool (`type !== "curse" && type !== "soul"`).
   - `CURSES`: Negative modifier relics (`type === "curse"`).
2. **Body Ascension Relics:** Authored in `client/src/config/bodyAscensionRelics/<id>.json` and indexed by `bodyAscensionRelics/index.ts`.
3. **Soul Tree Relics:** Defined within progression tree nodes (`client/src/config/progressionTrees/<id>.json`) and assembled by `progressionTree.ts`.

---

## 2. Schema and Validation ([shared/relicEditorSchema.ts](file:///shared/relicEditorSchema.ts))

All relic definitions must pass the Zod validation schema prior to runtime loading or editor persistence:

- **Security & Integrity Checks:**
  - Maximum nesting depth of 40.
  - Rejects `__proto__`, `constructor`, and `prototype` keys.
  - Enforces `id` regex matching `^[a-zA-Z0-9_-]+$`.
- **Relic Tiers:** `common` (white), `uncommon` (green), `rare` (blue), `epic` (purple), `legendary` (orange), `mythique` (red), `ultimate` (black).
- **Relic Types:** `general`, `curse`, `body`, `soul`, `tree`.
- **Normalization:** Raw authored JSON is pre-processed by `normalizeRelicDefinition` in [readableRelic.mjs](file:///shared/readableRelic.mjs) before schema validation.

---

## 3. The Relic Execution Engine ([relicEffects/runtime.ts](file:///client/src/lib/relicEffects/runtime.ts))

When a creature equips a relic, its effects are registered on the target's active relic state.

```
Combat Event (Cast, Hit, Damage, Dash, Death)
                   │
                   ▼
┌──────────────────────────────────────────────┐
│ 1. Event Receipt & Trigger Match             │──> matches trigger (e.g. onDash)
└──────────────────────────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────┐
│ 2. Condition & Rule Evaluation               │──> statComparison, modulo, rule
└──────────────────────────────────────────────┘
                   │ (Condition Met)
                   ▼
┌──────────────────────────────────────────────┐
│ 3. Action Execution (Act Dispatch)           │──> addFlatStat, castSpell, structured
└──────────────────────────────────────────────┘
```

### Supported Event Triggers:
- **Lifecycle & Continuous:** `onEquipe`, `periodically`.
- **Offensive Actions:** `onAutoAttack`, `onSuccessfulSpellCast`, `onHit`, `onDash`.
- **Defensive & Mitigation:** `onIncomingHit`, `onDodge`, `onBlock`, `onDamageTaken`, `onHpLost`, `onDamageAbsorbed`, `onDamageReduced`.
- **Resource Clocks:** `onManaOffered` (fires even at cap), `onManaGained` (requires real gain), `onManaRegenerated`, `onManaGainedNonRegen`, `onHealingAttempt`.
- **Death & Resolution:** `onKill`, `onDeath`, `onBeforeDeath` (exclusive rescue phase).

### Supported Acts:
- `addFlatStat`: Adds a flat numeric bonus to a target stat path.
- `gainFlatAmountStat`: Instantly restores a resource pool (HP, mana, shield, spell shield).
- `giveStatsBasedOnStat`: Dynamically scales a stat bonus based on another stat value.
- `giveStatsBasedOnStack`: Multiplies a bonus stat by current completed stack counts.
- `grantStacks`: Awards stack progress to an explicit `stackRelicId` and `stackId`.
- `modifyHealingBasedOnStack`: Alters incoming healing percentage based on stack levels.
- `castSpell`: Queues and executes a linked [relicSpellSchema](file:///shared/relicEditorSchema.ts#L60) spell.
- `addHitDamageMark`: Attaches extra elemental damage components to auto-attacks or spells.
- `structured`: Delegates to specialized handlers in `client/src/lib/structuredRelics.ts`.

---

## 4. Structured Mechanics ([structuredRelics.ts](file:///client/src/lib/structuredRelics.ts))

Structured mechanics provide complex, stateful behaviors without embedding executable code in JSON:

| Mechanic `kind` | Description & Invariants |
| :--- | :--- |
| `firstHitDodge` | Forces a 100% guaranteed dodge on the first incoming hit per room. Requires `onIncomingHit`. |
| `maintainStatFormula` | Dynamically recalculates a stat bonus each tick using math expressions. Cannot write current pools. |
| `preventDeath` | Intercepts lethal damage in `onBeforeDeath`. Restores % HP, grants brief invulnerability, and sets cooldown. |
| `grantInvulnerability` | Grants complete damage immunity for an authored duration with an internal cooldown. |
| `gainResourceByFormula` | Awards resources based on dynamic expressions (e.g. absorbed power scaling). |
| `refundManaCost` | Refunds a percentage of paid spell mana upon `onSuccessfulSpellCast`. |
| `absorbHitDamage` | Mitigates incoming hit damage and converts it to absorbed power. |
| `grantTemporaryShield` | Grants a decaying temporary universal shield derived from event amounts. |
| `grantElementalShield` | Grants an elemental barrier absorbing specific element damage. |
| `armAutoChain` | Charges an automatic chain reaction triggered by dodging. |
| `spreadDamageStatus` | Copies a status (e.g. Shock) from a killed target to nearby enemies within range. |
| `modifyProjectiles` | Modifies outgoing projectiles (e.g. adds returning projectile flight paths). |
| `gainRoomReward` | Awards bonus soul shards or blood shards on room completion. |

---

## 5. Stacking Subsystem ([relicStacking.ts](file:///client/src/lib/relicStacking.ts))

Relics can define independent stacking tracks via `relic.stacking`:

### Key Stack Track Configuration:
- **`currentStackScope`:**
  - `"relic"`: Stack lives on the relic; resets based on timer or never.
  - `"room"`: Cleared on room entry/exit (`room_start`).
  - `"run"`: Cleared on new run initialization (`run_start`).
- **`objective`:**
  - `metric`: `"count"` (increments per trigger), `"amount"` (accumulates event values), or `"elapsed"` (accumulates combat time).
  - `stacksNeedForObjectiv`: Number of units required to complete one objective milestone.
- **`completedStack`:** Defines the bank receiving credit upon completing an objective (`id`, `maxStacks`).
- **Reward Modes:**
  - `continuous`: Held progress directly drives reversible stat bonuses (clamps to `maxStacks`, excess discarded).
  - `repeat`: Objective can be achieved repeatedly; each completion yields discrete rewards or stack bank increments.
  - `once`: Achievable only once per scope reset.

---

## 6. Relic Workshop & Server API ([server/relicEditor.ts](file:///server/relicEditor.ts))

The Express server exposes endpoints for local development and balance tuning:

### API Endpoints:
- `GET /api/relic-data`: Public, unauthenticated endpoint returning current saved balance overrides. Used by the client at runtime to apply balance patches.
- `GET /api/developer/relics`: Guarded endpoint returning full catalog definitions merged with local overrides.
- `POST /api/developer/relics/:id`: Guarded endpoint validating and saving an override to `data/relics/overrides.json`.
- `DELETE /api/developer/relics/:id`: Guarded endpoint reverting a relic to its bundled source baseline.

### Atomic Persistence Workflow:
1. Writes new state to a temporary file (`.${uuid}.tmp`).
2. Opens and attempts `fsync` on the temp file.
   - *Platform Fallback:* On Windows, filesystem providers often reject `fsync` with `EPERM`. The server catches `EPERM` on `win32` and proceeds safely with atomic rename.
3. Archives the previous store to `data/relics/backups/`.
4. Atomically renames the temp file to `overrides.json`.

### Contract Synchronization Script:
Run `pnpm sync:relic-editor` (or `node scripts/sync-relic-editor-contract.mjs`) to regenerate:
- `shared/relicCatalogDefaults.json`
- `shared/relicAuthoringDefaults.json`
- `shared/relicEditorContract.json`

> [!IMPORTANT]
> Generated files under `shared/` must never be manually edited. Always update the source definitions under `client/src/config/relics/` or the vocabulary constants in `shared/`, then run the sync script.

