# Gameplay Flow and World Generation Technical Reference

> **Source Authority:** `client/src/lib/runStorage.ts`, `client/src/lib/worlds/`, `client/src/lib/roomCheckpoint.ts`, `client/src/lib/roomDeparture.ts`, `client/src/lib/runOutcome.ts`, `client/src/lib/altarSystem.ts`, `client/src/lib/shrineSystem.ts`, `client/src/lib/bossSystem.ts`.
> **Primary Config:** [`client/src/config/worlds/`](file:///client/src/config/worlds/), [`client/src/config/rooms/`](file:///client/src/config/rooms/), [`client/src/config/bosses/`](file:///client/src/config/bosses/).

---

## 1. The 20-Layer Run Map Architecture

Runs are seeded, deterministic graphs generated in [`createRun`](file:///client/src/lib/runStorage.ts#L270).

```
Layer 1 (Normal Encounter)
       │
       ▼
Layers 2–19 (Branching Graph: 1 Anomaly, 1 Cache, 2 Elites, 2-3 Altars, 2-3 Shrines, 8-10 Normals)
       │
       ▼
Layer 20 (Boss Stage)
```

### Map Generation Invariants:
- **Seed Stability:** The entire 20-layer map is generated from `run.mapSeed`. Given the same seed, world sequence, and configuration, the map structure is identical.
- **Stage Distribution Budget (`STAGE_ROOM_DISTRIBUTION`):**
  - **Stage 1:** Always a `normal` encounter.
  - **Stage 20:** Always the `boss` encounter.
  - **Middle 18 Stages:** Exactly 1 `anomaly`, 1 `cache`, 2 `elite`, 2–3 `altar`, 2–3 `shrine`, and 8–10 `encounter` (normal) rooms.
- **Layer Uniformity:** A layer may present multiple connected branch options (`nextRoomIds`), but all rooms within a given layer share the same room type. This guarantees that player path choices cannot bypass or duplicate the run's budgeted room categories.

---

## 2. Room Lifecycle and State Transitions

Room navigation and settlement follow a strict 4-phase transition lifecycle:

```mermaid
sequenceDiagram
    participant WM as WorldMapPage
    participant RS as runStorage
    participant CP as roomCheckpoint
    participant RP as RoomPage
    participant RD as roomDeparture
    participant RO as runOutcome

    WM->>RS: enterRoom(runId, roomId)
    RS->>CP: prepareEntrySnapshot(run, room)
    CP-->>RS: Save roomEntry checkpoint
    RS->>RP: Mount /room/:runId/:roomId
    RP->>RP: Execute Combat / Altar / Shrine Simulation
    RP->>RS: Claim Rewards (idempotent receipt)
    RP->>RD: completeRoomDeparture(run, departure)
    RD-->>RS: Clear roomEntry, commit departure
    alt Final Boss Cleared
        RS->>RO: finalizeRunOutcome(run, "complete")
    else Player Defeated
        RS->>RO: finalizeRunOutcome(run, "defeated")
    else Continue Run
        RS->>WM: Route to /world-map/:runId
    end
```

### Critical Separation:
- **Wave Cleared $\neq$ Room Departed:** Killing the last enemy in an encounter completes the wave, but does **not** commit departure. Reward collection, ground relic pickup, and portal interaction occur before `roomDeparture` is called.
- **Idempotent Reward Receipts:** Room reward claims attach unique receipt IDs stored on the character record (`claimedRoomRewardIds`). Retrying a recovered checkpoint cannot duplicate granted shards or exp.

---

## 3. Room Subsystems and Mechanics

### A. Normal & Elite Combat Rooms ([roomWaves.ts](file:///client/src/lib/roomWaves.ts))
- **Wave Structure:** Authored in [roomCombat.json](file:///client/src/config/roomCombat.json) with 3 waves, each having 3 timed groups.
- **Elite Scaling Rule:** Normal group sizes are divided by 3 and rounded to the nearest whole elite (minimum 1):
  - Normal groups of 3, 4, and 5 enemies become 1, 1, and 2 elites.
  - Elite rooms never fall back to a single elite supported by normal fodder.
- **Resource Orb Caps:** At most 10 health orbs and 10 mana orbs can exist simultaneously. Any additional orb merges its numerical recovery value into the nearest existing orb on the ground.

### B. Adaptive Difficulty Controller ([roomAdaptiveDifficulty.ts](file:///client/src/lib/roomAdaptiveDifficulty.ts))
- Active in finite normal and shrine encounters (disabled for altars, bosses, and anomalies).
- **Fast-Clear Pressure:** Groups cleared faster than the authored threshold add capped pressure stacks.
- **Dynamic Pacing:** When few living enemies remain, the controller brings forward the next scheduled group.
- **Defensive Counter-Gearing:** Subsequent groups spawn with higher levels and defensive relics filtered by the player’s dominant damage element.

### C. Shrines ([shrineSystem.ts](file:///client/src/lib/shrineSystem.ts))
- Authored as individual definitions in `client/src/config/rooms/shrines/<id>.json`.
- Rarities: `common`, `rare`, `epic`, `legendary`. Ascendant shrines use Legendary rules.
- Offer blessings, stat trade-offs, or guardian combat challenges before granting rewards.

### D. Altars ([altarSystem.ts](file:///client/src/lib/altarSystem.ts))
- Offer blood sacrifices in exchange for high-value rewards.
- **Continuous Health Payment:** Health is drained at **25% of current HP per second**, decelerating near the **5% HP floor**.
- **Mitigation Invariant:** Altar health payments are **not** damage hits. They do not trigger damage-taken relics, do not produce blood shards, and cannot be dodged or blocked.
- Phases require a mandatory 3-second delay between claims.

### E. Caches ([cacheSystem.ts](file:///client/src/lib/cacheSystem.ts))
- Non-combat treasure chambers offering choices of soul shards, blood shards, or equipment caches.

### F. Boss Encounters ([bossSystem.ts](file:///client/src/lib/bossSystem.ts))
- Authored in `client/src/config/bosses/profiles/<id>.json`.
- **`castWhenReady`:** Skills with this flag bypass the shared boss spell lockout; they still enforce their own cooldown, mana cost, range, and line-of-sight.
- **2-Second Global Hostile Lockout:** After releasing any offensive skill (including `castWhenReady` abilities), all offensive boss skills incur a shared 2-second cooldown. Defensive/buff skills remain castable.
- **Boss Rest & Loot:** Defeating a boss commits a [BossTransition](file:///client/src/lib/bossTransition.ts#L4) snapshot, leading to [BossRestPage.tsx](file:///client/src/pages/BossRestPage.tsx) where players collect guaranteed boss loot before transitioning to the next world.

### G. Unique Encounter Rooms ([uniqueRooms.json](file:///client/src/config/uniqueRooms.json))
- Fixed encounter compositions with authored waves, monster roles, and starting relic ranks.
- Used by campaign variants and the developer **Room Lab** ([RoomLabPage.tsx](file:///client/src/developer/room-lab/RoomLabPage.tsx)) to test live encounters in an isolated developer run without touching active campaign saves.

