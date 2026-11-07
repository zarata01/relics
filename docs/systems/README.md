# System documentation index

This guide set reorganizes the archived technical notes into current, system-based references. It uses the application source as the authority and excludes chronological release notes, unregistered draft content, scratch logs, and the retired combined relic snapshot. Read this index first, then follow the relevant system guide.

## What was in the old archive

The archive held 328 entries: 111 system-topic documents, 133 chronological update documents, 56 root-level technical/working notes, 4 route notes, 20 unregistered relic-draft files, one retired aggregate relic catalog, and 3 scratch outputs. Much of the text repeated implementation history or contained descriptions that no longer matched the source. The guides below retain the durable system contracts and current source ownership; release-by-release material is intentionally not copied into the new archive.

`archive/legacy-project-material.zip` is now a curated bundle of these Markdown guides only. The full pre-conversion bundle was kept outside the project workspace during conversion, not in the deliverable.

## Guides

- [Architecture and source ownership](architecture.md) — app startup, client/server boundary, data flow, and subsystem owners.
- [Gameplay and run lifecycle](gameplay-flow.md) — character-to-run flow, maps, rooms, checkpoints, rewards, and outcomes.
- [Combat and creatures](combat-and-creatures.md) — creature state, stat ownership, damage resolution, statuses, and cleanup.
- [Spells and status effects](spells-and-statuses.md) — definitions, casting, spell progression, delivery, enemy skills, and statuses.
- [Relics](relics.md) — catalog registration, event/action execution, stacks, editor, and generated contracts.
- [Progression and persistence](progression-and-persistence.md) — character progression, save ownership, stable IDs, and migrations.
- [Worlds, rooms, and bosses](worlds-rooms-and-bosses.md) — encounter generation and the structured room catalogs.
- [Content, assets, and authoring](authoring-assets-and-editor.md) — per-item JSON conventions, static assets, and relic authoring.
- [Styles and UI layout](styles-and-ui.md) — CSS entry point, feature ownership, cascade order, and safe UI styling changes.
- [Development and AI update workflow](development-and-ai-workflow.md) — how to trace, change, validate, and document future work.

## Deep Technical Reference for AI Models

For exhaustive, code-level technical breakdowns, sequence diagrams, and modification recipes, refer to the [Technical Reference Suite](../technical/README.md):
- [Combat and Damage Engine](../technical/combat-and-damage-engine.md)
- [Spells and Ailments](../technical/spells-and-ailments.md)
- [Relic System and Authoring](../technical/relic-system-and-authoring.md)
- [Gameplay Flow and World Generation](../technical/gameplay-flow-and-world-generation.md)
- [Persistence and Progression](../technical/persistence-and-progression.md)
- [UI and Client Architecture](../technical/ui-and-client-architecture.md)
- [Extension and Modification Guide](../technical/extension-and-modification-guide.md)

## Reading rule

Treat current TypeScript, current JSON, and executable tests as authoritative. These guides explain ownership and contracts to make source inspection faster; they are not a substitute for checking call sites when changing behavior. The historical material is intentionally not an active specification.
