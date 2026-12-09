# Relics core context

**Load this file at the start of a coding task.** It is the regular working context; do not load every guide by default. Use the [documentation router](README.md) to select only the system documents and source owners needed for the task.

## Purpose and current state

Relics is a local-first, single-player browser roguelike RPG. The player chooses a character, advances through generated world maps and rooms, fights with spells and relics, and keeps permanent progression while a run holds temporary combat state and rewards.

The game is an active local project with implemented, playable systems. The repository documents **current implemented behavior** unless a document explicitly labels something `Partial`, `Planned`, `Idea`, or `Deprecated`. Current source and executable tests remain the authority if a guide and code disagree.

## Architecture and non-negotiable boundaries

- **Client-authoritative game:** React + TypeScript + Vite run gameplay in `client/src/`. React pages/components render state and dispatch actions; domain rules live in `client/src/lib/`.
- **Developer tools:** Tool-specific client code lives under `client/src/developer/` in separate folders. Shared gameplay services and presentation remain in their existing owners.
- **Local supporting server:** Express in `server/` serves the production bundle and guarded local relic-authoring endpoints. It is not multiplayer, cloud-save, or authoritative combat infrastructure.
- **Shared contracts:** `shared/` owns schemas, normalization, migrations, rules, and generated relic-editor catalogs used across client, server, and tooling.
- **Authored content:** JSON lives in `client/src/config/`; deterministic indexes/registries make IDs and order compatibility-sensitive. JSON configures supported behavior—new mechanics also require typed runtime support.
- **Persistence:** browser character state, run state, and transient combat state have separate owners. Preserve stable content IDs and save keys; add migrations before changing persisted shapes.

## Change constraints

Trace the owner and callers before an edit. Keep game math, persistence transitions, and event receipts out of JSX. For relic definition or supported-vocabulary changes, update the schema/validator/runtime/printer/editor metadata together and run `pnpm sync:relic-editor`; generated files are outputs, not sources. Rank scaling and creature-modifier immunity are separate: rank values resolve first, and any modifier-sensitive field needs an explicit affected/fixed runtime policy.

## Navigate on demand

- [Documentation router](README.md) — choose the smallest relevant context set.
- [Layer 2 system map](systems/README.md) — ownership, change boundaries, and task routing.
- [Layer 3 technical references](technical/README.md) — code-level flows, data contracts, and extension recipes.
- [Development and documentation workflow](systems/development-and-ai-workflow.md) — validation and how to keep this map current.

