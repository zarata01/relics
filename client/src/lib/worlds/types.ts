import type { Relic } from "@/lib/relicTypes";

export type WorldId = "fire" | "cold" | "light" | "physical";
export type UniqueRoomPool = "normal" | "elite";

export type UniqueRoomMonster = {
  monsterId: string;
  /** Authored normal-equivalent count. Elite entries are reduced to 33%. */
  count: number;
  role?: "normal" | "elite" | "boss";
  relics?: MonsterRelicAssignment[];
  skills?: string[];
  formation?: "line" | "circle" | "surround";
};

/** Each authored wave uses the same three timed sub-groups as a normal room. */
export type UniqueRoomWave = {
  id?: string;
  groups: UniqueRoomMonster[][];
};

/** Data-driven room variant eligible inside a normal or elite room pool. */
export type UniqueRoomDefinition = {
  id: string;
  title: string;
  category?: "unique_encounter";
  description?: string;
  enabled?: boolean;
  worlds: WorldId[];
  minStage?: number;
  maxStage?: number;
  pools: UniqueRoomPool[];
  weight: number;
  /** Fixed, ordered waves. Every wave contains its three timed spawn groups. */
  waves?: UniqueRoomWave[];
  /** Legacy one-wave roster. New definitions should use `waves`. */
  monsters?: UniqueRoomMonster[];
  guaranteedRewards?: { relicDrops?: string[]; bloodShards?: number; soulShards?: number; exp?: number };
  modifiers?: string[];
  mechanics?: string[];
  conditions?: { minLayer?: number; maxLayer?: number };
};

export type WorldMonsterRule = {
  monsterId: string;
  weight?: number;
};

/** One-based local stage gates apply only to elite pool selection. */
export type WorldEliteMonsterRule = WorldMonsterRule & {minStage?: number; maxStage?: number};

export type WorldSpawnArea = {
  fromLayer: number;
  toLayer: number;
  monsters: WorldMonsterRule[];
};

export type WorldBossConfig = {
  layer: number;
  monsters: WorldMonsterRule[];
};
export type WorldShrineSpawn = { weight:number; minLayer?:number; maxLayer?:number };

export type WorldDefinition = {
  id: WorldId;
  worldNumber: number;
  name: string;
  descriptor: string;
  atmosphere: string;
  accent: "ember" | "frost" | "light" | "physical";
  background: string;
  shrineSpawn?: WorldShrineSpawn;
  normalSpawnAreas: WorldSpawnArea[];
  eliteLayers: number[];
  eliteMonsters: WorldEliteMonsterRule[];
  boss: WorldBossConfig;
};

export type MonsterRelicAssignment = {
  relicId: string;
  level: number;
  selectedTag?: string;
};

export type MonsterEncounterSpec = {
  /** Balance marker for serialized native HP, not a creature level. */
  hpBalanceVersion?: number;
  /** Serialized native damage/movement profile; spell/travel profile rebinds at spawn. */
  combatBalanceVersion?: number;
  monsterId: string;
  level: number;
  count: number;
  role: "normal" | "elite" | "boss";
  relics: MonsterRelicAssignment[];
  /** Explicit altar/endless plans opt into uncapped native level scaling. Legacy campaign plans retain their caps. */
  levelScaling?: "campaign" | "altar" | "endless";
};

export type GeneratedEncounter = {
  role: "normal" | "elite" | "boss";
  layer: number;
  levelRange: { min: number; max: number };
  monsters: MonsterEncounterSpec[];
  /** Frozen authored wave roster for a unique encounter. */
  uniqueWaves?: Array<{ id?: string; groups: MonsterEncounterSpec[][] }>;
};

export type RelicCatalog = Map<string, Relic>;
