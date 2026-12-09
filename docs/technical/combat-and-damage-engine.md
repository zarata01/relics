# Combat and Damage Engine Technical Reference

> **Source Authority:** `client/src/lib/damage/`, `client/src/lib/creature.ts`, `client/src/lib/combatRules.ts`, `client/src/lib/creatureDeath.ts`.
> **Primary Module:** [`resolveHit.ts`](file:///client/src/lib/damage/resolveHit.ts) and [`applyDamage.ts`](file:///client/src/lib/damage/applyDamage.ts).

---

## 1. Overview and Design Principles

The combat system is a deterministic, event-driven numerical simulation executing in the browser. 
- Combat outcomes are determined by discrete **hit resolutions** and continuous **ailment / aura ticks**.
- Presentation (animations, particles, floating numbers) is an asynchronous consumer of combat facts; presentation hooks **never** alter combat math, timings, or outcomes.
- Transient combat state (cooldowns, active projectiles, projectile wakes, short-lived shields) is strictly separated from permanent character progression and run checkpoint records.

---

## 2. The 25-Stage Hit Resolution Pipeline

Every collision between an [AutoAttackProjectile](file:///client/src/lib/autoAttackProjectile.ts) and a target creature is resolved synchronously in [`resolveCreatureHitCore`](file:///client/src/lib/damage/resolveHit.ts#L42).

```mermaid
flowchart TD
    A["1. Validation & Health Gate"] --> B["2. Spell Counter (Spell Shield)"]
    B --> C["3. Marked Damage Calc & More Multiplier"]
    C --> D["4. Interception Relics & Avoidance (Dodge/Block)"]
    D -->|Dodged/Blocked| E["Early Exit (Avoided Hit Fact)"]
    D -->|Landed| F["5. Damage Scaling (Opposing Cold/Fire, Frozen Cut, Amplification)"]
    F --> G["6. Mitigation Layers (Absorb, Flat Reduce, Durability, Resistance)"]
    G --> H["7. Resource Application (applyDamageLayer: Shields, Mana-before-Life, HP)"]
    H --> I["8. Post-Mitigation Hooks (Ailments, Cold Effects, Shatter, Relic Callbacks)"]
```

### Detailed Sequential Execution Order:

1. **Target Eligibility & Health Gates:**
   - Checks if projectile is cancelled, target is alive, team alignment matches (`target.team === projectile.targetTeam`), and self-hits are allowed (`projectile.hitPolicy?.allowSelf`).
   - Evaluates `casterHealthAbovePercent`: if attacker HP is below the authored threshold, the hit aborts without impact.
   - Clears pending finalized death state if the target is still alive via [`resetFinalizedDeathIfAlive(target)`](file:///client/src/lib/creatureDeath.ts).
2. **Hard Spell Cancellation (Spell Shield):**
   - Evaluated before marked damage, dodge, or mitigation via `counterIncomingSpell(projectile, target)`.
   - If triggered, consumes a spell shield charge, sets status `"blocked"`, logs the hit telemetry, notifies `notifyDamageShieldEnds`, and returns immediately with 0 damage.
3. **Marked Hit Damage Calculation:**
   - Evaluated for non-DoT hits via `calculateMarkedHitDamage(projectile, context)`. Attaches marked bonus damage to the hit context.
4. **More Damage Multipliers:**
   - Multiplies component values by attacker "More" multipliers (`applyMoreDamageMultiplier`).
5. **Incoming Damage Snapshot:**
   - Snapshots current damages as `context.data.incomingDamage` for rule evaluation and percentage-based conditions.
6. **Interception Relic Hooks:**
   - Executes `triggerIncomingHitRelics` on the defender for non-DoT hits (unless the defender is Frozen).
   - Allows relics (e.g., `firstHitDodge`) to force a dodge or modify effective dodge/block chances.
7. **Dodge Evaluation (`dodgeLayer`):**
   - If `dodged_hit` is true or a random roll against effective dodge chance succeeds, resolves immediately with status `"dodged"`, 0 damage dealt, and dispatches `notifyAvoidedHit`.
8. **Block Evaluation (`blockLayer`):**
   - If effective block chance succeeds, resolves immediately with status `"blocked"`, 0 damage dealt, and dispatches `notifyAvoidedHit`.
9. **Commit Marked Damage:**
   - Once hit landing is guaranteed, marks are committed via `commitMarkedHitDamage`.
10. **Opposing Cold/Fire Cancellation:**
    - Resolves opposing elemental annihilation (`cancelOpposingColdFire`): equal amounts of cold and fire in the same strike neutralize each other.
11. **Frozen Defender Damage Reduction:**
    - If the defender was frozen at hit start, incoming damage is reduced by 10% (`amount * 0.9`).
12. **Damage Amplification Layer (`damageAmplificationLayer`):**
    - Evaluates defender damage-taken debuffs (such as Shock) via `getDamageStatusFacts(target)`.
    - Amplifies all non-true damage components by `(1 + totalIncrease / 100)`.
13. **Absorption Layer (`absorbLayer`):**
    - Evaluates target elemental `absorbPercent` and `absorbFlat`.
    - Mitigates damage and calls `target.absorb(...)` to store absorbed power in the target's elemental pool.
    - *Critical Invariant:* `target.absorb()` returns the power accepted by the storage cap; damage mitigation is **independent** of storage capacity.
14. **Flat Damage Reduction Layer (`reduceLayer`):**
    - Subtracts target's `reduceFlatDamage` and `reducePercentDamage` per component.
15. **Durability / Armor Layer (`durabilityLayer`):**
    - Applies `effectiveDurability = min(maxEffectiveDurabilityPercent, durability)`.
    - Mitigates damage components by `amount * (1 - effectiveDurability / 100)`.
16. **Elemental Resistance Layer (`resistanceLayer`):**
    - Calculates `effectiveResistance = min(maxEffectiveResistancePercent, resistance + increasedResistance)`.
    - True damage bypasses resistance completely.
    - Negative resistance increases incoming damage (`resistanceAmplified`).
17. **Damage Application Layer ([`applyDamageLayer`](file:///client/src/lib/damage/applyDamage.ts)):**
    - Checks `isInvulnerable(target)`. If invulnerable, zero resource damage is dealt.
    - Consumes elemental shields (`consumeElementalShields`).
    - Consumes universal temporary shields (`expireTemporaryShields`, `target.loseShield`).
    - Evaluates **Mana Before Life / Mind Over Matter** (`redirectLifeDamageToMana`).
    - Enforces health floors (e.g. self-damage safety `minimumHealthPercent`).
    - Deducts remaining damage from target HP (`target.loseHealth`).
18. **Alignment Layer (`alignmentLayer`):**
    - Applies alignment modifiers for primary non-DoT hits.
19. **Telemetry Emission:**
    - Emits authoritative hit receipt via `publishHit(projectile, resolution)`.
20. **Status Application (`applyHitDamageStatuses`):**
    - Rolls chances for Shock, Bleed, etc., based on projectile elements and attacker stats.
21. **Cold Effects Application (`applyHitColdEffects`):**
    - Rolls Chill and Freeze chances; applies chill stacks or freeze durations.
22. **Frozen Shatter Reaction (`tryFrozenShatterOnHit`):**
    - If target was Frozen and hit with physical damage, triggers Frozen Shatter mechanics.
23. **Fire Spread Check:**
    - If hit contained Fire damage and target was Burning (or spell has `spreadOnApply`), flags `fireSpreadEligible = true`.
24. **Omnivamp / Lifesteal (`applyOmnivamp`):**
    - Heals attacker based on total non-secondary damage dealt to an opposing target.
25. **Relic Resolution Notification (`notifyResolvedHit`):**
    - Dispatches confirmed hit facts to active relics (`onHit`, `onDamageTaken`, `onHpLost`, etc.).

---

## 3. Resource Routing & Mitigation Math ([applyDamage.ts](file:///client/src/lib/damage/applyDamage.ts))

When incoming damage reaches `applyDamageLayer`, resources are consumed in a strict priority:

```
Incoming Damage Components
          │
          ▼
┌───────────────────────────────┐
│ 1. Elemental Shields          │──> Absorbs matching element only
└───────────────────────────────┘
          │ (Remaining Damage)
          ▼
┌───────────────────────────────┐
│ 2. Universal Shields          │──> Absorbs all damage types
└───────────────────────────────┘
          │ (Damage Reaching Life)
          ▼
┌───────────────────────────────┐
│ 3. Mana Before Life (MoM)     │──> Redirects % of damage to current Mana
└───────────────────────────────┘
          │ (Final Net HP Damage)
          ▼
┌───────────────────────────────┐
│ 4. Target Health (Current HP) │──> Clamped by minimumHealthPercent
└───────────────────────────────┘
```

### Proportional Component Tracking:
Universal shield loss and HP loss are distributed proportionally across the remaining post-elemental components:
$$\text{ratio} = \frac{\text{Component Amount}}{\text{Total Post-Elemental Incoming}}$$
$$\text{hpDamageByElement}[E] = \text{ratio} \times \text{actualHpDamage}$$
This ensures that downstream on-damage relic conditions accurately distinguish physical, fire, cold, and light damage even after shield mitigation.

---

## 4. Creature Entity Architecture ([creature.ts](file:///client/src/lib/creature.ts))

The [`Creature`](file:///client/src/lib/creature.ts#L180) class represents any combatant (Player, Normal Enemy, Elite, Boss, Minion, Test Dummy).

### Stat Organization:
- `baseStats`: Clean, un-augmented base configuration loaded from creature JSON templates.
- `statBonuses`: [StatBonusBuckets](file:///client/src/lib/statSystem.ts#L4) separating `flat` and `percent` modifiers for every stat path.
- `stats`: The active, resolved numeric stat dictionary read by the simulation.
- `counters`: Run and room-scoped integer counters (attacks performed, spells cast, hits taken).

### Stat Calculation Formula ([statSystem.ts](file:///client/src/lib/statSystem.ts#L38)):
$$\text{FinalStat} = (\text{BaseValue} + \text{FlatBonus}) \times \left(1 + \frac{\text{PercentBonus}}{100}\right)$$
- Any stat named with the prefix `increased` (e.g. `increasedMaxHp`) automatically targets the underlying base stat (`maxHp`) in `bonuses.percent`.
- Rounding rules preserve floating precision for rates (attack speed, cooldown recovery, DoT intervals).

### Resource Mutation Invariants:
- Maximum-HP and maximum-mana increases change capacity only; they do not offer healing or mana. Decreases clamp the current pool without emitting HP-loss or mana-spending events.
- **`loseHealth(amount, context)`**: Never reduces HP below 0. Emits `emitHpLoss` with causal context (`sourceId`, `lineage`).
- **`heal(amount)`**: Scaled by `stats.healingPower`. Requires `stats.can_heal_by_spells > 0`. Evaluates stack-based healing modifiers (`modifyHealingByStacks`).
- **`gainMana(amount, context)`**: Dispatches `emitManaGain`. Distinguishes `onManaOffered` (fires even at maximum mana) from `onManaGained` (requires actual positive resource increase).
- **`spendMana(amount)`**: Handled via `spendManaDetailed`. Evaluates `manaEfficiency` and `reducedManaSpending`.

---

## 5. Death, Rescue, and Lifecycle Cleanup ([creatureDeath.ts](file:///client/src/lib/creatureDeath.ts))

When a creature's `stats.currentHp` reaches 0:

```
Current HP reaches 0
          │
          ▼
┌────────────────────────────────────────┐
│ 1. Rescue Interception (onBeforeDeath) │──> preventDeath relic mechanic
└────────────────────────────────────────┘
          │ (Not rescued)
          ▼
┌────────────────────────────────────────┐
│ 2. Death Telemetry & Snapshotting      │──> Capture ailment/status facts
└────────────────────────────────────────┘
          │
          ▼
┌────────────────────────────────────────┐
│ 3. Reward Distribution                 │──> Blood shards, Soul shards, XP
└────────────────────────────────────────┘
          │
          ▼
┌────────────────────────────────────────┐
│ 4. Relic onKill / onDeath Callbacks    │──> Minion root-owner routing
└────────────────────────────────────────┘
          │
          ▼
┌────────────────────────────────────────┐
│ 5. Transient State Cleanup             │──> Clear buffs, auras, projectiles
└────────────────────────────────────────┘
```

1. **Rescue Phase (`onBeforeDeath`):**
   - Evaluates `preventDeath` structured mechanics before declaring death.
   - If triggered, restores a percentage of health, grants temporary invulnerability, and sets the mechanic's cooldown.
2. **Finalized Death (`finalizeCreatureDeath`):**
   - Marks creature as dead (`isAlive() === false`).
   - Captures status facts for post-mortem evaluations (`captureDeathDamageStatusFacts`).
   - Releases accumulated blood shards: 1 whole blood shard per 16 HP lost by the player is dropped at the killed monster's location.
3. **Transient vs. Permanent Boundaries:**
   - Death clears spatial skills, periodic auras, and transient buffs.
   - Death does **not** erase player permanent inventory, character progression, or already-claimed room reward receipts.

---

## 6. Minions and Summon Mechanics ([summonSystem.ts](file:///client/src/lib/summonSystem.ts))

- Minions are standard `Creature` instances carrying `minionMetadata`:
  ```typescript
  type MinionMetadata = {
    summonerId: string;
    rootOwnerId: string;
    summonSkillId: string;
    level: number;
  };
  ```
- **Team & Stats:** Minions inherit their summoner's team and are generated using their summoner's level at spawn time.
- **Relic Routing:** On-kill relic effects trigger for the minion's combat identity, but persistent reward receipts and experience route to the `rootOwnerId`.
- **Wolves' Lair:** Stationary structure (`client/src/config/creatures/wolves-lair.json`) with 0 auto-attack damage whose sole combat ability is executing the reusable `summon-wolves` contract.

