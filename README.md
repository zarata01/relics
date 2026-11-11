# Relics

Relics is a local-first, single-player browser roguelike RPG. The React/TypeScript client owns gameplay and browser saves; the Node/Express server serves the built app and provides a guarded local relic-authoring API. It is not a multiplayer or cloud-save service.

## Project orientation

- [Core project context](docs/CORE_CONTEXT.md) — compact default context for coding agents.
- [Documentation router](docs/README.md) — layered reading rules and task-to-system map.
- [System guides](docs/systems/README.md) — current ownership and system contracts.
- [Technical references](docs/technical/README.md) — on-demand implementation detail and extension recipes.

Current TypeScript, JSON, and tests are authoritative. Content IDs and browser save keys are compatibility-sensitive. Game rules belong in domain modules, not page/component callbacks; JSON configures typed runtime support rather than inventing a mechanic by itself.

## Workspace layout

- `client/` — Vite/React client, domain logic, authored content, and static assets.
- `server/` — production static server and local authoring endpoints.
- `shared/` — cross-runtime schemas, normalization, validation, and generated editor contracts.
- `scripts/` — content/contract tooling and tests.
- `docs/` — layered agent and engineering documentation.

## Development

Requires Node.js and pnpm.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Useful checks:

```bash
pnpm test:catalogs
pnpm test:effect-registry
pnpm check
pnpm sync:relic-editor
pnpm build
```

`pnpm sync:relic-editor` regenerates shared relic-editor artifacts from registered source definitions. Run it after a relic definition or supported-vocabulary change; do not hand-edit generated artifacts.
