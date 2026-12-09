# Documentation router

This project uses layered documentation so an agent can preserve context without loading the whole repository. Read the smallest layer that answers the current task, then verify affected assumptions in the source and tests.

## Layer 1 — core context (default)

Read [CORE_CONTEXT.md](CORE_CONTEXT.md) at the start of every implementation task. It contains the project purpose, architecture boundaries, compatibility constraints, implementation status convention, and links below. It is intentionally short.

## Layer 2 — system context (load by task)

Read one or more guides in [systems/](systems/README.md) after identifying the owner:

| Task touches | Load first |
| --- | --- |
| App routes, client/server boundary, shared contracts | [architecture](systems/architecture.md) |
| Runs, maps, checkpoints, rewards, outcomes | [gameplay flow](systems/gameplay-flow.md) |
| Creatures, stats, hits, damage, combat timing | [combat and creatures](systems/combat-and-creatures.md) |
| Spells, casts, projectiles, ailments, monster skills | [spells and statuses](systems/spells-and-statuses.md) |
| Relic definitions, effects, stacks, workshop, contracts | [relics](systems/relics.md) |
| Saves, character progress, migrations, achievements | [progression and persistence](systems/progression-and-persistence.md) |
| Worlds, room types, encounters, shrines, bosses | [worlds, rooms, and bosses](systems/worlds-rooms-and-bosses.md) |
| JSON catalogs, assets, authoring, editor API | [authoring, assets, and editor](systems/authoring-assets-and-editor.md) |
| Pages, components, styling, layout | [styles and UI](systems/styles-and-ui.md) |
| Process, checks, or documentation updates | [development workflow](systems/development-and-ai-workflow.md) |

Layer 2 records current ownership and invariants. It does not replace inspecting the actual owner, callers, schemas, and focused tests.

## Layer 3 — feature and implementation detail (only when needed)

[Naming conventions](technical/naming-conventions.md) and the [naming audit](technical/naming-audit.md) record the project standard and migration status.

[technical/](technical/README.md) contains code-level pipelines, data relationships, and extension recipes. Load only the matching reference after Layer 2 identifies a complex or cross-cutting change. The technical effect registry is also the source for what is `Implemented`, `Partial`, or `Unavailable`; do not infer support from an editor control or JSON shape.

## Status vocabulary

- **Current / Implemented:** present in the current source and expected to work.
- **Partial:** present with documented limits; do not silently treat the missing part as supported.
- **Planned:** approved future work, not runtime behavior.
- **Idea:** unapproved exploration, not a requirement.
- **Deprecated:** retained only for migration or history; do not extend it.

Unlabelled descriptions in active system and technical guides mean current behavior. Historical archives, scratch material, and unregistered draft content are not specifications.

## Efficient reading protocol

1. Read Layer 1 once per session; do not reread it unless it changes or context is lost.
2. Classify the task, use the table to open only relevant Layer 2 guides, then use `rg` to find owners, callers, types, and tests.
3. Open Layer 3 only for the exact feature/pipeline involved. Search within large files before reading sections.
4. Treat source and tests as the tie-breaker. Update the smallest relevant documentation files after behavior, ownership, architecture, data shape, or convention changes.
