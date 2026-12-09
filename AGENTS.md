# Agent entry point

## Context-loading protocol

1. Start with [`docs/CORE_CONTEXT.md`](docs/CORE_CONTEXT.md) only. Do **not** read the entire codebase, every system guide, or the technical suite by default.
2. Classify the request, then use [`docs/README.md`](docs/README.md) to select only relevant Layer 2 system guides. Use `rg` to find source owners, callers, types, and focused tests before opening large files.
3. Read a Layer 3 technical guide only when its matching system change needs its detailed pipeline, schema, or extension recipe. Do not reread documentation already available in this session unless it changed or a precise detail is needed.
4. Treat current source and executable tests as authoritative. Historical archives, unregistered drafts, UI labels, and JSON shape alone are not proof that a behavior is implemented.

Trace owners and callers before edits. Preserve IDs and save keys, describe content checks for the user, regenerate relic-editor data when relic definitions or supported vocabulary changes, and avoid unrelated exploration. The current system map is [`docs/systems/README.md`](docs/systems/README.md); deep references are [`docs/technical/README.md`](docs/technical/README.md).

## Testing ownership

The user performs all testing. Work on code and documentation; do not run tests, builds, type checks, smoke tests, or other validation. For each change, provide a tailored user test plan with setup, steps, and expected results, including relevant edge cases, interactions, regressions, and persistence. Clearly state that checks were not run.

## Documentation maintenance

Documentation is part of the implementation. When a change affects architecture, ownership, data flow, file structure, conventions, save shape, or behavior, update the smallest relevant Layer 2/Layer 3 guide and its index link if needed. Update `CORE_CONTEXT.md` only when its compact cross-project facts change. Do not copy the same explanation into multiple layers; link to the owning guide instead. Follow the status vocabulary in `docs/README.md`: never present Partial, Planned, Idea, or Deprecated work as implemented.

Use [`docs/systems/development-and-ai-workflow.md`](docs/systems/development-and-ai-workflow.md) for validation and the full documentation-update checklist.

## Naming

Follow [`docs/technical/naming-conventions.md`](docs/technical/naming-conventions.md) for new and changed code and data. Consult [`docs/technical/naming-audit.md`](docs/technical/naming-audit.md) before changing existing identifiers, especially persisted or dynamically accessed names. Preserve compatibility and distinguish concepts by behavior rather than spelling alone.

## Relic scaling and modifier immunity

Keep **relic-rank scaling** separate from **creature modifier scaling**. An authored value may use a rank array for damage, cooldown, projectile count, duration, radius, targets, costs, stacks, or another supported scalable field even when it is immune to creature modifiers.

Every modifier-sensitive authorable field must declare a policy:

- **Affected** (default): resolve rank first, then apply normal eligible creature modifiers.
- **Fixed/immune:** resolve rank first, then skip the named modifier category.

Equal rank values do not prove a field is fixed. Implement and validate immunity at the value-resolution owner. When adding or changing a modifier-sensitive relic/effect/spell field, update the typed schema, validator, runtime resolver, printer, editor contract, and developer authoring metadata together. The authoring UI must derive its choices and implementation-status warnings from those shared registrations. Do not expose a fixed/immune toggle until runtime and printer support exist.
