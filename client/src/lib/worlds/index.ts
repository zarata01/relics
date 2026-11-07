import worldConfig from "@/config/worlds/worldEncounters.json";
import uniqueRoomConfig from "@/config/uniqueRooms.json";
import type { CreatureTeam, Creature } from "@/lib/creature";
import { createCreatureFromTemplate, getCreatureTemplate } from "@/lib/creatures";
import { equipRelic, type ActiveRelicState } from "@/lib/relicEffects/runtime";
import { ALL_RELICS } from "@/lib/relics";
import type { Relic } from "@/lib/relicTypes";
import type {
  GeneratedEncounter,
  MonsterEncounterSpec,
  MonsterRelicAssignment,
  RelicCatalog,
  WorldDefinition,
  WorldId,
  WorldMonsterRule,
  WorldSpawnArea,
  UniqueRoomDefinition,
  UniqueRoomMonster,
  UniqueRoomPool,
} from "./types";

const CONFIG = worldConfig as {
  system: {
    maxMonsterLevel: number;
    encounterNativeHpMultiplier: number;
    levelStatBonusPercent: number;
    maxLevelBonusPercent: number;
    maxHeldLevelBonusEveryLevels: number;
    maxHeldLevelBonusAmount: number;
    relicMinimumLevel: number;
    relicMaximumLevelSource: string;
    levelProgressionBias: number;
    levelBandsByWorldNumber: Record<string, { min: number; max: number }>;
    normalMonsterCountByWorld: Record<string, { early: { min: number; max: number }; late: { min: number; max: number } }>;
    eliteMonsterCount: { min: number; max: number };
    bossMonsterCount: { min: number; max: number };
    shrineMonsterCountMultiplier: number;
    shrineMonsterCountClamp: { min: number; max: number };
    scalableStats: string[];
    scalableElementStats: string[];
    encounterGenerationVersion: number;
  };
  worlds: WorldDefinition[];
};

const WORLD_BY_ID = new Map(CONFIG.worlds.map((world) => [world.id, world]));
const RELICS: RelicCatalog = new Map(ALL_RELICS.map((relic) => [relic.id, relic]));
const UNIQUE_ROOM_CONFIG = uniqueRoomConfig as {
  fallbackWeight: number;
  rooms: UniqueRoomDefinition[];
};

function randomInt(min: number, max: number) {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  return Math.floor(Math.random() * (high - low + 1)) + low;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function pickWeightedRule(rules: WorldMonsterRule[]) {
  const available = rules.filter((rule) => getCreatureTemplate(rule.monsterId));
  if (!available.length) return null;
  const total = available.reduce((sum, rule) => sum + Math.max(0, rule.weight ?? 1), 0);
  if (total <= 0) return available[randomInt(0, available.length - 1)];
  let roll = Math.random() * total;
  for (const rule of available) {
    roll -= Math.max(0, rule.weight ?? 1);
    if (roll <= 0) return rule;
  }
  return available[available.length - 1];
}

function pickNormalEncounterRule(rules: WorldMonsterRule[]) {
  const normalRules = rules.filter((rule) => {
    const template = getCreatureTemplate(rule.monsterId);
    return template && template.rarityRole !== "Elite" && template.rarityRole !== "Boss";
  });
  return pickWeightedRule(normalRules.length ? normalRules : rules);
}

export function getWorldDefinitions() { return [...CONFIG.worlds]; }
export function getWorld(id: WorldId) { return WORLD_BY_ID.get(id) ?? CONFIG.worlds[0]; }
export function getUniqueRoomDefinition(id: string | undefined) {
  return id ? UNIQUE_ROOM_CONFIG.rooms.find(room => room.id === id && room.enabled !== false) : undefined;
}

/**
 * A room's ordinary fallback competes against eligible unique rooms. Each
 * unique room has its own configured weight and can be enabled for either
 * normal or elite candidate pools without changing the outer map weights.
 */
export function chooseUniqueRoom(
  worldId: WorldId,
  stage: number,
  pool: UniqueRoomPool,
  rng: () => number,
): UniqueRoomDefinition | undefined {
  const eligible = UNIQUE_ROOM_CONFIG.rooms.filter(room =>
    room.enabled !== false
      && room.worlds.includes(worldId)
      && room.pools.includes(pool)
      && stage >= (room.minStage ?? 1)
      && stage <= (room.maxStage ?? Number.POSITIVE_INFINITY)
      && room.weight > 0
      && uniqueRoomRoster(room).length > 0
      && uniqueRoomRoster(room).every(monster => !!getCreatureTemplate(monster.monsterId)
        && Number.isFinite(monster.count) && (monster.count > 0 || monster.count === 0)),
  );
  const fallbackWeight = Math.max(0, Number(UNIQUE_ROOM_CONFIG.fallbackWeight) || 0);
  const total = fallbackWeight + eligible.reduce((sum, room) => sum + room.weight, 0);
  if (!eligible.length || total <= 0) return undefined;
  let roll = Math.max(0, Math.min(0.999999999, rng())) * total;
  if (roll < fallbackWeight) return undefined;
  roll -= fallbackWeight;
  for (const room of eligible) {
    roll -= room.weight;
    if (roll < 0) return room;
  }
  return eligible[eligible.length - 1];
}

function uniqueRoomRoster(room: UniqueRoomDefinition): UniqueRoomMonster[] {
  return room.waves?.flatMap(wave => wave.groups.flat()) ?? room.monsters ?? [];
}

function authoredUniqueSpec(monster: UniqueRoomMonster, level: number, generatedCount?: number): MonsterEncounterSpec {
  const baseCount = Math.max(1, Math.floor(monster.count > 0 ? monster.count : generatedCount ?? 1));
  // Elites use one third of the normal-equivalent count, never disappearing.
  const count = monster.role === "elite" ? Math.max(1, Math.ceil(baseCount / 3)) : baseCount;
  return {
    monsterId: monster.monsterId,
    level,
    count,
    role: monster.role ?? "normal",
    relics: monster.relics ?? assignMonsterRelics(monster.monsterId, level),
    levelScaling: "endless",
  };
}

/** Freeze a unique room's authored roster while retaining world-scaled levels and relic rolls. */
export function generateUniqueRoomEncounter(
  uniqueRoomId: string,
  worldId: WorldId,
  layer: number,
  lastLayer = 19,
  worldNumber = getWorld(worldId).worldNumber,
): GeneratedEncounter | undefined {
  const room = getUniqueRoomDefinition(uniqueRoomId);
  if (!room || !room.worlds.includes(worldId) || layer + 1 < (room.minStage ?? 1)
    || layer + 1 > (room.maxStage ?? Number.POSITIVE_INFINITY)) return undefined;
  const level = getLevelForLayer(worldNumber, layer, lastLayer);
  const authoredWaves = room.waves?.map(wave => ({
    id: wave.id,
    groups: wave.groups.map(group => group.map(monster => authoredUniqueSpec(monster, level, getRoleMonsterCount(monster.role ?? "normal", worldNumber, layer, lastLayer)))),
  }));
  const monsters = (authoredWaves?.flatMap(wave => wave.groups.flat()) ?? room.monsters?.map(monster => authoredUniqueSpec(monster, level, getRoleMonsterCount(monster.role ?? "normal", worldNumber, layer, lastLayer))) ?? []);
  if (!monsters.length) return undefined;
  return {
    role: monsters.some(monster => monster.role === "boss") ? "boss"
      : monsters.some(monster => monster.role === "elite") ? "elite" : "normal",
    layer,
    levelRange: getMonsterLevelBand(worldNumber),
    monsters,
    uniqueWaves: authoredWaves,
  };
}

/** Authored bands remain exact; later worlds extend the last band by +2. */
export function getMonsterLevelBand(worldNumber: number) {
  const number = Number.isFinite(worldNumber) ? Math.max(1, Math.floor(worldNumber)) : 1;
  const bands = CONFIG.system.levelBandsByWorldNumber;
  const exact = bands[String(number)];
  if (exact) return { ...exact };
  const lastNumber = Math.max(1, ...Object.keys(bands).filter(key => /^\d+$/.test(key)).map(Number));
  const last = bands[String(lastNumber)] ?? { min: 0, max: 2 };
  const increase = Math.max(0, number - lastNumber) * 2;
  return { min: last.min + increase, max: last.max + increase };
}

export function getMonsterLevelMultiplier(level: number, uncapped = false) {
  const finite = Number.isFinite(level) ? Math.max(0, Math.round(level)) : 0;
  const safeLevel = uncapped ? finite : Math.min(finite, CONFIG.system.maxMonsterLevel);
  const bonus = uncapped ? safeLevel * CONFIG.system.levelStatBonusPercent
    : Math.min(CONFIG.system.maxLevelBonusPercent, safeLevel * CONFIG.system.levelStatBonusPercent);
  return 1 + bonus / 100;
}

/**
 * Levels are always sampled inside the world's hard band. The bias makes deeper
 * layers increasingly favor the upper end without ever exceeding it.
 */
function getLevelForLayer(worldNumber: number, layer: number, lastLayer: number) {
  const band = getMonsterLevelBand(worldNumber);
  if (band.min === band.max) return band.min;
  const progress = lastLayer <= 0 ? 1 : clamp(layer / lastLayer, 0, 1);
  const biasedProgress = Math.pow(Math.random(), CONFIG.system.levelProgressionBias) * progress + progress * 0.15;
  const normalized = clamp(biasedProgress, 0, 1);
  return clamp(Math.floor(band.min + normalized * (band.max - band.min + 1)), band.min, band.max);
}

function findSpawnArea(world: WorldDefinition, layer: number): WorldSpawnArea | null {
  return world.normalSpawnAreas.find((area) => layer >= area.fromLayer && layer <= area.toLayer) ?? null;
}

export function getEligibleRelics(monsterId: string) {
  const template = getCreatureTemplate(monsterId);
  if (!template) return [];
  const allowedTags = template.relics.allowedRelicTags ?? [];
  return template.relics.allowed
    .map((id) => RELICS.get(id))
    .filter((relic): relic is Relic => Boolean(relic) && relic?.type !== "curse" && relic?.type !== "soul")
    .filter((relic) => !allowedTags.length || relic.tags.some((tag) => allowedTags.includes(tag)));
}

function getRelicMaxLevel(relic: Relic) {
  return Math.max(CONFIG.system.relicMinimumLevel, ...relic.effects.map((effect) => effect.values.length), 1);
}

function pickRelicForMonster(pool: Relic[], preferredTag?: string) {
  const tagged = preferredTag ? pool.filter((relic) => relic.tags.includes(preferredTag)) : pool;
  const source = tagged.length ? tagged : pool;
  return source.length ? source[randomInt(0, source.length - 1)] : null;
}

/** Mandatory template gear is never replaced by a random count/altar override. */
function mergeStartingMonsterRelics(monsterId: string, rolled: MonsterRelicAssignment[]): MonsterRelicAssignment[] {
  const template=getCreatureTemplate(monsterId);
  const starting=[...(template?.relics.starting ?? []).map(relicId=>({relicId,level:1})),...(template?.relics.startingWithLevels ?? [])]
    .filter(item=>template?.relics.allowed.includes(item.relicId));
  const assignments=new Map(rolled.map(item=>[item.relicId,item]));
  for(const item of starting)if(RELICS.has(item.relicId))assignments.set(item.relicId,{relicId:item.relicId,level:item.level});
  return [...assignments.values()];
}
export function assignMonsterRelics(monsterId: string, monsterLevel: number): MonsterRelicAssignment[] {
  const template = getCreatureTemplate(monsterId);
  if (!template) return [];
  const pool = getEligibleRelics(monsterId);
  if (!pool.length) return mergeStartingMonsterRelics(monsterId,[]);

  const baseMaxHeld = Math.max(0, template.relics.maxHeld ?? 0);
  const levelSteps = CONFIG.system.maxHeldLevelBonusEveryLevels > 0
    ? Math.floor(monsterLevel / CONFIG.system.maxHeldLevelBonusEveryLevels)
    : 0;
  const maxHeld = baseMaxHeld + levelSteps * CONFIG.system.maxHeldLevelBonusAmount;
  if (maxHeld <= 0) return mergeStartingMonsterRelics(monsterId,[]);

  const assignments = new Map<string, MonsterRelicAssignment>(mergeStartingMonsterRelics(monsterId,[]).map(item=>[item.relicId,item]));
  const targetSlots = Math.max(assignments.size,randomInt(1, maxHeld));
  const availableTags = [...new Set(pool.flatMap((relic) => relic.tags))];
  let selections = assignments.size;
  let attempts = 0;
  const maxAttempts = Math.max(20, targetSlots * pool.length * 5);

  while (selections < targetSlots && attempts++ < maxAttempts) {
    const selectedTag = availableTags.length ? availableTags[randomInt(0, availableTags.length - 1)] : undefined;
    const relic = pickRelicForMonster(pool, selectedTag);
    if (!relic) break;
    const current = assignments.get(relic.id);
    const maxLevel = getRelicMaxLevel(relic);
    if (current) {
      if (current.level >= maxLevel) continue;
      current.level += 1;
      selections += 1;
    } else {
      assignments.set(relic.id, { relicId: relic.id, level: 1, selectedTag });
      selections += 1;
    }
  }
  return mergeStartingMonsterRelics(monsterId,[...assignments.values()]);
}

/** Explicit altar count: unique allowed relics, never duplicate overwritten entries. */
export function assignMonsterRelicsForCount(monsterId: string, monsterLevel: number, requestedCount: number): MonsterRelicAssignment[] {
  const pool = getEligibleRelics(monsterId);
  const targetCount = Math.min(pool.length, Math.max(0, Math.floor(requestedCount)));
  const assignments = assignMonsterRelics(monsterId, monsterLevel).slice(0, targetCount);
  const selected = new Set(assignments.map(item => item.relicId));
  const available = pool.filter(relic => !selected.has(relic.id));
  while (assignments.length < targetCount && available.length) {
    const relic = available.splice(randomInt(0, available.length - 1), 1)[0];
    assignments.push({ relicId: relic.id, level: 1 });
  }
  return mergeStartingMonsterRelics(monsterId,assignments);
}

function getNormalMonsterCount(worldNumber: number, layer: number, lastLayer: number) {
  const band = CONFIG.system.normalMonsterCountByWorld[String(worldNumber)] ?? CONFIG.system.normalMonsterCountByWorld.default;
  const progress = lastLayer <= 0 ? 1 : clamp(layer / lastLayer, 0, 1);
  const min = Math.round(band.early.min + (band.late.min - band.early.min) * progress);
  const max = Math.round(band.early.max + (band.late.max - band.early.max) * progress);
  return randomInt(min, max);
}

function getRoleMonsterCount(role: MonsterEncounterSpec["role"], worldNumber: number, layer: number, lastLayer: number) {
  if (role === "boss") return randomInt(CONFIG.system.bossMonsterCount.min, CONFIG.system.bossMonsterCount.max);
  if (role === "elite") return randomInt(CONFIG.system.eliteMonsterCount.min, CONFIG.system.eliteMonsterCount.max);
  return getNormalMonsterCount(worldNumber, layer, lastLayer);
}

function buildMonsterSpec(rule: WorldMonsterRule, role: MonsterEncounterSpec["role"], level: number, count: number) {
  return {
    monsterId: rule.monsterId,
    level,
    count,
    role,
    relics: assignMonsterRelics(rule.monsterId, level),
    levelScaling: "endless",
  } satisfies MonsterEncounterSpec;
}

export function generateEncounterForLayer(worldId: WorldId, layer: number, lastLayer = 19, forcedRole?: "normal" | "elite" | "boss", worldNumber = getWorld(worldId).worldNumber): GeneratedEncounter | undefined {
  const world = getWorld(worldId);
  const level = getLevelForLayer(worldNumber, layer, lastLayer);
  const levelRange = getMonsterLevelBand(worldNumber);

  if (forcedRole === "boss" || (!forcedRole && layer === world.boss.layer)) {
    const rule = pickWeightedRule(world.boss.monsters);
    if (!rule) return undefined;
    return { role: "boss", layer, levelRange, monsters: [buildMonsterSpec(rule, "boss", level, getRoleMonsterCount("boss", worldNumber, layer, lastLayer))] };
  }

  if (forcedRole === "elite" || (!forcedRole && world.eliteLayers.includes(layer))) {
    const rule = pickWeightedRule(world.eliteMonsters.filter(rule=>(rule.minStage===undefined||layer+1>=rule.minStage)&&(rule.maxStage===undefined||layer+1<=rule.maxStage)));
    if (!rule) return undefined;
    return { role: "elite", layer, levelRange, monsters: [buildMonsterSpec(rule, "elite", level, getRoleMonsterCount("elite", worldNumber, layer, lastLayer))] };
  }

  const area = findSpawnArea(world, layer);
  if (!area) return undefined;
  const rule = pickNormalEncounterRule(area.monsters);
  if (!rule) return undefined;
  return { role: "normal", layer, levelRange, monsters: [buildMonsterSpec(rule, "normal", level, getRoleMonsterCount("normal", worldNumber, layer, lastLayer))] };
}

/** Shrine guardians use the same level/relic rules as normal encounters, but their total count is multiplied. */
export function generateShrineEncounter(worldId: WorldId, layer: number, lastLayer = 19, worldNumber = getWorld(worldId).worldNumber): GeneratedEncounter | undefined {
  const world = getWorld(worldId);
  const area = findSpawnArea(world, layer);
  if (!area) return undefined;
  const level = getLevelForLayer(worldNumber, layer, lastLayer);
  const rule = pickNormalEncounterRule(area.monsters);
  if (!rule) return undefined;
  const normalCount = getNormalMonsterCount(worldNumber, layer, lastLayer);
  const count = clamp(Math.round(normalCount * CONFIG.system.shrineMonsterCountMultiplier), CONFIG.system.shrineMonsterCountClamp.min, CONFIG.system.shrineMonsterCountClamp.max);
  return { role: "normal", layer, levelRange: getMonsterLevelBand(worldNumber), monsters: [buildMonsterSpec(rule, "normal", level, count)] };
}

export function generateRunEncounters(worldId: WorldId, layerCount: number, worldNumber = getWorld(worldId).worldNumber) {
  const world = getWorld(worldId);
  return Array.from({ length: layerCount }, (_, layer) => generateEncounterForLayer(world.id, layer, layerCount - 1, undefined, worldNumber));
}

export function createMonsterFromEncounter(spec: MonsterEncounterSpec, team: CreatureTeam = "enemies"): { creature: Creature; activeRelics: Record<string, ActiveRelicState> }[] {
  const results: { creature: Creature; activeRelics: Record<string, ActiveRelicState> }[] = [];
  for (let i = 0; i < spec.count; i += 1) {
    // Scale native level stats, then encounter HP, before any relic bonuses.
    const creature = createCreatureFromTemplate(spec.monsterId, team, spec.level,
      spec.levelScaling === "altar" || spec.levelScaling === "endless", CONFIG.system.encounterNativeHpMultiplier);
    creature.resetForNewRun();
    const activeRelics: Record<string, ActiveRelicState> = {};
    for (const assignment of mergeStartingMonsterRelics(spec.monsterId,spec.relics)) {
      const relic = RELICS.get(assignment.relicId);
      if (!relic) continue;
      activeRelics[relic.id] = equipRelic(creature, relic, assignment.level);
    }
    results.push({ creature, activeRelics });
  }
  return results;
}

export function spawnEncounter(encounter: GeneratedEncounter) {
  return encounter.monsters.flatMap((spec) => createMonsterFromEncounter(spec));
}

export function getWorldSystemConfig() { return CONFIG.system; }
