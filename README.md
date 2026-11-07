# Relics — system guide

Relics is a local-first, single-player browser game. The browser owns gameplay and player saves; the Node/Express server serves the built client and provides the local relic-authoring API. This guide describes the current system and its source of truth. It is not a release-by-release changelog.

## System reference documents

For deeper ownership and update guidance, start at [`docs/systems/README.md`](docs/systems/README.md) and the comprehensive [`docs/technical/README.md`](docs/technical/README.md). It links to focused guides for architecture, run flow, combat, spells, relics, progression/persistence, worlds/rooms/bosses, authoring/assets, and AI maintenance. `AGENTS.md` points coding agents to this guide set.

## Architecture

- **Client:** React + TypeScript, built and served by Vite. `client/src/main.tsx` starts the app; `client/src/App.tsx` defines routes with Wouter. Pages compose reusable UI from `client/src/components/` and game logic from `client/src/lib/`.
- **Gameplay:** `client/src/lib/` owns run creation/storage, world and room generation, creatures/stats, combat, spell casting, relic effects, progression, rewards, and save recovery. Room pages render and connect these systems; UI components should not become a second source of gameplay rules.
- **Shared contracts:** `shared/` contains relic-definition normalization, migrations, validation, rules, and editor catalogs used by both client and server. Add new mechanics in typed runtime code and update the matching shared/editor contract when needed; JSON alone cannot implement a new behavior.
- **Server:** `server/index.ts` serves the production client and mounts `server/relicEditor.ts` under `/api`. It is not an authoritative combat server or cloud-save service.
- **Assets:** bundled images, SVG icons, audio, and other static files live under `client/public/` and are referenced by their public paths. User-provided progression-tree artwork is served separately from the configured images directory.

## Source map and future-update workflow

| Concern | Primary owners | Boundary to preserve |
| --- | --- | --- |
| Routes and screen composition | `client/src/App.tsx`, `client/src/pages/` | Pages connect domain systems; keep gameplay rules out of presentation callbacks. |
| Characters and permanent progression | `client/src/lib/gameStorage.ts`, `bodyAscension.ts`, `progressionTree.ts` | Character state is local and distinct from a run. Preserve stable IDs and existing save keys. |
| Runs, maps, snapshots, results | `client/src/lib/runStorage.ts`, `runPlayerSnapshot.ts`, `runOutcome.ts`, `runStatistics.ts` | Run checkpoints and reward receipts own durable run transitions; avoid duplicating writes in UI. |
| Worlds, creatures, and encounters | `client/src/lib/worlds/`, `client/src/lib/creatures/`, `roomWaves.ts`, `enemyMovement.ts`, `bossSystem.ts`, `shrineSystem.ts`, `altarSystem.ts` | Configuration chooses content; domain modules own encounter generation and room rules. |
| Combat and spells | `creature.ts`, `damage/`, `casting.ts`, `spellSystem.ts`, `spellActionRuntime.ts`, `spellCastReceipt.ts` | Mutations and receipts belong to combat/domain owners; UI presentation is a consumer. |
| Relics | `relics.ts`, `relicEffects/`, `structuredRelics.ts`, `relicSpellSystem.ts`, `shared/relic*` | Definitions are data; shared schemas, normalization, event contracts, and runtime handlers must agree. |
| Relic authoring API | `server/relicEditor.ts`, `client/src/lib/relicDataBootstrap.ts`, `scripts/sync-relic-editor-contract.mjs` | Source defaults, generated editor files, and ignored local overrides are separate layers. |
| Bundled content | `client/src/config/` and its `index.ts` files | IDs and index order are part of saved/content compatibility. Keep each definition's ID equal to its filename. |

For a future change, first read this guide and inspect the current code paths/tests; the archived notes are historical and may describe superseded behavior. Search all callers of the owner module before editing. Decide whether the change is content-only, runtime behavior, persistence, editor/schema, or presentation, then modify the smallest owning layer. For content, add the per-item JSON and index entry; for relics, register it deliberately and regenerate editor artifacts. For save changes, retain current keys and make old records readable through explicit normalization/migration. Add or update a focused test, run the relevant checks below, and update this guide only when the system's current behavior or ownership changes. Do not add a chronological update note as a substitute for the current contract.

## Main game flow

The app routes cover character selection/profile, the main menu, a saved run's world map, rooms, boss rest/loot, and run results. A run stores its map, selected path, room progress, combat snapshots, and pending reward receipts. World/room builders choose encounters from the world, creature, boss, shrine, and room configuration; combat systems resolve actions and commit outcomes through the run/reward storage modules. Archive pages expose spells, relics, monsters, rooms, curses, and progression, while Test Area is a developer sandbox.

Player state is local to the browser. Character data and run data use separate localStorage records; permanent character progression is distinct from run-only relics, buffs, and room state. Current storage keys include `relics.characters.v1`, `relics.runs.v1`, `relics.active-character.v1`, and `relics.active-run.v1`. Keep these keys and stable content IDs unless a deliberate migration is added. Removing or renaming an ID can leave existing saves with a reference that no longer resolves. Back up browser storage before changing save formats or deleting content.

## Content data and adding entries

Game definitions are JSON data under `client/src/config/`; runtime rules remain in TypeScript. The following large catalogs are split into one JSON file per item:

| Content | Individual JSON files | Stable ordering / settings |
| --- | --- | --- |
| Spells | `client/src/config/spells/<spell-id>.json` | `spells/index.ts` (`SPELL_IDS`) |
| Progression trees | `client/src/config/progressionTrees/<tree-id>.json` | `progressionTrees/index.ts` (`PROGRESSION_TREE_IDS`) |
| Shrines | `client/src/config/rooms/shrines/<shrine-id>.json` | `rooms/shrines/index.ts` (`SHRINE_IDS`); shared generation settings are in `rooms/shrineSettings.json` |
| Boss profiles | `client/src/config/bosses/profiles/<boss-id>.json` | `bosses/index.ts` (`BOSS_PROFILE_IDS`); global spell rules are in `bosses/settings.json` |
| Body ascension relics | `client/src/config/bodyAscensionRelics/<relic-id>.json` | `bodyAscensionRelics/index.ts` (`BODY_ASCENSION_RELIC_IDS`) |
| Relics | `client/src/config/relics/<relic-id>.json` | The live registry is curated in `client/src/lib/relics.ts`; soul-tree definitions are referenced in `client/src/lib/progressionTree.ts` |

Each index preserves the original order. `client/src/config/loadOrderedJsonCatalog.ts` checks that every listed file exists and that no JSON definition is left unlisted, so a missing registry entry fails clearly instead of silently disappearing. When adding an item, use a stable ID that matches the filename, add its ID to the corresponding index/registry, and run the catalog tests. For relics, also register the definition in the appropriate runtime catalog; keeping that step explicit prevents draft, laboratory, or developer-only content from becoming live by accident. Use the JSON fixtures under `scripts/fixtures/examples/` as authoring and validation references; they are not loaded by the game.

Other configuration remains grouped by purpose, for example `creatures/`, `worlds/`, `rooms/`, `effectAnimations/`, and combat configuration. Visual assets are separate from mechanics; a JSON `image` or `icon` path must refer to an asset that is actually present.

### Bundling and content packs

These JSON files are imported by the client build. Per-item files make content easier to edit, copy, review, and preserve, but they do **not** make the game load arbitrary external mods at runtime or reduce the overall content shipped in a build. Adding or removing bundled content still requires rebuilding the client. A true drop-in/mod or downloadable content-pack system would need a separate runtime loader, validation policy, and compatibility model.

## Relic authoring and derived files

`client/src/lib/relics.ts` and the progression tree module select the relic files used by gameplay. `scripts/sync-relic-editor-contract.mjs` reads those registered definitions and the body-ascension index, then regenerates:

- `shared/relicCatalogDefaults.json` — normalized baseline definitions;
- `shared/relicAuthoringDefaults.json` — readable authoring defaults;
- `shared/relicEditorContract.json` — supported editor vocabulary and validation contract.

Run `pnpm sync:relic-editor` after changing registered relic definitions or their supported vocabulary. The `dev`, `preview`, and `build` scripts run this synchronization first. The local editor stores overrides under `data/relics/` (or `RELIC_DATA_DIR`), which is intentionally ignored by Git and should be backed up separately. The server exposes read-only runtime overrides at `GET /api/relic-data`; the editor catalog and saves use `GET /api/developer/relics` and `PUT /api/developer/relics/:id`. Production editing is disabled unless explicitly enabled; remote editing requires `RELIC_EDITOR_TOKEN`.

## Project layout

- `client/src/pages/` — route-level screens.
- `client/src/components/` — reusable UI.
- `client/src/lib/` — gameplay, persistence, and domain logic.
- `client/src/config/` — JSON game content and catalog indexes.
- `client/public/` — static assets.
- `shared/` — client/server data contracts and generated relic-editor artifacts.
- `server/` — Express server and local relic editor API.
- `scripts/`, `scripts/tests/`, `tests/` — maintenance and automated checks.
- `scripts/fixtures/examples/` — standalone authoring and test fixtures; not loaded by the game.
- `docs/systems/` — current system guides and AI maintenance workflow.
- `archive/legacy-project-material.zip` — curated bundle of the system guides only; chronological notes, draft JSON, and scratch files are excluded.

## Development and validation

Requires Node.js and pnpm. From the project root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Useful checks:

```bash
pnpm test:catalogs  # verify split JSON files, IDs, and indexes
pnpm check          # TypeScript typecheck
pnpm sync:relic-editor
pnpm build          # syncs relic data, builds the client, bundles the server
pnpm start          # serve the production build after pnpm build
```

Browser smoke scripts under `scripts/tests/` require their browser/test environment; they are separate from the catalog test and typecheck.
