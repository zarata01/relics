# Spells and Ailments Technical Reference

> **Source Authority:** `client/src/lib/casting.ts`, `client/src/lib/spellSystem.ts`, `client/src/lib/spellPrograms.ts`, `client/src/lib/ailmentSystem.ts`, `client/src/lib/coldEffects.ts`, `client/src/lib/coldHitEffects.ts`, `client/src/lib/spellLoadout.ts`, `client/src/lib/spellRanks.ts`.
> **Primary Catalog:** [`client/src/config/spells/`](file:///client/src/config/spells/) + [`index.ts`](file:///client/src/config/spells/index.ts).

---

## 1. Catalog Architecture and Data Format

Each spell is authored as an isolated JSON file under `client/src/config/spells/<id>.json`.
- **Filename-to-ID Rule:** The filename without extension must exactly match the `id` property inside the JSON.
- **Index Order:** All active spells must be registered in the `SPELL_IDS` array in [spells/index.ts](file:///client/src/config/spells/index.ts). The catalog loader ([loadOrderedJsonCatalog.ts](file:///client/src/config/loadOrderedJsonCatalog.ts)) throws at startup if an authored file is omitted from the index or vice versa.
- **Rank Scaling:** Scaled values (damage amounts, mana costs, cooldowns, projectile counts, AoE radii) are authored as arrays of numbers corresponding to spell ranks (typically ranks 1 through 5).

---

## 2. The Spell Casting Pipeline ([casting.ts](file:///client/src/lib/casting.ts))

The primary entry point is [`castSpell(creature, spellId, target, aimPoint, visualOrigin, homingTargetMode)`](file:///client/src/lib/casting.ts#L39).

```mermaid
flowchart TD
    A["1. Deliberate Action Check (Frozen / Incapacitated)"] --> B["2. Rule & Cast Condition Evaluation"]
    B --> C["3. Spatial Spell Verification"]
    C --> D["4. Mana Snapshot & Cost Payment (consumeSpellCostsDetailed)"]
    D -->|Insufficient Mana| E["Failure: 'insufficient-mana'"]
    D -->|Payment Successful| F["5. Create Receipt & Notify Relics (notifySuccessfulSpellCast)"]
    F --> G["6. Dispatch Delivery Mode (Projectile, Spatial, Channel, Aura)"]
    G --> H["7. Record Progression & Trigger Visuals"]
```

### Step-by-Step Execution:

1. **Incapacitation Check:**
   - Calls `canPerformDeliberateAction(creature)`. If the caster is Frozen or stunned, returns immediately with reason `"frozen"`.
2. **Rule & Condition Verification:**
   - Evaluates `definition.rules` via `evaluateCombatRule` (checks target status, caster health, etc.).
   - Evaluates `definition.castCondition` via `checkSpellCondition`.
   - If conditions fail, returns with reason `"condition-not-met"` without spending resources.
3. **Spatial Feasibility Check:**
   - Calls `canStartSpatialSpell(creature, definition, level, target, aimPoint)` to ensure line-of-sight and range constraints are met.
4. **Detailed Cost Consumption:**
   - Takes a pre-payment mana snapshot via `snapshotCastMana(creature)`.
   - Calls `consumeSpellCostsDetailed(creature, definition.costs, level)`.
   - Supports fixed costs, percentage-of-current costs, and `"all"` pool spending with authored minimums.
   - If payment fails, returns reason `"insufficient-mana"` without entering cooldown.
5. **Receipt Publication:**
   - Generates an immutable [SpellCastReceipt](file:///client/src/lib/spellCastReceipt.ts#L7) carrying actual mana paid, elements, and target data.
   - Fires `notifySuccessfulSpellCast` to trigger relics listening for `onSuccessfulSpellCast`.
6. **Execution by Delivery Mechanism:**
   - Based on definition properties, routes to Projectile Volley, Spatial Program, Aura, or Instant Effect.
7. **Progress & Telemetry:**
   - Calls `recordSuccessfulSpellUse(creature, spellId)` to advance spell training exp.
   - Enters slot cooldown based on `getSpellCooldown(creature, spellId)`.

---

## 3. Spell Delivery Modes

### A. Projectiles & Volleys ([spellVolley.ts](file:///client/src/lib/spellVolley.ts))
Spells with `type: "projectile"` instantiate projectiles with specialized ballistic behaviors:
- **Alternating Spread:** Configured with `projectileSpread: { mode: "alternating", stepDegrees: N }`. Odd volleys lead with the aimed center bolt, while even volleys are symmetrically offset (e.g., Kindling Bolt at 10°).
- **Random Scatter:** Configured with `scatterAngleDegrees`. Generates a deterministic cone spread per wave without muzzle offset.
- **Returning Projectiles:** Projectiles that travel outward, exhaust pierces or hit terrain, and then fly back toward the caster dealing full damage (e.g., Rime Lance). Outbound and return hits maintain separate hit registries so an enemy can be struck twice.
- **Above-Target Delivery (`delivery.origin = "aboveTarget"`):** Delayed projectiles fall from the ceiling directly above the target’s position at release (e.g., Giant Yeti’s Skyfall Ice Spears). Direct projectile collision is disabled; damage is resolved as a ground impact area on arrival.

### B. Spatial Programs ([spellPrograms.ts](file:///client/src/lib/spellPrograms.ts))
Reusable spatial programs decoupled from DOM rendering:
- **`summon`:** Configures creature template, summon count per rank, and living minion cap. Clamps spawned minions to the remaining cap.
- **`targetedStrikes`:** Channels for a windup duration (caster moves at 70% speed), highlights targets, and strikes all selected targets simultaneously with direct impact damage (e.g., Solar Judgment).
- **`healingChannel`:** Sustained channel applying periodic healing ticks to the target ally.
- **`strikeSequence`:** Timed melee sequence with defined cadence and forward lunge vectors.

### C. Periodic Auras ([periodicAuras.ts](file:///client/src/lib/periodicAuras.ts))
Auras centered on the caster or target:
- **Persistent Intrinsic Auras:** Unconditional auras (e.g. Righteous Fire) with indefinite duration and no activation costs.
- **Upkeep Auras:** Auras requiring continuous resource consumption per tick interval.
- **Health Safety:** Shuts off the aura if caster HP drops below `healthSafety.minimumPercent` and triggers a restart cooldown.

---

## 4. Ailments and Status Mechanics

All status effects are target-owned and managed by [damageStatusSystem.ts](file:///client/src/lib/damageStatusSystem.ts) and [ailmentSystem.ts](file:///client/src/lib/ailmentSystem.ts).

### 1. Burn (Fire)
- Applies a damage pool based on `elements.fire.igniteDamagePercent` of the triggering Fire hit.
- Deals damage over time at fixed tick intervals (`igniteTickIntervalSeconds`).
- **Fire Spread:** When a primary Fire spell hits an already Burning enemy, rolls `elements.fire.burnSpreadChance` (0–100%). If successful, copies the full Burn to all enemy allies within 4 meters. The spread copy cannot trigger further spreads (prevents infinite cascade).

### 2. Chill & Freeze (Cold)
- **Chill:** Reduces target movement and attack speed based on Chill effectiveness. Stack duration is refreshed on re-application.
- **Freeze:** Completely prevents deliberate actions (`canPerformDeliberateAction === false`). Targets cannot attack, cast, or dash. While frozen, incoming damage to the defender is reduced by 10%.
- **Opposing Cold/Fire:** Hits containing both Cold and Fire damage neutralize each other 1-to-1 prior to mitigation.

### 3. Shock & Conductivity (Light / Lightning)
- **Shock:** Increases all normal damage taken by the target by `effectPercent` (base 10% + attacker increased shock effect).
- **Conductivity:** Governs chain lightning relay chance:
  $$\text{RelayChance} = \min(100, \text{Target Shock Strength} + \text{Caster Lightning Control})$$
  $$\text{Bonus Range} = 2 + \frac{\text{Conductivity}}{25}\text{ meters}, \quad \text{Bonus Bounces} = 1 + \left\lfloor\frac{\text{Conductivity}}{50}\right\rfloor$$
- **Frozen Conductor:** When Lightning chains through a Frozen target, grants +1 bounce and +2m range. If no subsequent target is available, `elements.light.frozenConductorReturn` allows the chain to return to the original caster/source once.

### 4. Bleed (Physical)
- A non-secondary Physical hit rolls `elements.physical.bleedChance`.
- Stores a damage pool that ticks over duration.
- **Movement Reaction:** If the target changes position between ticks, that tick deals **double** damage and consumes twice the pool.

### 5. Frozen Shatter
- Occurs when a non-secondary Physical hit kills a Frozen target.
- Corpse bursts into exactly 3 blue ice shards.
- Each shard deals $\frac{1}{3}$ of the killing Physical damage as Physical, and $\frac{1}{3}$ of the Freeze power as Cold.
- Shards are fixed secondary packets scaled exclusively by `increasedFrozenShatterDamage`.

---

## 5. Spell Progression and Unlocking

Progression is character-scoped and tracked via [spellLoadout.ts](file:///client/src/lib/spellLoadout.ts) and [spellRanks.ts](file:///client/src/lib/spellRanks.ts).

```
Level 1 Casts ──> Cast Count Ledger ──> Unlocks Next Rank (Ranks 1 to 5)
```

### Elemental Threshold Unlocks:
Core elemental spells unlock on reaching cumulative elemental damage dealt on the active character:
- **Fireball:** Deal 1,000 total Fire damage.
- **Ice Storm:** Deal 1,000 total Cold damage.
- **Arc of Light:** Deal 1,000 total Lightning damage.

### Monster Skill Unlocks:
Unique monster skills configured in [monsterSpellCatalog.ts](file:///client/src/lib/monsterSpellCatalog.ts) unlock for player loadouts by killing their owning creatures:
- **Boss Skills:** 5 kills of the owning boss.
- **Elite Skills:** 100 kills of the owning elite.
- **Normal Monster Skills:** 1,000 kills of the owning monster.
- Kill totals are persisted in `localStorage` under `relics.spell-achievements.v2`.

