import {flushDeferredPersistence} from "@/lib/deferredPersistence";
import {normalizeMasterProgress,type RunMasterProgress} from "@/lib/runMasterProgress";
import { prepareBossRestSnapshot } from "@/lib/runPlayerSnapshot";
import { prepareEntrySnapshot, originalRoomSetup } from "@/lib/roomCheckpoint";
import type { RoomRewardLedger } from "@/lib/roomRewards";
import { transitionRoomStacking } from "@/lib/stackingRoomTransitions";
import {createRunStatistics,normalizeRunStatistics,type RunStatistics} from "@/lib/runStatistics";
import type {RunOutcome} from "@/lib/runOutcome";
import {normalizeRoomEnvironment,type EnvironmentState} from "@/lib/roomEnvironment";
import type { BossRoomState } from "@/lib/bossSystem";
import type { ShrineRoomState } from "@/lib/shrineSystem";
// Ashen Reliquary style note: a run is a physical route through the reliquary—saved as a quiet, inspectable ledger after every decision.

import type { CacheRoomState } from "@/lib/cacheSystem";
import type { AltarRoomState } from "@/lib/altarSystem";
import { getWorld, getWorldDefinitions, generateEncounterForLayer, generateShrineEncounter, getWorldSystemConfig, chooseUniqueRoom, getUniqueRoomDefinition, generateUniqueRoomEncounter } from "@/lib/worlds";
import { createStartingPlayerSnapshot } from "@/lib/runPlayerStart";
import type { GeneratedEncounter, WorldId } from "@/lib/worlds/types";

export type BiomeId = WorldId;
export type RoomType = "encounter" | "shrine" | "altar" | "cache" | "anomaly" | "elite" | "boss";
export type RunStatus = "active" | "complete" | "defeated" | "cancelled";
export type RoomState = "locked" | "available" | "current" | "completed";

export type Biome = {
  id: BiomeId;
  name: string;
  descriptor: string;
  atmosphere: string;
  background: string;
  accent: "ember" | "frost" | "light" | "physical";
};

export type RunRoom = {
  id: string;
  layer: number;
  index: number;
  type: RoomType;
  title: string;
  /** Optional data-driven variant chosen from the normal/elite candidate pool. */
  uniqueRoomId?: string;
  nextRoomIds: string[];
  encounter?: GeneratedEncounter;
  altarState?: AltarRoomState;
  cacheState?: CacheRoomState;
  shrineState?: ShrineRoomState;
  bossState?: BossRoomState;
  combatState?:BossRoomState;
  environmentState?:EnvironmentState;
};

export type RunLayer = {
  index: number;
  rooms: RunRoom[];
};

export type RoomEntryCheckpoint = {
  masterProgress?:RunMasterProgress;
  version: 1;
  roomId: string;
  playerSnapshot: Run["playerSnapshot"];
  room: RunRoom;
  statistics: RunStatistics;
  initialized: boolean;
};
export type RoomAttemptJournal = {
  id: string;
  roomId: string;
  rewards: RoomRewardLedger;
  statistics: RunStatistics;
};
export type RoomDeparture = { roomId: string; rewards: RoomRewardLedger };

export type BossLootDrop = { id: string; relicId: string; picked: boolean };
export type BossTransition = { version: 1; roomId: string; worldId: WorldId; worldNumber: number; drops: BossLootDrop[] };

export type Run = {
  /** Terminal runs can retain their results without retaining a complete combat map. */
  archived?: boolean;
  masterProgress?:RunMasterProgress;
  bossTransition?: BossTransition;
  /** Elements already used in this shuffled cycle, including the current one. */
  worldCycleUsed?: WorldId[];
  roomEntry?: RoomEntryCheckpoint;
  roomAttempt?: RoomAttemptJournal;
  departure?: RoomDeparture;
  id: string;
  characterId: string;
  biome: BiomeId;
  worldId: WorldId;
  worldNumber: number;
  startedAt: string;
  lastSavedAt: string;
  currentLayer: number;
  currentRoomId: string | null;
  selectedPath: string[];
  completedRoomIds: string[];
  layers: RunLayer[];
  status: RunStatus;
  /** HP-loss progress toward blood shards. Kept across rooms and checkpoints. */
  bloodShardsAccumulated?: number;
  statistics?:RunStatistics;
  outcome?:RunOutcome;
  lastLiveStats?:Record<string,unknown>;
  spells: string[];
  playerSnapshot?: { stats: any; baseStats?: any; statBonuses?: any; relicLevels: Record<string, number>; stackingState?: import("@/lib/relicStackingTypes").StackingSnapshot };
  /** Unique seed used to build this run's complete map layout. */
  mapSeed: string;
  /** Encounter schema/config version used when the encounter plans were generated. */
  encounterGenerationVersion: number;
};

export const BIOMES: Biome[] = [
  { id: "fire", name: "The Ember Vault", descriptor: "Fire / ash / pressure", atmosphere: "The stone remembers what burned.", background: "/images/backgrounds/relics-biome-ember.jpg", accent: "ember" },
  { id: "cold", name: "The Frost Reliquary", descriptor: "Cold / silence / suspended time", atmosphere: "Every breath becomes part of the archive.", background: "/images/backgrounds/relics-biome-frost.jpg", accent: "frost" },
  { id: "light", name: "The Luminous Sanctum", descriptor: "Light / radiance / judgment", atmosphere: "Nothing hidden survives the dawn.", background: "/images/backgrounds/relics-biome-storm.jpg", accent: "light" },
  { id: "physical", name: "The Stonehollow Reliquary", descriptor: "Earth / stone / ancient force", atmosphere: "The oldest walls are still awake.", background: "/images/backgrounds/relics-biome-storm.jpg", accent: "physical" },
];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  encounter: "Encounter",
  shrine: "Shrine",
  altar: "Altar",
  cache: "Cache",
  anomaly: "Anomaly",
  elite: "Elite",
  boss: "Boss",
};

const RUNS_KEY = "relics.runs.v1";
const ACTIVE_RUN_KEY = "relics.active-run.v1";

const RUN_LAYER_COUNT = 20;

/** One run has twenty stages: a normal opening, eighteen quota-scheduled
 * stages, then one boss. Counts below apply to the eighteen middle stages. */
export const STAGE_ROOM_DISTRIBUTION = {
  anomaly: 1,
  cache: 1,
  altar: { min: 2, max: 3 },
  shrine: { min: 2, max: 3 },
  elite: 2,
} as const;

function makeRunSeed() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch { /* use fallback */ }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** Small deterministic PRNG. The same seed always produces the same run map. */
function createSeededRng(seedText: string) {
  let state = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i += 1) {
    state ^= seedText.charCodeAt(i);
    state = Math.imul(state, 16777619) >>> 0;
  }
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(rng: () => number, min: number, max: number) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function makeRoomTitle(type: RoomType, layer: number, index: number) {
  const titles: Record<RoomType, string[]> = {
    encounter: ["The Watch", "Black Gate", "Ash Procession"],
    shrine: ["Quiet Reliquary", "Guardian Shrine", "Hollow Chapel"],
    altar: ["Blood Altar", "Forsaken Altar", "Twin Altars"],
    cache: ["Buried Ledger", "Brass Cache", "Forgotten Store"],
    anomaly: ["The Split", "Unwritten Room", "Fault in the Stone"],
    elite: ["The Gauntlet", "Elite Sanctum", "Execution Hall"],
    boss: ["The Last Door", "Crown of the Deep", "The Keeper"],
  };
  const options = titles[type];
  return options[(layer + index) % options.length];
}

/** The route remains branched, but all choices in one layer share the stage's
 * type. This makes the twenty-stage distribution truthful regardless of path. */
function makeStageRoomTypes(mapSeed: string): RoomType[] {
  const rng = createSeededRng(`${mapSeed}:stage-room-distribution`);
  const middle: RoomType[] = [
    "anomaly",
    "cache",
    ...Array.from({ length: randomInt(rng, STAGE_ROOM_DISTRIBUTION.altar.min, STAGE_ROOM_DISTRIBUTION.altar.max) }, () => "altar" as const),
    ...Array.from({ length: randomInt(rng, STAGE_ROOM_DISTRIBUTION.shrine.min, STAGE_ROOM_DISTRIBUTION.shrine.max) }, () => "shrine" as const),
    ...Array.from({ length: STAGE_ROOM_DISTRIBUTION.elite }, () => "elite" as const),
  ];
  while (middle.length < RUN_LAYER_COUNT - 2) middle.push("encounter");
  for (let index = middle.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(rng, 0, index);
    [middle[index], middle[swapIndex]] = [middle[swapIndex], middle[index]];
  }
  return ["encounter", ...middle, "boss"];
}

function uniquePoolForRoomType(type: RoomType) {
  return type === "elite" ? "elite" as const : type === "encounter" ? "normal" as const : undefined;
}

function generateLayerShape(rng: () => number) {
  return Array.from({ length: RUN_LAYER_COUNT }, (_, layerIndex) =>
    layerIndex === RUN_LAYER_COUNT - 1 ? 1 : randomInt(rng, 2, 4),
  );
}

function connectLayers(layers: RunLayer[], mapSeed: string) {
  const rng = createSeededRng(`${mapSeed}:connections`);

  // Every room must have at least one incoming edge (except the first layer)
  // and at least one outgoing edge (except the boss layer). We first guarantee
  // a backbone, then add deterministic extra branches.
  for (let layerIndex = 0; layerIndex < layers.length - 1; layerIndex += 1) {
    const current = layers[layerIndex].rooms;
    const next = layers[layerIndex + 1].rooms;
    current.forEach((room) => { room.nextRoomIds = []; });

    // Guaranteed incoming edge for every node in the next layer.
    next.forEach((target, targetIndex) => {
      const sourceIndex = Math.min(current.length - 1, Math.floor((targetIndex / Math.max(1, next.length - 1)) * (current.length - 1)));
      const source = current[Math.max(0, sourceIndex)];
      source.nextRoomIds.push(target.id);
    });

    // Give each source at least one outgoing connection.
    current.forEach((source, sourceIndex) => {
      if (source.nextRoomIds.length) return;
      const targetIndex = randomInt(rng, 0, next.length - 1);
      source.nextRoomIds.push(next[targetIndex].id);
    });

    // Add 0–2 extra local links for branching, keeping the graph readable.
    current.forEach((source, sourceIndex) => {
      const candidates = next
        .map((target, targetIndex) => ({ target, targetIndex }))
        .filter(({ target, targetIndex }) =>
          !source.nextRoomIds.includes(target.id) && Math.abs(targetIndex - sourceIndex) <= 2,
        );
      const extra = randomInt(rng, 0, Math.min(2, candidates.length));
      for (let i = 0; i < extra; i += 1) {
        const pick = randomInt(rng, 0, candidates.length - 1);
        const [chosen] = candidates.splice(pick, 1);
        if (chosen) source.nextRoomIds.push(chosen.target.id);
      }
    });
  }
}

function normalizeRun(raw: Partial<Run>): Run {
  const legacyBiome = raw.biome as string | undefined;
  const legacyToWorld: Record<string, WorldId> = { ember: "fire", frost: "cold", storm: "light" };
  const worldId: WorldId = (typeof raw.worldId === "string" && ["fire", "cold", "light", "physical"].includes(raw.worldId))
    ? raw.worldId as WorldId
    : legacyToWorld[legacyBiome ?? ""] ?? "fire";
  const worldNumber = Number.isFinite(raw.worldNumber) ? Math.max(1, Math.floor(raw.worldNumber!)) : getWorld(worldId).worldNumber;
  const rawLayers = Array.isArray(raw.layers) ? raw.layers : [];
  const runId = raw.id || `run-${Date.now()}`;
  const mapSeed = raw.mapSeed || makeRunSeed();
  const bloodShardsAccumulated = Math.max(0, Number(raw.bloodShardsAccumulated) || 0);
  const layers: RunLayer[] = rawLayers.map((layer, layerIndex) => ({
    index: layerIndex,
    rooms: Array.isArray(layer.rooms)
      ? layer.rooms.map((room, roomIndex) => {
          const environmentState=room.environmentState?normalizeRoomEnvironment(room.environmentState):undefined;
          const sx=environmentState && room.environmentState?environmentState.plan.width/room.environmentState.plan.width:1;
          const checkpoint=room.combatState;
          const combatState=checkpoint && sx!==1?{...checkpoint,
            playerPosition:checkpoint.playerPosition?{...checkpoint.playerPosition,x:checkpoint.playerPosition.x*sx}:undefined,
            enemies:checkpoint.enemies.map(enemy=>({...enemy,position:{...enemy.position,x:enemy.position.x*sx}})),
            drops:checkpoint.drops.map(drop=>({...drop,x:drop.x*sx}))
          }:checkpoint;
          return ({
          id: room.id || `${runId}-l${layerIndex}-r${roomIndex}`,
          layer: layerIndex,
          index: roomIndex,
          type: room.type,
          title: room.title,
          uniqueRoomId: typeof room.uniqueRoomId === "string" ? room.uniqueRoomId : undefined,
          nextRoomIds: Array.isArray(room.nextRoomIds) ? room.nextRoomIds : [],
          encounter: room.encounter as GeneratedEncounter | undefined,
          altarState: room.altarState,
          cacheState: room.cacheState,
          shrineState: room.shrineState,
          bossState: room.bossState,
          combatState,
          environmentState,
        });})
      : [],
  }));

  const archived = raw.archived === true && raw.status !== "active" && raw.outcome?.settlement === "settled";
  // Migrate older saved runs to the new 20-layer map without discarding their
  // character, selected path, or completed rooms.
  if (!archived && layers.length < RUN_LAYER_COUNT) {
    const migrationRng = createSeededRng(`${mapSeed}:layers`);
    const generatedShape = generateLayerShape(migrationRng);
    const stageTypes = makeStageRoomTypes(mapSeed);
    const oldFinalLayer = layers.length - 1;
    if (oldFinalLayer >= 0) {
      layers[oldFinalLayer].rooms = layers[oldFinalLayer].rooms.map((room) => ({
        ...room,
        type: "encounter",
        title: makeRoomTitle("encounter", room.layer, room.index),
      }));
    }

    for (let layerIndex = layers.length; layerIndex < RUN_LAYER_COUNT; layerIndex += 1) {
      const roomCount = generatedShape[layerIndex];
      layers.push({
        index: layerIndex,
        rooms: Array.from({ length: roomCount }, (_, index) => {
          const type = stageTypes[layerIndex] ?? "encounter";
          const pool = layerIndex === 0 ? undefined : uniquePoolForRoomType(type);
          const unique = pool ? chooseUniqueRoom(worldId, layerIndex + 1, pool, migrationRng) : undefined;
          return {
            id: `${runId}-l${layerIndex}-r${index}`,
            layer: layerIndex,
            index,
            type,
            title: unique?.title ?? makeRoomTitle(type, layerIndex, index),
            uniqueRoomId: unique?.id,
            nextRoomIds: [],
            encounter: unique
              ? generateUniqueRoomEncounter(unique.id, worldId, layerIndex, RUN_LAYER_COUNT - 1, worldNumber)
              : (type === "encounter" || type === "boss" || type === "elite") ? generateEncounterForLayer(worldId, layerIndex, RUN_LAYER_COUNT - 1, type === "elite" ? "elite" : undefined, worldNumber) : undefined,
          };
        }),
      });
    }

    connectLayers(layers, mapSeed);
  }

  if (!archived && layers.length >= RUN_LAYER_COUNT) {
    connectLayers(layers, mapSeed);
  }

  const encounterVersion = getWorldSystemConfig().encounterGenerationVersion;
  const needsEncounterRegeneration = raw.encounterGenerationVersion !== encounterVersion;

  for (const layer of archived ? [] : layers) {
    for (const room of layer.rooms) {
      // Content updates never reroll a visited room or saved trial.
      // Only the old version6 ->7 upgrade was boss-only. Later balance updates
      // must refresh every eligible unvisited plan, including saves still at6.
      const migrationApplies = encounterVersion !== 7 || raw.encounterGenerationVersion !== 6 || room.type === "boss";
      const visited = room.id === raw.currentRoomId
        || (Array.isArray(raw.selectedPath) && raw.selectedPath.includes(room.id))
        || (Array.isArray(raw.completedRoomIds) && raw.completedRoomIds.includes(room.id))
        || Boolean(room.shrineState || room.altarState || room.cacheState || room.bossState || room.combatState || room.environmentState);
      if (needsEncounterRegeneration && migrationApplies && !visited && !room.uniqueRoomId) {
        const pool = uniquePoolForRoomType(room.type);
        const unique = pool
          ? chooseUniqueRoom(worldId, room.layer + 1, pool, createSeededRng(`${mapSeed}:unique-room:${room.id}`))
          : undefined;
        if (unique) {
          room.uniqueRoomId = unique.id;
          room.title = unique.title;
        }
      }
      // Upgrade unstarted legacy unique rooms from their single roster to the
      // persisted three-group wave plan without touching an active fight.
      const needsUniqueWavePlan = Boolean(
        room.uniqueRoomId && !room.encounter?.uniqueWaves && !room.combatState?.initialized
      );
      if ((needsEncounterRegeneration && migrationApplies && !visited) || !room.encounter || needsUniqueWavePlan) {
        if (room.uniqueRoomId) {
          room.encounter = generateUniqueRoomEncounter(room.uniqueRoomId, worldId, room.layer, RUN_LAYER_COUNT - 1, worldNumber);
        } else if (room.type === "encounter" || room.type === "boss" || room.type === "elite") {
          room.encounter = generateEncounterForLayer(worldId, room.layer, RUN_LAYER_COUNT - 1, room.type === "elite" ? "elite" : undefined, worldNumber);
        } else if (room.type === "shrine") {
          room.encounter = generateShrineEncounter(worldId, room.layer, RUN_LAYER_COUNT - 1, worldNumber);
        } else {
          room.encounter = undefined;
        }
      }
    }
  }

  return {
    id: runId,
    archived,
    masterProgress:normalizeMasterProgress(raw.masterProgress),
    characterId: raw.characterId || "",
    biome: worldId,
    worldId,
    worldNumber,
    worldCycleUsed: Array.isArray(raw.worldCycleUsed) ? [...new Set([...raw.worldCycleUsed.filter(id => getWorldDefinitions().some(world => world.id === id)), worldId])] : [worldId],
    bossTransition: raw.bossTransition?.version === 1 ? raw.bossTransition : undefined,
    startedAt: raw.startedAt || new Date().toISOString(),
    lastSavedAt: raw.lastSavedAt || new Date().toISOString(),
    currentLayer: Math.max(0, Math.min(layers.length - 1, Number(raw.currentLayer) || 0)),
    currentRoomId: raw.currentRoomId || null,
    selectedPath: Array.isArray(raw.selectedPath) ? raw.selectedPath : [],
    completedRoomIds: Array.isArray(raw.completedRoomIds) ? raw.completedRoomIds : [],
    bloodShardsAccumulated,
    layers,
    status:raw.status==="defeated"?"defeated":raw.status==="complete"?"complete":raw.status==="cancelled"?"cancelled":"active",
    roomEntry:raw.roomEntry?.version===1?raw.roomEntry:undefined,
    roomAttempt:raw.roomAttempt?.id?raw.roomAttempt:undefined,
    departure:raw.departure?.roomId?raw.departure:undefined,
    statistics:normalizeRunStatistics(raw.statistics),
    outcome:raw.outcome?.version===1?raw.outcome:undefined,
    lastLiveStats:raw.lastLiveStats,
    spells: Array.isArray(raw.spells) ? raw.spells : ["heal", "barrier", "last-stand"],
    playerSnapshot: (raw as any).playerSnapshot && typeof (raw as any).playerSnapshot === "object" ? (raw as any).playerSnapshot : undefined,
    mapSeed,
    encounterGenerationVersion: encounterVersion,
  };
}

export function getBiome(id: BiomeId) {
  return BIOMES.find((biome) => biome.id === id) ?? BIOMES[0];
}

export function getRuns(): Run[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed.map((run) => normalizeRun(run as Partial<Run>));
    // Persist migrations (including generated encounter plans) so an old saved
    // run receives the same monsters/relic rolls on every later load.
    const serialized = JSON.stringify(normalized);
    if(serialized !== raw){try{window.localStorage.setItem(RUNS_KEY,serialized);}catch{console.warn("Run migration could not be persisted; keeping the readable run data in memory");}}
    return normalized;
  } catch {
    return [];
  }
}

export function saveRuns(runs: Run[]) {
  if (typeof window === "undefined") return;
  flushDeferredPersistence(); // Barrier: preserve achievement-before-run save ordering.
  try {
    window.localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  } catch (error) {
    // Browser quota is shared with every local save. Terminal runs only need
    // their outcome/statistics; compact their discarded map/combat snapshots
    // before retrying so an old history cannot block a new run.
    const compacted = runs.map(compactTerminalRun);
    try {
      window.localStorage.setItem(RUNS_KEY, JSON.stringify(compacted));
    } catch {
      throw error;
    }
  }
}

function compactTerminalRun(run: Run): Run {
  if (run.status === "active" || run.outcome?.settlement !== "settled" || run.archived) return run;
  const retainedIds = new Set([
    ...run.selectedPath,
    ...run.completedRoomIds,
    ...Object.keys(run.statistics?.roomCounters ?? {}),
    run.outcome.lastRoomId ?? "",
  ]);
  const layers = run.layers.map(layer => ({
    index: layer.index,
    rooms: layer.rooms.filter(room => retainedIds.has(room.id)).map(room => ({
      id: room.id, layer: room.layer, index: room.index, type: room.type,
      title: room.title, nextRoomIds: [],
    })),
  }));
  return {
    ...run, archived: true, layers, currentRoomId: null,
    roomEntry: undefined, roomAttempt: undefined, departure: undefined,
    bossTransition: undefined, playerSnapshot: undefined, lastLiveStats: undefined,
  };
}

export function getActiveRunId() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_RUN_KEY);
}

export function setActiveRunId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(ACTIVE_RUN_KEY, id);
  else window.localStorage.removeItem(ACTIVE_RUN_KEY);
}

export function getActiveRun() {
  const activeId = getActiveRunId();
  return getRuns().find((run) => run.id === activeId) ?? null;
}

export function saveRun(run: Run) {
  const runs = getRuns();
  const nextRuns = runs.some((item) => item.id === run.id)
    ? runs.map((item) => (item.id === run.id ? run : item))
    : [...runs, run];
  saveRuns(nextRuns);
  if(run.status==="active")setActiveRunId(run.id);else if(getActiveRunId()===run.id)setActiveRunId(null);
}

/** Map IDs include world sequence so receipts and stacks cannot collide. */
function createWorldLayers(runId: string, worldId: WorldId, worldNumber: number, mapSeed: string): RunLayer[] {
  const shape = generateLayerShape(createSeededRng(`${mapSeed}:layers`));
  const lastLayer = shape.length - 1;
  const stageTypes = makeStageRoomTypes(mapSeed);
  const layers: RunLayer[] = shape.map((roomCount, layerIndex) => ({
    index: layerIndex,
    rooms: Array.from({ length: roomCount }, (_, index) => {
      const rng = createSeededRng(`${mapSeed}:room-types:${layerIndex}:${index}`);
      const type = stageTypes[layerIndex] ?? "encounter";
      const pool = layerIndex === 0 ? undefined : uniquePoolForRoomType(type);
      const unique = pool ? chooseUniqueRoom(worldId, layerIndex + 1, pool, rng) : undefined;
      return { id: `${runId}-w${worldNumber}-l${layerIndex}-r${index}`, layer: layerIndex, index, type,
        title: unique?.title ?? makeRoomTitle(type, layerIndex, index), uniqueRoomId: unique?.id, nextRoomIds: [],
        encounter: unique
          ? generateUniqueRoomEncounter(unique.id, worldId, layerIndex, lastLayer, worldNumber)
          : ["encounter", "boss", "elite"].includes(type)
          ? generateEncounterForLayer(worldId, layerIndex, lastLayer, type === "elite" ? "elite" : undefined, worldNumber)
          : type === "shrine" ? generateShrineEncounter(worldId, layerIndex, lastLayer, worldNumber) : undefined };
    }),
  }));
  connectLayers(layers, mapSeed);
  return layers;
}

/** Sample without replacement. A fresh cycle cannot start with the last element. */
function chooseWorldElement(used: WorldId[], previous?: WorldId): WorldId {
  const ids = getWorldDefinitions().map(world => world.id);
  let candidates = ids.filter(id => !used.includes(id));
  if (!candidates.length) candidates = ids.filter(id => id !== previous);
  if (!candidates.length) candidates = ids;
  if (!candidates.length) throw new Error("No world elements are configured.");
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function createRun(characterId: string, requestedWorldId?: WorldId): Run {
  if (getRuns().some(run => run.characterId === characterId && run.status === "active")) {
    throw new Error("Continue or cancel the unfinished run before starting another.");
  }
  const worldId = requestedWorldId ? getWorld(requestedWorldId).id : chooseWorldElement([]);
  const worldNumber = 1, mapSeed = makeRunSeed();
  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const run: Run = { id: runId, characterId, biome: worldId, worldId, worldNumber,
    worldCycleUsed: [worldId], startedAt: now, lastSavedAt: now,
    currentLayer: 0, currentRoomId: null, selectedPath: [], completedRoomIds: [],
    layers: createWorldLayers(runId, worldId, worldNumber, mapSeed), status: "active",
    statistics: createRunStatistics(true), spells: ["heal", "barrier", "last-stand"],
    playerSnapshot: createStartingPlayerSnapshot(characterId), mapSeed,
    encounterGenerationVersion: getWorldSystemConfig().encounterGenerationVersion };
  saveRun(run);
  return run;
}

/**
 * Developer-only isolated combat run. It deliberately bypasses the active-run
 * pointer so opening a Room Lab encounter never replaces a player's campaign.
 */
export function createDeveloperUniqueRoomRun(characterId: string, uniqueRoomId: string): Run {
  const definition = getUniqueRoomDefinition(uniqueRoomId);
  if (!definition) throw new Error("The selected unique encounter is unavailable.");
  const worldId = definition.worlds[0];
  const worldNumber = getWorld(worldId).worldNumber;
  const runId = `developer-room-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const roomId = `${runId}-encounter`;
  // Respect the definition's stage gate while building the encounter, even
  // though the isolated developer map itself has just one layer.
  const authoredLayer = Math.max(0, (definition.minStage ?? 1) - 1);
  const generated = generateUniqueRoomEncounter(uniqueRoomId, worldId, authoredLayer, 19, worldNumber);
  if (!generated?.uniqueWaves?.length) throw new Error("The selected encounter has no authored waves.");
  // The lab is for mechanics testing, so every authored creature starts at level 0.
  const encounter: GeneratedEncounter = {
    ...generated,
    levelRange: { min: 0, max: 0 },
    monsters: generated.monsters.map(spec => ({ ...spec, level: 0 })),
    uniqueWaves: generated.uniqueWaves.map(wave => ({
      ...wave,
      groups: wave.groups.map(group => group.map(spec => ({ ...spec, level: 0 }))),
    })),
  };
  const now = new Date().toISOString();
  const room: RunRoom = {
    id: roomId, layer: 0, index: 0, type: "elite", title: definition.title,
    uniqueRoomId, nextRoomIds: [], encounter,
  };
  const run: Run = {
    id: runId, characterId, biome: worldId, worldId, worldNumber, worldCycleUsed: [worldId],
    startedAt: now, lastSavedAt: now, currentLayer: 0, currentRoomId: roomId,
    selectedPath: [roomId], completedRoomIds: [], layers: [{ index: 0, rooms: [room] }],
    status: "active", statistics: createRunStatistics(true), spells: ["heal", "barrier", "last-stand"],
    playerSnapshot: createStartingPlayerSnapshot(characterId), mapSeed: runId,
    encounterGenerationVersion: getWorldSystemConfig().encounterGenerationVersion,
  };
  // Retain only the latest developer room; campaign runs and their active pointer stay untouched.
  saveRuns([...getRuns().filter(item => !item.id.startsWith("developer-room-")), run]);
  return run;
}

/** One run write chooses/saves the next element/map and discards unclaimed loot.
 * If the run write succeeded but the active-ID write failed, retry returns that
 * already-created world rather than advancing twice. */
export function continueAfterBoss(run: Run): Run {
  const latest = getRuns().find(item => item.id === run.id) ?? run;
  if (latest.status !== "active") throw new Error("This run has ended.");
  if (!latest.bossTransition) return latest;
  if (latest.departure) throw new Error("Finish reward settlement before continuing.");
  if (latest.bossTransition.roomId !== run.bossTransition?.roomId) throw new Error("The boss loot screen changed. Reload saved rewards.");
  const used = latest.worldCycleUsed ?? [latest.worldId];
  const exhausted = getWorldDefinitions().every(world => used.includes(world.id));
  const worldId = chooseWorldElement(used, latest.worldId), worldNumber = latest.worldNumber + 1;
  const mapSeed = makeRunSeed();
  const next: Run = { ...latest, worldId, biome: worldId, worldNumber,
    worldCycleUsed: exhausted ? [worldId] : [...used, worldId],
    layers: createWorldLayers(latest.id, worldId, worldNumber, mapSeed), mapSeed,
    currentLayer: 0, currentRoomId: null, selectedPath: [], bossTransition: undefined,
    roomEntry: undefined, roomAttempt: undefined, departure: undefined,
    playerSnapshot: prepareBossRestSnapshot(latest.playerSnapshot),
    encounterGenerationVersion: getWorldSystemConfig().encounterGenerationVersion,
    lastSavedAt: new Date().toISOString() };
  saveRun(next);
  return next;
}

/** Active navigation must recover staged departures before entering combat. */
export function getActiveRunDestination(run: Run): string {
  if (run.bossTransition) return `/boss-rest/${run.id}`;
  return run.currentRoomId ? `/room/${run.id}/${run.currentRoomId}` : `/world-map/${run.id}`;
}

/** Reroll only encounter content while keeping the existing map/path intact. Useful for developer tools or future run modifiers. */
export function regenerateRunEncounters(run: Run): Run {
  const layers = run.layers.map((layer) => ({
    ...layer,
    rooms: layer.rooms.map((room) => ({
      ...room,
      encounter: room.uniqueRoomId
        ? generateUniqueRoomEncounter(room.uniqueRoomId, run.worldId, room.layer, run.layers.length - 1, run.worldNumber)
        : room.type === "encounter" || room.type === "boss" || room.type === "elite"
        ? generateEncounterForLayer(run.worldId, room.layer, run.layers.length - 1, room.type === "elite" ? "elite" : undefined, run.worldNumber)
        : room.type === "shrine"
          ? generateShrineEncounter(run.worldId, room.layer, run.layers.length - 1, run.worldNumber)
          : undefined,
    })),
  }));
  const nextRun = { ...run, layers, encounterGenerationVersion: getWorldSystemConfig().encounterGenerationVersion, lastSavedAt: new Date().toISOString() };
  saveRun(nextRun);
  return nextRun;
}

export function getRoom(run: Run, roomId: string) {
  return run.layers.flatMap((layer) => layer.rooms).find((room) => room.id === roomId) ?? null;
}

export function getRoomState(run: Run, room: RunRoom): RoomState {
  if (run.bossTransition || run.departure) return "locked";
  if (run.completedRoomIds.includes(room.id)) return "completed";
  if(run.status!=="active")return "locked";
  if (run.currentRoomId === room.id) return "current";
  if (run.currentRoomId && room.id !== run.currentRoomId) return "locked";
  if (room.layer !== run.currentLayer) return "locked";
  if (room.layer === 0) return "available";
  const lastSelected = run.selectedPath[run.selectedPath.length - 1];
  const previousRoom = lastSelected ? getRoom(run, lastSelected) : null;
  return previousRoom?.nextRoomIds.includes(room.id) ? "available" : "locked";
}

export function canEnterRoom(run: Run, roomId: string) {
  const room = getRoom(run, roomId);
  if (!room) return false;
  const state = getRoomState(run, room);
  return state === "available" || state === "current";
}

export function enterRoom(run: Run, roomId: string) {
  if (!canEnterRoom(run, roomId)) return null;
  const selectedPath = run.selectedPath.includes(roomId) ? run.selectedPath : [...run.selectedPath, roomId];
  const nextRun: Run = { ...transitionRoomStacking(run,roomId), currentRoomId: roomId, selectedPath, lastSavedAt: new Date().toISOString() };
  saveRun(nextRun);
  return nextRun;
}

/** Begin a fresh attempt from the durable entry checkpoint. Calling this on a
 * reload deliberately discards the old attempt journal, not prior room rewards. */
export function beginRoomAttempt(run: Run): Run {
  const latest = getRuns().find(item => item.id === run.id) ?? run;
  if (latest.status !== "active" || !latest.currentRoomId || latest.departure || latest.bossTransition) return latest;
  const room = getRoom(latest, latest.currentRoomId);
  if (!room) throw new Error("The room setup is unavailable.");
  const entry: RoomEntryCheckpoint = latest.roomEntry?.roomId === room.id ? latest.roomEntry : {
    version: 1, roomId: room.id,
    playerSnapshot: prepareEntrySnapshot(latest.playerSnapshot ?? createStartingPlayerSnapshot(latest.characterId)),
    masterProgress:normalizeMasterProgress(latest.masterProgress),
    room: originalRoomSetup(room), statistics: structuredClone(normalizeRunStatistics(latest.statistics)), initialized: false,
  };
  const statistics = structuredClone(entry.statistics);
  const next: Run = {
    ...latest, roomEntry: entry, masterProgress:normalizeMasterProgress(entry.masterProgress),
    playerSnapshot: prepareEntrySnapshot(entry.playerSnapshot), statistics,
    lastLiveStats: undefined,
    roomAttempt: { id: makeRunSeed(), roomId: room.id, rewards: {exp:0,bloodShards:0,soulShards:0,relicDrops:[]}, statistics: structuredClone(statistics) },
    layers: latest.layers.map(layer => ({...layer, rooms: layer.rooms.map(item => item.id === room.id ? structuredClone(entry.room) : item)})),
    lastSavedAt: new Date().toISOString(),
  };
  saveRun(next);
  return next;
}

/** During play only a reward/statistics journal is durable. The player and
 * initial enemies stay frozen at entry. Final snapshots are written only when
 * explicitly staging departure, then recovered without re-entering combat. */
export function saveRunPlayerSnapshot(run: Run, snapshot: Run["playerSnapshot"], altar?: { roomId: string; state: AltarRoomState }, shrine?: {roomId:string;state:ShrineRoomState}, boss?: {roomId:string;state:BossRoomState}, progress?: {
  roomId: string; statistics: RunStatistics; lastLiveStats?: Record<string, unknown>;
  combatState?: BossRoomState; environmentState?: EnvironmentState; cacheState?: CacheRoomState;
  masterProgress?:RunMasterProgress; pendingRewards?: RoomRewardLedger; bloodShardsAccumulated?: number; commitDeparture?: boolean; initialRoom?: RunRoom;
}) {
  const latest = getRuns().find(item => item.id === run.id) ?? run;
  if (latest.status !== "active" || !latest.currentRoomId || latest.departure || latest.bossTransition) return latest;
  // Ignore stale effect cleanup from a previous mount/attempt or completed room.
  if (latest.roomAttempt?.id !== run.roomAttempt?.id || (progress && progress.roomId !== latest.currentRoomId)) {
    if(progress?.commitDeparture)throw new Error("This room attempt is no longer current. Reload the saved run.");
    return latest;
  }
  const roomId = latest.currentRoomId;
  const current = getRoom(latest, roomId);
  if (!current) throw new Error("The current room is unavailable.");
  const patched: RunRoom = {
    ...current,
    ...(altar ? {altarState:altar.state} : {}), ...(shrine ? {shrineState:shrine.state} : {}),
    ...(boss ? {bossState:boss.state} : {}),
    ...(progress?.combatState ? {combatState:progress.combatState} : {}),
    ...(progress?.environmentState ? {environmentState:progress.environmentState} : {}),
    ...(progress?.cacheState ? {cacheState:progress.cacheState} : {}),
  };
  const commit = progress?.commitDeparture ?? false;
  let entry = latest.roomEntry;
  if (entry && !entry.initialized) entry = {...entry, room: structuredClone(progress?.initialRoom ?? patched), initialized:true};
  const rewards = structuredClone(progress?.pendingRewards ?? latest.roomAttempt?.rewards ?? {exp:0,bloodShards:0,soulShards:0,relicDrops:[]});
  // Relics are run equipment, never character settlement currency.
  rewards.relicDrops = [];
  const next: Run = {
    ...latest, roomEntry:entry,masterProgress:normalizeMasterProgress(progress?.masterProgress??latest.masterProgress),
    bloodShardsAccumulated: Math.max(0, Number(progress?.bloodShardsAccumulated ?? latest.bloodShardsAccumulated) || 0),
    roomAttempt:latest.roomAttempt ? {...latest.roomAttempt, rewards, statistics:structuredClone(progress?.statistics ?? latest.roomAttempt.statistics)} : undefined,
    ...(commit ? {
      playerSnapshot:prepareEntrySnapshot(snapshot), statistics:structuredClone(progress?.statistics ?? latest.statistics),
      lastLiveStats:progress?.lastLiveStats, departure:{roomId,rewards},
      layers:latest.layers.map(layer=>({...layer,rooms:layer.rooms.map(room=>room.id===roomId?patched:room)})),
    } : {}),
    lastSavedAt:new Date().toISOString(),
  };
  saveRun(next);
  return next;
}

export function completeCurrentRoom(run: Run) {
  if (run.status!=="active" || !run.currentRoomId) return null;
  const room = getRoom(run, run.currentRoomId);
  if (!room) return null;
  run=transitionRoomStacking(run,room.id,true);
  const completedRoomIds = run.completedRoomIds.includes(room.id)
    ? run.completedRoomIds
    : [...run.completedRoomIds, room.id];
  const isFinalRoom = room.layer >= run.layers.length - 1;
  const bossExit = room.type === "boss";
  if (bossExit && run.departure?.roomId !== room.id) throw new Error("Boss departure must settle rewards before leaving.");
  const nextRun: Run = {
    ...run,
    currentLayer: isFinalRoom ? run.layers.length : room.layer + 1,
    currentRoomId: null,
    completedRoomIds,
    roomEntry: undefined, roomAttempt: undefined, departure: undefined,
    lastSavedAt: new Date().toISOString(),
    status: isFinalRoom && !bossExit ? "complete" : "active",
    ...(bossExit ? { playerSnapshot: prepareBossRestSnapshot(run.playerSnapshot),
      bossTransition: { version: 1 as const, roomId: room.id, worldId: run.worldId, worldNumber: run.worldNumber,
        drops: (room.bossState?.drops ?? []).filter(drop => !drop.picked).map(drop => ({ id: drop.id, relicId: drop.relicId, picked: false })) } } : {}),
  };
  saveRun(nextRun);
  return nextRun;
}
