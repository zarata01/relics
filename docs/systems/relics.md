# Relic system

## Source and registration

Individual relic definitions live in `client/src/config/relics/<id>.json`. `client/src/lib/relics.ts` explicitly selects and orders the gameplay catalog. This is intentional: the folder also contains test, developer, laboratory, and other definitions that must not become available merely because a JSON file was copied into the directory. Soul-tree relics are additionally assembled by `client/src/lib/progressionTree.ts`; body-ascension relics have their own per-item catalog.

The retired combined relic JSON was not imported by the application. Its IDs are represented by individual files, though some snapshot values differed; use the individual definitions and explicit catalog registrations as the current source. The retired aggregate is not part of the curated documentation bundle.

## Definition, validation, and execution

Relic JSON describes identity, ranks, tags, values, triggers, conditions, and supported actions. `client/src/lib/relicTypes.ts` and the `shared/relic*` modules define the valid vocabulary, normalization, and validation. `relicEffects/` handles ordinary effect execution; `structuredRelics.ts` routes structured event actions and managed runtime state. `relicSpellSystem.ts`, stacking helpers, status managers, and resource/damage services implement specialized behavior.

Relics react to committed game facts—such as a successful spell cast, an actual resolved hit, resource loss, a kill, a dash (`onDash`), or a periodic pulse. Event producers publish receipts; relic handlers evaluate conditions and dispatch supported actions. Keep event facts, action execution, and visual proc feedback separate. A trigger or action listed in the editor schema is not necessarily a supported combination in every context; inspect its handler and tests.

Mana receipts distinguish an **offered** restoration from mana **actually gained**: `onManaOffered` carries the full requested amount and still fires at maximum mana, while `onManaGained` and its regeneration/non-regeneration variants require positive mana accepted by the pool. Use the offered event for effects that intentionally count overflow; use gained events for effects that require a real current-mana increase.

## Lifecycle and transient state

Equipping/restoring a relic registers its runtime effects on the target creature. Upgrading, removing, restoring, death, room transition, and new-run reset have distinct cleanup rules. Source ownership is important for stacks, timed effects, shields, queues, and cooldowns; remove only the contribution owned by the effect being changed. Do not serialize presentation state or transient combat timers as permanent character progression without an explicit save design.

## Stacking and structured actions

Stacking has both local objective progress and shared named banks. Contributors may retain their own caps/provenance even when a named bank is shared. A stack consumer must use the intended shared bank and avoid double-counting the same event. The structured action system is queue-aware and uses typed handlers/conditions; adding a new mechanic requires a supported type, runtime handler, validator/printer/editor coverage, and focused tests.

## Workshop and generated files

The local Relic Workshop reads registered baselines and stores optional overrides under `data/relics/` or `RELIC_DATA_DIR`. `server/relicEditor.ts` validates writes and protects the editor endpoint; production editing must be explicitly enabled, and remote access requires a token. Saves use a temporary file followed by an atomic rename. If Windows rejects the optional file sync with `EPERM`, the completed write continues rather than rejecting an otherwise valid save. The browser's localStorage saves are separate from these server-side balance overrides.

Relic tier is presented consistently in the gallery and the run-level reward choice: common is white, uncommon green, rare blue, epic purple, legendary orange, mythique red, and ultimate black. Rare reward cards add moving light, epic cards add stars, and legendary cards add both plus a bright crown. These are presentation-only effects and honor reduced-motion preferences.

`pnpm sync:relic-editor` runs `scripts/sync-relic-editor-contract.mjs` to regenerate the baseline catalog, readable authoring defaults, and editor contract under `shared/`. Run it after a relic definition or vocabulary change and review the generated JSON. Never edit generated files as though they were the source definitions.

## Adding a relic

Add the JSON, import/register it in the correct catalog, and make any progression/world/drop registration intentionally. Check image paths, type/tier, rank values, schema validity, and whether the item is supposed to be normal, test-only, body, soul, or a curse. Run schema/catalog tests and build. Preserve the ID if saves or saved runs can refer to it.
