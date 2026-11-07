# Content authoring, assets, and the relic editor

## JSON content layout

Each split catalog uses one definition file per item and an ordered `index.ts` list:

| Catalog | Definition files | Index/settings |
| --- | --- | --- |
| Spells | `client/src/config/spells/<id>.json` | `spells/index.ts` |
| Progression trees | `client/src/config/progressionTrees/<id>.json` | `progressionTrees/index.ts` |
| Shrines | `client/src/config/rooms/shrines/<id>.json` | `rooms/shrines/index.ts`, `rooms/shrineSettings.json` |
| Boss profiles | `client/src/config/bosses/profiles/<id>.json` | `bosses/index.ts`, `bosses/settings.json` |
| Body ascension | `client/src/config/bodyAscensionRelics/<id>.json` | `bodyAscensionRelics/index.ts` |
| Relics | `client/src/config/relics/<id>.json` | Curated registration in `client/src/lib/relics.ts` and `progressionTree.ts` |

For split catalogs the filename and JSON `id` must match. The index controls order; `loadOrderedJsonCatalog.ts` rejects a definition file that is missing from the index or an index entry without a file. This lets the build fail loudly rather than silently omit content.

Other focused configuration includes worlds, creatures, room combat, room spawns, effect animations, spells, relic tags, and presentation. Avoid merging data-only records into a new mega-file. When adding a mechanic not already supported, implement the behavior in TypeScript and extend types, validation, printers, editor contract, and tests as required.

## Assets

Static files bundled with the client live in `client/public/` and are referenced by public URLs such as `/relics/<id>.svg`. The main-menu, sigil, and world-map artwork is served from `images/backgrounds/` at `/images/backgrounds/<filename>` in development, preview, and production. Check that each JSON asset path exists and that labels/alt text identify the asset. Some user-provided progression-tree artwork is served from a separate configurable folder and is not ordinary bundled source content. Keep generated previews and local user assets out of the game source unless they are approved runtime assets.

## Relic editor

The Express API exposes public runtime overrides separately from the guarded developer editor. The editor's baseline is the registered source catalog; writes are validated against its current schema and saved outside browser player storage. Keep source JSON, generated shared editor artifacts, and local balance overrides distinct. Back up `data/relics/` separately if it contains user work; it is intentionally ignored by Git.

Relevant environment settings include `RELIC_DATA_DIR`, `RELIC_EDITOR_ENABLED`, `RELIC_EDITOR_TOKEN`, `PROGRESSION_TREE_IMAGES_DIR`, and `PORT`. Local editor access is designed for local development; production editing must be explicitly enabled and remote access must use a token.

## Examples and drafts

Authoring examples are test fixtures under `scripts/fixtures/examples/`; validation scripts read them, but the game does not. The unregistered draft pack was removed from the active tree and is not part of the current content catalog. Do not register a draft merely because it has a JSON definition; review and promote it deliberately.
