# Extension and Modification Guide for AI Models

> **Purpose:** Practical, step-by-step cookbook and safety checklist for AI coding agents modifying or adding game systems.

---

## 1. Cookbook: Adding a New Relic

Follow these steps when creating a new relic:

### Step 1: Create the Authored JSON
Create a file at `client/src/config/relics/<relic-id>.json`.
- The filename **must** strictly match the `id` field inside the JSON.
- Example structure:
  ```json
  {
    "id": "ember-sigil",
    "name": "Ember Sigil",
    "description": "Increases Fire Damage by 15% and grants 10% Burn Chance.",
    "tags": ["fire", "damage", "ailment"],
    "tier": "uncommon",
    "type": "general",
    "image": "/relics/ember-sigil.svg",
    "effects": [
      {
        "trigger": "onEquipe",
        "act": "addFlatStat",
        "parameters": { "stat": "elements.fire.increasedFlatDamage" },
        "values": [15]
      },
      {
        "trigger": "onEquipe",
        "act": "addFlatStat",
        "parameters": { "stat": "elements.fire.igniteChance" },
        "values": [10]
      }
    ]
  }
  ```

### Step 2: Register in the Runtime Catalog
Open [`client/src/lib/relics.ts`](file:///client/src/lib/relics.ts):
1. Import the JSON:
   ```typescript
   import emberSigil from "@/config/relics/ember-sigil.json";
   ```
2. Add `emberSigil` to the `ALL_RELICS` array.
   - If it is a normal campaign relic, it will automatically appear in `PLACEHOLDER_RELICS`.
   - If it has `type: "curse"`, it automatically routes to `CURSES`.

### Step 3: Verify Assets & Schema
- Check that the referenced SVG icon exists under `client/public/relics/<relic-id>.svg`.
- If the relic introduces a new trigger or mechanic:
  1. Add the runtime handler to [`client/src/lib/structuredRelics.ts`](file:///client/src/lib/structuredRelics.ts) or [`client/src/lib/relicEffects/runtime.ts`](file:///client/src/lib/relicEffects/runtime.ts).
  2. Extend [`shared/relicEditorSchema.ts`](file:///shared/relicEditorSchema.ts).
  3. Add player-facing description rules to [`client/src/lib/relicEffects/printer.ts`](file:///client/src/lib/relicEffects/printer.ts).

### Step 4: Synchronize Contracts and Validate
Run the validation and sync commands:
```bash
pnpm sync:relic-editor
pnpm test:catalogs
```

---

## 2. Cookbook: Adding a New Spell

### Step 1: Create the Spell JSON
Create a file at `client/src/config/spells/<spell-id>.json`.
- The filename **must** match the `id` property.
- Multi-rank parameters must be authored as arrays representing ranks 1 through 5.
- Example structure:
  ```json
  {
    "id": "cinder-burst",
    "name": "Cinder Burst",
    "type": "projectile",
    "element": "fire",
    "damageClass": "primary",
    "cooldown": [6, 5.5, 5, 4.5, 4],
    "costs": [{ "resource": "mana", "amount": [20, 22, 24, 26, 28] }],
    "damage": { "stat": "elements.fire.flatDamage", "percentages": [140, 160, 180, 200, 230] },
    "projectileCount": [1, 1, 2, 2, 3],
    "projectileSpread": { "mode": "alternating", "stepDegrees": 10 },
    "targeting": { "mode": "targeted", "range": 12 },
    "delivery": { "speed": 600, "visual": "/projectiles/fireball.svg" }
  }
  ```

### Step 2: Register in the Spell Index
Open [`client/src/config/spells/index.ts`](file:///client/src/config/spells/index.ts) and add `<spell-id>` to `SPELL_IDS`.

### Step 3: Configure Progression or Monster Ownership
- If it is a player spell, check unlock conditions in [`client/src/lib/spellLoadout.ts`](file:///client/src/lib/spellLoadout.ts).
- If it is a monster/boss skill, link it in the creature template or boss profile.

### Step 4: Validate
```bash
pnpm test:catalogs
```

---

## 3. Cookbook: Adding a New Stat

When introducing a new stat:
1. **Declare Type:** Add the property to `CreatureStats` or `ElementStats` in [`client/src/lib/creature.ts`](file:///client/src/lib/creature.ts).
2. **Initialize Defaults:** Initialize the default value in the `Creature` constructor and in `client/src/config/creatures.json`.
3. **Register Bonus Mode:** If the stat is an `increased*` percentage modifier, register it in `PERCENT_STAT_TARGETS` in [`client/src/lib/statSystem.ts`](file:///client/src/lib/statSystem.ts).
4. **Configure Precision:** Add the stat name to the appropriate rounding filter in `calculateFinalStat` ([statSystem.ts](file:///client/src/lib/statSystem.ts#L43)).
5. **Update Editor Vocabularies:** Add the stat path to `statPaths` in `shared/relicEditorContract.json` and run:
   ```bash
   pnpm sync:relic-editor
   ```

---

## 4. Cookbook: Adding a New Shrine

1. Create `client/src/config/rooms/shrines/<shrine-id>.json`.
2. Add `<shrine-id>` to `SHRINE_IDS` in [`client/src/config/rooms/shrines/index.ts`](file:///client/src/config/rooms/shrines/index.ts).
3. Specify rarity: `"common"`, `"rare"`, `"epic"`, or `"legendary"`.
4. Run `pnpm test:catalogs` to verify catalog consistency.

---

## 5. Verification Commands and Reporting

Always run these checks before concluding a task:

```bash
# 1. Verify split catalog indexes and JSON parseability
pnpm test:catalogs

# 2. Regenerate shared relic editor artifacts if relic definitions changed
pnpm sync:relic-editor

# 3. Type check the project
pnpm check

# 4. Verify client and server production bundling
pnpm build
```

### Baseline Error Reporting Rule:
When running `pnpm check`, distinguish between:
- **Pre-existing Baseline Errors:** Existing TypeScript issues in untouched files (e.g. `PeriodicAuraVisuals.tsx`, `SpatialSkillLayer.tsx`).
- **Regressions:** New compiler errors introduced in files modified during the current turn. Regressions must always be resolved.

---

## 6. Pre-Commit Safety Checklist

Before delivering code changes:
- [ ] No game balance or combat math implemented inside React components (`client/src/pages/`, `client/src/components/`).
- [ ] Storage keys (`relics.characters.v1`, `relics.runs.v1`, etc.) are unchanged.
- [ ] Every new split-catalog JSON file has a matching ID and is registered in its catalog `index.ts`.
- [ ] Generated files (`shared/relicCatalogDefaults.json`, etc.) were regenerated via `pnpm sync:relic-editor`, not edited manually.
- [ ] Relevant documentation files in `docs/systems/` and `docs/technical/` have been updated to reflect new systems, parameters, or file paths.

