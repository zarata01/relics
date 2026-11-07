# Progression and persistence

## Local persistence model

Character records and run records are separate browser `localStorage` datasets. `client/src/lib/gameStorage.ts` owns character normalization and the character/active-character/developer-mode keys. `client/src/lib/runStorage.ts` owns run loading, normalization, storage, and the active-run key. The current keys include `relics.characters.v1`, `relics.active-character.v1`, `relics.developer-mode.v1`, `relics.runs.v1`, and `relics.active-run.v1`.

## Bestiary discovery

The Monster archive uses the permanent per-creature kill ledger in `spellLoadout.ts` (`relics.spell-achievements.v2`), so monster-skill unlocks and bestiary discovery agree. The first player-attributed kill discovers an entry. `bestiaryProgress.ts` gates lore and authored weaknesses at 10 kills, skills at 100, relic affinities at 500, and mastery at 1,000. Developer mode is a non-persistent reveal override only.

Progression notices are emitted at permanent bestiary milestones, monster-skill unlocks, and earned spell-rank increases. `progressionNotices.ts` queues them globally: the first three are shown in sequence during play, while further notices are saved locally and released in sequence on the run-results or main screen. A notice can be skipped individually or all at once; clicking it opens the relevant archive. Spell unlocks open the Spells archive on the highlighted card with a new-skill dialog, while rank notices focus the relevant card without that dialog.

Characters also retain `seenRelicIds`. A new relic drop may open its choice dialog on proximity; a relic already seen by that character remains on the ground until the player presses `E` within pickup range (or clicks the drop).

Archive alerts are local UI state. A new spell rank/unlock, bestiary milestone, or first-seen relic/curse raises the matching Main Page archive-rail dot; opening that archive clears its dot for the current browser profile.

Character state holds permanent resources, experience/levels, body ascension ranks, soul-tree ranks, and run totals/receipts. A run holds its map, path progress, room/encounter state, temporary powers, snapshots, statistics, and unsettled rewards. Keep permanent, run-persistent, and transient combat state distinct.

`learned_how_to_destroy_relics` is a permanent character permission, defaulting to `false` for both new and existing characters. The ground-relic pickup dialog shows its Destroy option only after this permission is `true`; the choice handler enforces the same rule so a stale UI action cannot convert a relic into Soul Shards early.

If a normal run save exceeds the browser's local-storage quota, terminal settled runs are compacted automatically and saved with their outcomes, statistics, and visited-room titles only. Active runs and unsettled rewards are never compacted. This preserves run history while allowing a new run to start without deleting completed-run results.

## Reward commits

Room play can collect rewards before they are permanently settled. `roomRewards.ts`, `runOutcome.ts`, and reward receipt helpers own these commits. Receipts and idempotent claim IDs prevent duplicate rewards when a route is retried or saved state is recovered. Do not award the same values both at kill time and at departure unless the particular reward explicitly follows that flow.

Monster Body XP is awarded at 70% of its base reward. Damage-earned blood shards are generated at one shard per 16 HP lost, then released at the next enemy death.

## Permanent progression

Body ascension content is split into `client/src/config/bodyAscensionRelics/<id>.json` and indexed by `bodyAscensionRelics/index.ts`; `bodyAscension.ts` owns upgrade costs, levels, and character writes. Soul progression definitions are in `progressionTrees/` and are joined to soul relic definitions in `progressionTree.ts`. Character levels, shards, and purchased ranks are not the same as equipped run relics or temporary room effects.

## Compatibility rules

- Treat content IDs as persistent identifiers. Existing character/run records may store them.
- Do not rename or repurpose a localStorage key to simplify a refactor.
- When adding fields, normalize old/partial records with safe defaults while preserving valid saved state.
- For schema changes, define a migration and test old, partial, malformed, and already-migrated records.
- Preserve reward identity and make retries idempotent; avoid relying on whichever character is currently selected at settlement time.
- Test storage errors and interrupted navigation for code that commits or clears state.

Before changing persistence, trace the owner, all writes, load normalization, and the page transition that triggers the write. A UI success message must follow a confirmed persistence result.
