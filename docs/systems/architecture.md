# Architecture and source ownership

## Runtime shape

The project is a local-first browser game. React and TypeScript run the game client; Vite serves it during development and bundles it for production. `client/src/main.tsx` starts React and `client/src/App.tsx` defines Wouter routes. The Express process in `server/index.ts` serves the production assets and mounts the relic-authoring API. Combat is simulated in the client; the server is not a cloud account, multiplayer, or authoritative combat service.

`shared/` holds contracts used across client and server: relic normalization and migration, schema validation, rule vocabularies, stat/damage conditions, and generated editor catalogs. Keep these definitions independent of React so source data can be validated and used by the server.

## Ownership map

| Area | Main source owners | Responsibility |
| --- | --- | --- |
| Route selection and screen composition | `client/src/App.tsx`, `client/src/pages/` | Connect screens and domain services; not the source of combat rules. |
| Reusable presentation | `client/src/components/`, `client/src/contexts/` | Render state, collect user input, expose feedback. |
| Game entities and statistics | `client/src/lib/creature.ts`, `client/src/lib/creatures/` | Creature state, stats, templates, and entity-level operations. |
| Combat | `client/src/lib/damage/`, spell modules, `structuredRelics.ts` | Resolve actions and publish domain events/receipts. |
| Run/map/save state | `runStorage.ts`, `runPlayerSnapshot.ts`, `runOutcome.ts`, `runStatistics.ts` | Persist run state, entry/exit transitions, snapshots, and settlement. |
| World and room generation | `client/src/lib/worlds/`, `roomWaves.ts`, room-system modules | Select world content, construct encounters, and own room-specific rules. |
| Content | `client/src/config/` | JSON definitions and deterministic catalog indexes consumed by TypeScript. |
| Developer tools | `client/src/developer/` | Separate Rooms, Test Area, Room Lab, Relic Workshop, and Effect Creator implementations; shared editor code lives under `developer/shared/`. |
| Relic authoring | `server/relicEditor.ts`, `relicDataBootstrap.ts`, `scripts/sync-relic-editor-contract.mjs` | Validate and serve optional relic overrides and generate editor defaults/contracts. |

## Data flow

Bundled JSON definitions are imported by Vite from `client/src/config/`. For the split catalogs, an `index.ts` lists stable IDs in authored order; `loadOrderedJsonCatalog.ts` maps files into the runtime catalog and rejects missing or unindexed definitions. Runtime services read those definitions and perform actual mutations. UI components display results; they should not reimplement the rules.

Relic data has an additional authoring path: source relic JSON and runtime registrations feed the synchronization script, which regenerates `shared/relicCatalogDefaults.json`, `shared/relicAuthoringDefaults.json`, and `shared/relicEditorContract.json`. At runtime the server may expose local saved overrides. These overrides are separate from bundled source and from the browser's character/run saves.

## Routes

The primary route owners in `App.tsx` are character/profile (`/`), main menu (`/main`), world map (`/world-map/:runId`), room (`/room/:runId/:roomId`), boss rest (`/boss-rest/:runId`), and run results (`/run-results/:runId`). Archive screens expose relics, curses, spells, monsters, rooms, and progression. `/rooms` is the developer Rooms archive; `/test-area` and `/test-area/multi` use the same sandbox with one or three dummies; `/developer/relics` is the relic workshop. Effect Creator and Room Lab keep their existing `/developer/` routes. Tool moves do not change navigation, route access, server APIs, or storage keys.

Tool-only components and helpers live in their respective `client/src/developer/` subfolders. Shared combat logic and presentation remain in `lib/` and `components/`; `styles/test-area.css` also serves campaign combat, and `relicEditor.css` is shared by both editors and the application startup notice. Preserve their existing global import order.

## Invariants for changes

- Keep domain behavior in domain modules and shared contracts, not in JSX-only callbacks.
- Trace the producer and consumers of every event/receipt before changing it.
- Keep permanent character data, run state, and transient combat state separate.
- A configuration edit can tune an existing mechanic; a new mechanic also needs runtime code, types/validation, presentation where applicable, and tests.
- Preserve storage keys and content IDs unless adding an explicit backward-compatible migration.
