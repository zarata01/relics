# Relics Technical Reference Index

> **Primary Audience:** AI coding agents, autonomous pair programmers, and engine developers.
> **Scope:** Architectural foundations, domain subsystems, state ownership, data contracts, and safe extension patterns for the Relics project.

---

## 1. Executive System Overview

**Relics** is a local-first, single-player tactical roguelike RPG that runs entirely in the browser. 

### Key Architectural Pillars:
- **Client-Authoritative Simulation:** All game logic, combat calculations, movement, projectile collision, and state transitions execute entirely inside the React/TypeScript client (`client/src/lib/`).
- **Headless Node Server:** The Express server (`server/index.ts`) serves bundled client assets in production and provides a guarded REST API (`server/relicEditor.ts`) for local relic authoring and balance overrides. It is **not** an authoritative game server, cloud database, or multiplayer backend.
- **Split-Catalog Data Model:** Authored game content (spells, relics, shrines, bosses, progression trees, body ascension nodes) is stored as modular, individual JSON files under `client/src/config/`, cataloged by deterministic `index.ts` files and loaded via [loadOrderedJsonCatalog.ts](file:///client/src/config/loadOrderedJsonCatalog.ts).
- **Separation of Concerns:** 
  1. *Presentation layer* (`client/src/components/`, `client/src/pages/`) only renders state and dispatches user actions; it never implements game math or authoring rules.
  2. *Domain layer* (`client/src/lib/`) maintains creature state, resolves hits, handles spells, tracks stacking, and computes rewards.
  3. *Shared contracts* (`shared/`) provides cross-runtime schemas, Zod validators, normalization algorithms, and generated editor catalogs shared between client, server, and tooling.

---

## 2. Technical Documentation Navigation

This suite provides deep, authoritative technical guides designed so AI coding agents can work on any subsystem without re-reading the entire repository:

| Document | Topic & Focus Areas |
| :--- | :--- |
| [Combat & Damage Engine](combat-and-damage-engine.md) | The 25-stage hit resolution pipeline (`resolveHit.ts`), damage layers, mitigation, resource routing (`applyDamage.ts`), `Creature` lifecycle, stats and stat buckets, summons. |
| [Spells & Ailments](spells-and-ailments.md) | Spell definition schemas, casting pipeline (`casting.ts`), mana snapshotting/receipts, volley/projectile delivery, spatial programs, auras, ailment mechanics (Burn, Freeze, Shock, Bleed, Shatter). |
| [Relic System & Authoring](relic-system-and-authoring.md) | Relic JSON schemas, registration in `relics.ts`, effect runtime, structured mechanics, stacking tracks, relic editor REST API, and contract synchronization. |
| [Gameplay Flow & World Generation](gameplay-flow-and-world-generation.md) | 20-layer map generation, stage distribution, room lifecycle (checkpoint -> play -> claim -> departure), room types (normal, elite, shrine, altar, cache, anomaly, boss), adaptive difficulty. |
| [Persistence & Progression](persistence-and-progression.md) | Browser `localStorage` schema, dual-track leveling (Body/Soul), bestiary progression, milestone notices, storage quota compaction, and backward-compatible migrations. |
| [UI & Client Architecture](ui-and-client-architecture.md) | Wouter route topology, `RoomPage` orchestration, spatial/particle layers, decoupled game clocks, CSS cascade order (`index.css`), and accessibility. |
| [Extension & Modification Guide](extension-and-modification-guide.md) | Step-by-step developer checklists for adding relics, spells, monsters, bosses, rooms, and stats, with verification workflows and common pitfalls. |

---

## 3. High-Level Workspace Structure

```
relics/
├── AGENTS.md                  # Instructions and mandatory rules for AI models
├── README.md                  # Project overview and high-level system guide
├── package.json               # Node dependencies and npm scripts
├── client/                    # Frontend client (Vite + React 19 + TypeScript)
│   ├── public/                # Static assets (SVGs, icons, audio, projectile art)
│   └── src/
│       ├── App.tsx            # Main router & root application wrapper
│       ├── main.tsx           # Application entry point
│       ├── components/        # Reusable UI widgets and combat render layers
│       ├── config/            # Authored JSON catalogs and split-catalog loaders
│       ├── contexts/          # React contexts (Theme, etc.)
│       ├── lib/               # Authoritative game logic, domain services, combat
│       │   ├── creatures/     # Monster templates and loader
│       │   ├── damage/        # Complete 25-stage hit resolution pipeline
│       │   ├── relicEffects/  # Relic triggers, acts, conditions, printers
│       │   ├── rooms/         # Room-specific subsystems (altars, shrines, etc.)
│       │   └── worlds/        # World map, biomes, and encounter generators
│       ├── pages/             # Page components (RoomPage, WorldMapPage, etc.)
│       └── styles/            # Modular CSS files loaded in strict cascade order
├── server/                    # Node.js backend
│   ├── index.ts               # Express entry point & static asset serving
│   └── relicEditor.ts         # Relic workshop REST API & atomic override storage
├── shared/                    # Code shared between client, server, and scripts
│   ├── readableRelic.mjs      # Relic definition normalization & shorthand parser
│   ├── relicEditorSchema.ts   # Zod validation schema for all relic properties
│   └── relic*Contract.json    # Generated editor catalogs and vocabularies
├── scripts/                   # Tooling, contract generators, and tests
│   ├── sync-relic-editor-contract.mjs # Regenerates shared editor contracts
│   └── tests/                 # Node test runner validation suites
└── docs/                      # Technical documentation & architecture guides
    ├── systems/               # Architectural summaries and system map
    └── technical/             # Deep technical references for AI models (this folder)
```

---

## 4. Fundamental Invariants for AI Models

When modifying or extending this codebase, **always obey these immutable engineering rules**:

1. **Maintain Documentation Synchronization:** Any change altering architecture, data structures, storage keys, mechanics, or file paths must immediately be documented in both the relevant system guide (`docs/systems/`) and technical guide (`docs/technical/`).
2. **Never Put Domain Logic in Presentation:** React components and JSX event callbacks must never calculate damage, deduct costs, award experience, or advance stage progression directly. Delegate all domain operations to `client/src/lib/`.
3. **Preserve Storage Keys & Content IDs:** Browser save keys (`relics.characters.v1`, `relics.runs.v1`, etc.) and content item IDs are persistent identifiers stored in user browsers. Never rename or repurpose them without explicit migration logic.
4. **Distinguish Event Receipts from Actions:** Downstream effects must react to confirmed *receipts* (e.g., `onSuccessfulSpellCast`, `onHpLost`, `onManaGained`), never requested or unvalidated intent.
5. **Separate Pure Data from Executable Rules:** Adding an authored JSON file or extending a schema does not create new gameplay behavior by itself. New mechanics require typed runtime handlers in TypeScript.
6. **Maintain Catalog-Index Parity:** Every split-catalog definition file in `client/src/config/<catalog>/<id>.json` must have a filename matching its internal `id` and must be explicitly registered in `client/src/config/<catalog>/index.ts`.
7. **Run Contract Sync on Relic Changes:** Whenever editing relic definitions or shared relic schemas, run `pnpm sync:relic-editor` to regenerate `shared/relicCatalogDefaults.json`, `shared/relicAuthoringDefaults.json`, and `shared/relicEditorContract.json`.

