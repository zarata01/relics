# Worlds, rooms, and bosses

## World and encounter source

World definitions and encounter parameters live under `client/src/config/worlds/`; `client/src/lib/worlds/` resolves them into room encounter plans, creature selection, level bands, and relic assignment. Creature templates under `client/src/config/creatures/` define reusable enemy data and skill profiles. Preserve seeded generation inputs when reproducibility is required: changing candidate ordering or random draw counts can change saved encounters even if weights appear equivalent.

## Run map

`runStorage.ts` creates a 20-layer map with connected alternatives and saved room/encounter plans. A player follows one available route node at a time. The world map renders the saved route as biome-colored dotted connections from a base node to the first-layer rooms; choosing a room plays the route-lighting presentation before calling `enterRoom`, so persistence remains owned by `runStorage.ts`. Layer progression, room identity, world sequence, and map seed are persisted; map generation and encounter construction are not a display-only concern.

Stage 1 is always a normal encounter and stage 20 is always the boss. The eighteen middle stages use `STAGE_ROOM_DISTRIBUTION` in `runStorage.ts`: exactly one Anomaly, one Cache, two Elites, two-to-three Altars, and two-to-three Shrines. The remaining eight-to-ten middle stages are normal encounters. Each stage can still present connected room alternatives, but all rooms within the stage use that stage's scheduled type, so a branch choice cannot bypass or duplicate the run's room-category budget.

## Room-specific systems

Room services separate distinct behaviors:

- `roomWaves.ts` / `roomPressure.ts` — scheduled groups, portals, pressure and living-enemy constraints.
- `shrineSystem.ts` — seeded shrine selection, blessings/trade-offs, guardian plans, and claim state.
- `altarSystem.ts` — offers, payments, resource constraints, and reward ledger integration. Health offerings are paid continuously at 25% of current HP per second, slowing as they approach the 5% HP floor; phases have a three-second wait between claims. `RoomPage` presents each accepted health-cost pulse with altar-only visual and sound feedback; this presentation does not classify the cost as damage or change rewards.
- `cacheSystem.ts` — non-combat cache rewards and claims.
- `roomEnvironment.ts` — room environment configuration.
- `bossSystem.ts` / `bossTransition.ts` — boss skill profiles and saved transitions to rest/loot.

UI panels expose these systems; they should not independently determine room eligibility, reward amounts, or save transitions.

Finite normal encounters and shrines also use the bounded adaptive controller in
`roomAdaptiveDifficulty.ts`, invoked by `RoomPage`. When few enemies remain, it can
bring the next finite group forward; a group cleared within the configured fast-clear
window adds one capped pressure stack. Future finite groups gain uncapped encounter
levels, more/ranked monster relics, and defensive relics selected from the monster's
allowed `hp`, `defense`, and player-dominant-element tags. The controller reads the
player damage receipt statistics and never runs for altar waves, bosses, or anomalies.
All limits live in `roomCombat.json` under `waves.adaptive`.

Normal and elite rooms both use the three waves and three timed groups in `roomCombat.json`. An elite group uses the matching normal group size divided by three and rounded to the nearest whole elite (never below one): for example, normal groups of 3, 4, and 5 become 1, 1, and 2 elites. Elite rooms therefore never fall back to a single front-loaded elite followed by normal enemies.

Resource drops use a per-kind visual cap configured in `roomCombat.json`: at most ten health orbs and ten mana orbs can be active in an encounter. A drop beyond its cap merges its value into the nearest existing orb, so collection value is preserved.

## Per-item catalogs

- Unique shrine definitions are one file each under `client/src/config/rooms/shrines/`; `rooms/shrines/index.ts` keeps their stable order. Shared generation parameters are in `rooms/shrineSettings.json`.
- Shrine rarity is `common`, `rare`, `epic`, or `legendary`; older standard definitions default to Common and Ascendant definitions to Legendary. `worldEncounters.json` exposes each world's `shrineSpawn` weight and layer range. Ascendant balance multipliers are centralized in `shrineSettings.json`.
- Boss profiles are one file each under `client/src/config/bosses/profiles/`; `bosses/index.ts` indexes them and `bosses/settings.json` contains shared spell rules/exclusive IDs.
- Worlds, creatures, room types, altar/caches, and other configurations remain in their focused JSON files/folders.

The catalog loader fails on missing/unindexed files. New boss or shrine content must also be referenced by the code that selects or presents it; adding a definition does not automatically add it to every world or room pool. Validate ID references, world/creature eligibility, and seeded selection behavior.
### Unique encounter rooms

`client/src/config/uniqueRooms.json` defines fixed `unique_encounter` content. A definition uses `waves`; each wave has exactly three authored `groups`, which are released through the same portal warning and timed group cadence as normal rooms. Monster identities, roles, relic assignments, and normal-equivalent counts are frozen at generation. Elite counts are automatically reduced to one third (rounded up, never below one); bosses keep their authored count. Unique encounter plans are stored on the generated room encounter, so revisiting a saved run does not reroll its roster.

The developer Room Lab creates an isolated one-room developer run through `createDeveloperUniqueRoomRun` rather than using the dummy sandbox. It therefore uses the same `RoomPage` portals, wave scheduler, AI, combat, drops, and player relic handling as a normal room while leaving the active campaign run untouched.

Boss profiles may mark an offensive skill with `castWhenReady`. That bypasses only the shared boss spell lockout; the skill still obeys its own cooldown, mana, windup, range, line-of-sight, and normal cast validation. The Fire Dragon uses this for Dragon Breath and Fire Bolt.

Every boss also has a shared two-second internal cooldown after a hostile skill is released. It applies across all offensive boss spells (including `castWhenReady` abilities), while self/ally defensive skills remain eligible during that window.

Creature templates may provide `spellRankByLevel`, an index-zero array that binds all of that template's configured spells to an authored rank when an enemy is created. The Giant Yeti uses this to progress from rank 1 at monster levels 0–1 to rank 5 at levels 8–10; developer unique-room tests at level 0 intentionally retain rank 1.

Templates may also use `relics.startingWithLevels` for mandatory gear with an authored rank. These entries are merged into generated encounter assignments after random rolls and override the same relic's rolled level. The Lightning Scorpion King permanently owns Guiding Star at level 5.

