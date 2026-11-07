import type {DashDefinition} from "@/lib/dashSystem";
import type { CreatureInit, CreatureTeam } from "@/lib/creature";

export type CreatureRelicSpawnConfig = {
  allowed: string[];
  /** Optional relic tags/types this creature is allowed to roll from. */
  allowedRelicTags?: string[];
  starting: string[];
  /** Mandatory template relics whose authored levels must survive encounter generation. */
  startingWithLevels?: { relicId: string; level: number }[];
  maxHeld?: number;
  roomSpawn: {
    min: number;
    max: number;
    pool: string[];
  };
};

export type CreatureTemplate = {
  id: string;
  name: string;
  description: string;
  picture?: string;
  kind: string;
  level?: number;
  rarityRole?: "Normal" | "Common" | "Magic" | "Elite" | "Boss";
  worlds?: string[];
  bossWorlds?: string[];
  spells?: { offensive: string[]; defensive: string[]; special?: string[]; boss?: string[] };
  /** Optional rank for this creature's configured spells at each monster level (index 0 = level 0). */
  spellRankByLevel?: number[];
  autoAttack?: { projectileSpeed: number; visual: string };
  /** Stable visual/collision body scale; no resource-bar or stat scaling. */
  combatBody?: { scale: number };
  /** Optional structured mobility profile; absent means shared defaults. */
  dash?: DashDefinition;
  baseStats: CreatureInit;
  elements?: Record<string, Record<string, number>>;
  relics: CreatureRelicSpawnConfig;
};

export type RoomCreatureSpawnRule = {
  creatureId: string;
  weight: number;
  min: number;
  max: number;
};

export type SpawnedCreature = {
  creatureId: string;
  creature: import("@/lib/creature").Creature;
  relicIds: string[];
  level: number;
  activeRelics: Record<string, import("@/lib/relicEffects/runtime").ActiveRelicState>;
};
