# Agent entry point

Read `README.md` for the project overview, `docs/systems/README.md` for the current system map, and `docs/technical/README.md` for the deep technical reference guides. The docs are organized by system, not release history. Treat current source and tests as authoritative; archived material is not a current specification. Trace owners and callers before edits, preserve IDs and save keys, validate content, regenerate relic-editor data when relic definitions change, and update the relevant system guide when current behavior changes.

## Documentation Maintenance Rule

The technical documentation must always stay synchronized with the actual codebase.

Whenever you make changes to the project that affect its architecture, core systems, data flow, file structure, conventions, or implementation details, you MUST update the relevant technical Markdown files accordingly.

This applies to all future changes, not just the initial documentation task.

### Rules:
- Never leave documentation outdated after implementing a change.
- Update existing documentation instead of creating duplicate or conflicting explanations.
- If you introduce a new system, document its purpose, structure, dependencies, and integration points.
- If you remove or replace a system, update or remove its outdated documentation.
- Keep the main documentation index updated whenever files are added, renamed, or removed.
- Ensure all documented file paths, functions, variables, and references match the actual codebase.

Treat maintaining technical documentation as a mandatory part of every relevant development task, not an optional extra.

