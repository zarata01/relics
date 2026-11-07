# Gameplay and run lifecycle

## Character and run boundaries

Character selection and permanent progression are managed separately from an individual run. Starting a run records its character identity, selected world, seeded map, progression state, and run-level ledgers. Run-only equipment and room effects belong to the run; permanent character upgrades are stored on the character record.

## Map and room flow

`runStorage.ts` builds a seeded map of 20 layers. A layer can contain multiple connected room choices; a playthrough follows one available connected node per layer rather than visiting every node. The final layer is the boss stage. Saved room identities and encounter plans allow the map to recover after navigation or reload.

`WorldMapPage` presents availability and routes into the selected room. `RoomPage` connects the room's domain modules with the visual combat scene. The room type selects its rules: regular/elite encounters, shrines, altars, caches, anomalies, and bosses have specialized behavior and persisted room state where applicable.

## Entry, play, and departure

Room entry, live combat, and durable run settlement are distinct state transitions. `roomCheckpoint.ts`, `roomDeparture.ts`, and `runStorage.ts` own the checkpoint/transition logic; the page should call these owners rather than separately mutating copies of the run. Room simulation can own transient state such as cooldowns, active effects, projectiles, and timers. Saved snapshots and room ledgers preserve the durable state that must survive a route change.

Clearing a wave does not by itself mean the room has been left. Reward collection, continuation, room departure, and run completion are separate actions. This distinction prevents killing an enemy, choosing a reward, or navigating away from accidentally committing the wrong state.

## Rewards and outcomes

Room reward modules record numeric earnings and reward receipts. `runOutcome.ts` owns terminal victory/defeat/cancelled outcomes and settlement; `runStatistics.ts` owns run counters and summaries. Reward receipts are designed to avoid applying the same finalized room reward twice. Character rewards are applied to the original character associated with the run, not whichever character happens to be active later.

Boss transitions can carry a saved loot/rest state between a boss room and the next map stage. Results pages read the saved outcome; they should not rerun combat or invent a second settlement path.

## Relevant owners

- Run creation, loading, map generation, transition records: `client/src/lib/runStorage.ts`.
- Entry snapshots and room-level player restoration: `runPlayerSnapshot.ts`, `roomCheckpoint.ts`.
- Room departure and terminal routing: `roomDeparture.ts`, `runOutcome.ts`, route pages.
- Rewards and statistics: `roomRewards.ts`, `relicRoomRewards.ts`, `runStatistics.ts`.
- World maps and encounter templates: `client/src/lib/worlds/`.

When changing the flow, trace the complete route: map selection → room entry → room persistence → reward claim/departure → next map or terminal result. Test reload, storage failure, and duplicate-claim behavior for persistence changes.
