# Persistence and Progression Technical Reference

> **Source Authority:** `client/src/lib/gameStorage.ts`, `client/src/lib/runStorage.ts`, `client/src/lib/bestiaryProgress.ts`, `client/src/lib/progressionNotices.ts`, `client/src/lib/bodyAscension.ts`, `client/src/lib/progressionTree.ts`.

---

## 1. Storage Architecture and Dataset Boundaries

All player and run progress is stored local to the user's browser via the Web Storage API (`localStorage`).

```
Browser LocalStorage
├── relics.characters.v1          ──> Permanent character records array
├── relics.active-character.v1   ──> ID string of current selected character
├── relics.runs.v1                ──> Active and completed run ledgers
├── relics.active-run.v1          ──> ID string of the active run
├── relics.spell-achievements.v2  ──> Per-creature kill counters (Bestiary & Spells)
└── relics.developer-mode.v1      ──> Boolean developer reveal override
```

### Critical Storage Separation:
- **Character Persistence (`relics.characters.v1`):** Holds permanent resources, levels, permanent ascension upgrades, and permanent permissions. Survives run defeat and victory.
- **Run Persistence (`relics.runs.v1`):** Holds transient map state, current room snapshots, temporary relics, combat statistics, and unsettled room rewards.
- **Save Invariant:** A run is always tied to its initiating `characterId`. When a run completes, its rewards commit to that specific character, even if another profile was inspected.

---

## 2. Character Model and Dual-Track Progression ([gameStorage.ts](file:///client/src/lib/gameStorage.ts))

The [`Character`](file:///client/src/lib/gameStorage.ts#L4) interface models persistent account progression:

```typescript
export type Character = {
  id: string;
  name: string;
  portrait: string;
  createdAt: string;
  lastPlayedAt: string;
  ability_to_see_souls_and_collect_it: boolean;
  learned_how_to_destroy_relics: boolean; // Gates "Destroy for Shards" choice
  soulLevel: number;
  soulExp: number;
  soulExpToNext: number;
  bodyLevel: number;
  bodyExp: number;
  bodyExpToNext: number;
  soulShards: number;
  bloodShards: number;
  relicInventory: Record<string, number>;
  seenRelicIds?: string[];               // Seen relics require 'E' press to pickup
  claimedRoomRewardIds?: string[];       // Idempotency ledger for room rewards
  bodyAscensionLevels: Record<string, number>;
  soulTreeLevels: Record<string, number>;
  runs: number;
};
```

### Dual-Track Leveling System:
- **Soul Track:** Advances via Soul Exp collected from Soul Trees and sacrificial systems.
- **Body Track:** Advances via Body Exp earned from combat encounters.
  - *Experience Scaling Rule:* Monster Body XP is awarded at **70%** of its base reward value.
- **Level Threshold Formula:**
  $$\text{ExpNeeded}(L) = (L + 1) \times 100$$

### Key Permissions & Progression Flags:
- **`learned_how_to_destroy_relics`:** Defaults to `false` for new and existing characters. The relic pickup dialog exposes the **Destroy** option (converting relics into Soul Shards) **only** when this permission is `true`.
- **`seenRelicIds`:** When a player encounters an unseen relic, its choice dialog triggers automatically on proximity. Once registered in `seenRelicIds`, subsequent drops remain on the ground until the player explicitly presses `E` or clicks the drop.

---

## 3. Storage Quota Management & Compaction ([runStorage.ts](file:///client/src/lib/runStorage.ts))

To prevent browsers from failing with `QuotaExceededError`:
1. When saving a run triggers a storage quota exception, the storage manager automatically executes **terminal run compaction**.
2. **Settled Runs (Status: `complete`, `defeated`, `cancelled`):**
   - Stripped of full layer maps, encounter plans, and transient combat snapshots.
   - Preserved as compact records with `archived: true`, storing only outcome summaries, statistics, and visited room titles.
3. **Active Runs & Unsettled Rewards:** **Never** compacted. This preserves full recovery capability for the current campaign run.

---

## 4. Bestiary Discovery and Milestone Gates ([bestiaryProgress.ts](file:///client/src/lib/bestiaryProgress.ts))

The Monster Archive uses a shared per-creature kill ledger stored in `relics.spell-achievements.v2`. Kills unlock information progressively:

| Kill Threshold | Information & Mechanics Unlocked |
| :---: | :--- |
| **1 Kill** | Discovered in bestiary (basic portrait and name revealed). |
| **10 Kills** | Lore, background narrative, and authored elemental weaknesses revealed. |
| **100 Kills** | Monster skill profiles revealed; **Elite** monster skills unlock for player loadout. |
| **500 Kills** | Relic affinities and preferred drop tags revealed. |
| **1,000 Kills** | Full mastery revealed; **Normal** monster skills unlock for player loadout. |
| *(5 Kills)* | Special threshold: **Boss** skills unlock for player loadout. |

---

## 5. Progression Notice Queue ([progressionNotices.ts](file:///client/src/lib/progressionNotices.ts))

Whenever a bestiary milestone, monster-skill unlock, or spell rank-up occurs:
1. `progressionNotices.ts` queues a structured notice.
2. During live room combat, at most **3 notices** are displayed in sequence to avoid obscuring gameplay.
3. Any excess notices are saved locally and deferred.
4. When the player navigates to [RunResultsPage.tsx](file:///client/src/pages/RunResultsPage.tsx) or [MainPage.tsx](file:///client/src/pages/MainPage.tsx), the deferred queue is released and displayed in full sequence.
5. Clicking a notice routes directly to the relevant archive (Spells, Monsters, or Relics) with the target item highlighted.

---

## 6. Backward-Compatible Migration Rules

When modifying persistence schemas:
- **Never Change Storage Keys:** Keys like `relics.characters.v1` must remain unchanged to preserve existing player saves.
- **Safe Normalization (`normalizeCharacter`):** When reading records from storage, always supply fallback defaults for new fields:
  ```typescript
  learned_how_to_destroy_relics: raw.learned_how_to_destroy_relics === true,
  seenRelicIds: Array.isArray(raw.seenRelicIds) ? raw.seenRelicIds : [],
  ```
- **Preserve Unrecognized Keys:** Do not discard unfamiliar fields during normalization if they belong to future schema versions.

