# Layer 3 — technical references

These are on-demand implementation references. Start with [Layer 1 core context](../CORE_CONTEXT.md) and the matching [Layer 2 system guide](../systems/README.md); do not load this whole suite for ordinary tasks. Each guide supplements source inspection and focused tests rather than replacing them.

| Reference | Load for |
| --- | --- |
| [Combat and damage engine](combat-and-damage-engine.md) | hit resolution, mitigation, resources, creature lifecycle, summons, or damage receipts |
| [Spells and ailments](spells-and-ailments.md) | cast pipeline, spell costs/scaling, delivery, projectiles, spatial programs, and statuses |
| [Spell inventory](spell-inventory.md) | per-spell inventory of registered skills and embedded relic spells |
| [Spell creation system plan](spell-creation-system-plan.md) | proposed general spell contract, migration, and Spell Creator page |
| [Soul Tree Creator](soul-tree-creator.md) | draft class-tree editor, file format, recovery, and user test plan |
| [Class Tree Planner](class-tree-planner.md) | design-only tree plans, server storage, limitations, and user test plan |
| [Relic system and authoring](relic-system-and-authoring.md) | relic schemas, events/actions, structured mechanics, stacks, editor API, or generated contracts |
| [Normal relic creator audit](normal-relic-creator-audit.md) | registered normal relic structures and current creator gaps |
| [Effect combination gaps](effect-combination-gaps.md) | confirmed missing trigger/action combinations and planned shared-stack design |
| [Effect definition and parameter library](effect-definition-and-parameter-library.md) | supported trigger/action/condition vocabulary, modifier policies, registry coverage, or implementation status |
| [Gameplay flow and world generation](gameplay-flow-and-world-generation.md) | map construction, room lifecycle, encounter pacing, and world systems |
| [Persistence and progression](persistence-and-progression.md) | localStorage shape, normalization, migrations, body/soul progression, and storage recovery |
| [UI and client architecture](ui-and-client-architecture.md) | routes, RoomPage orchestration, clocks, render layers, styles, and accessibility |
| [Extension and modification guide](extension-and-modification-guide.md) | adding a relic, spell, stat, shrine, boss, or other supported content |

Implementation labels in the effect registry are deliberate: `Implemented` means runtime-backed today; `Partial` means use only its documented scope; `Unavailable` must not be authored as live behavior. Planned or idea-level work belongs in an explicitly labeled proposal, not in these current-state guides.
