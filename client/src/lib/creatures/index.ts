import {bindDashDefinition} from "@/lib/dashSystem";
import {bindCreatureBody} from "@/lib/creatureBody";
import smallLightningScorpion from "@/config/creatures/small-lightning-scorpion.json";
import {bindAutoAttackPresentation} from "@/lib/autoAttackProjectile";
import greenEarthlyGolem from "@/config/creatures/green-earthly-golem.json";
import {balanceNativeMonsterStats,bindMonsterBalance} from "@/lib/monsterBalance";
import oldTree from "@/config/creatures/old-tree.json";
import giantYeti from "@/config/creatures/giant-yeti.json";
import lightningScorpionKing from "@/config/creatures/lightning-scorpion-king.json";
import darkEarthTurtle from "@/config/creatures/dark-earth-turtle.json";
import defaults from "@/config/creatures/defaults.json";
import goblin from "@/config/creatures/goblin.json";
import dragon from "@/config/creatures/dragon.json";
import frostWolf from "@/config/creatures/frost-wolf.json";
import emberImp from "@/config/creatures/ember-imp.json";
import pyreSorcerer from "@/config/creatures/pyre-sorcerer.json";
import infernoGolem from "@/config/creatures/inferno-golem.json";
import iceWisp from "@/config/creatures/ice-wisp.json";
import frostMage from "@/config/creatures/frost-mage.json";
import glacialWyrm from "@/config/creatures/glacial-wyrm.json";
import sparkFairy from "@/config/creatures/spark-fairy.json";
import dawnPriest from "@/config/creatures/dawn-priest.json";
import celestialKnight from "@/config/creatures/celestial-knight.json";
import stoneling from "@/config/creatures/stoneling.json";
import runeboundShaman from "@/config/creatures/runebound-shaman.json";
import ancientEarthTitan from "@/config/creatures/ancient-earth-titan.json";
import creature0 from "@/config/creatures/ember-fox.json";
import creature1 from "@/config/creatures/ember-lynx.json";
import creature2 from "@/config/creatures/ember-wolf.json";
import creature3 from "@/config/creatures/ember-boar.json";
import creature4 from "@/config/creatures/ember-bear.json";
import creature5 from "@/config/creatures/ember-lion.json";
import creature6 from "@/config/creatures/rime-fox.json";
import creature7 from "@/config/creatures/rime-lynx.json";
import creature8 from "@/config/creatures/rime-wolf.json";
import creature9 from "@/config/creatures/rime-boar.json";
import creature10 from "@/config/creatures/rime-bear.json";
import creature11 from "@/config/creatures/rime-lion.json";
import creature12 from "@/config/creatures/storm-fox.json";
import creature13 from "@/config/creatures/storm-lynx.json";
import creature14 from "@/config/creatures/storm-wolf.json";
import creature15 from "@/config/creatures/storm-boar.json";
import creature16 from "@/config/creatures/storm-bear.json";
import creature17 from "@/config/creatures/storm-lion.json";
import creature18 from "@/config/creatures/stonehide-fox.json";
import creature19 from "@/config/creatures/stonehide-lynx.json";
import creature20 from "@/config/creatures/stonehide-wolf.json";
import creature21 from "@/config/creatures/stonehide-boar.json";
import creature22 from "@/config/creatures/stonehide-bear.json";
import creature23 from "@/config/creatures/stonehide-lion.json";
import wolvesLair from "@/config/creatures/wolves-lair.json";
import roomSpawns from "@/config/roomCreatureSpawns.json";
import worldConfig from "@/config/worlds/worldEncounters.json";
import { Creature, CREATURE_ELEMENTS, type CreatureInit, type CreatureTeam } from "@/lib/creature";
import { equipRelic, type ActiveRelicState } from "@/lib/relicEffects/runtime";
import { setCreatureSpellRank } from "@/lib/spellRanks";
import { ALL_RELICS } from "@/lib/relics";
import type { CreatureTemplate, RoomCreatureSpawnRule, SpawnedCreature } from "./types";

const DEFAULT_ELEMENTS = defaults.elements as Record<string, Record<string, number>>;
const TEMPLATES = [
  smallLightningScorpion, greenEarthlyGolem, oldTree, giantYeti, lightningScorpionKing, darkEarthTurtle,
  goblin, dragon, frostWolf,
  emberImp, pyreSorcerer, infernoGolem,
  iceWisp, frostMage, glacialWyrm,
  sparkFairy, dawnPriest, celestialKnight,
  stoneling, runeboundShaman, ancientEarthTitan,
  creature0, creature1, creature2, creature3, creature4, creature5, creature6, creature7, creature8, creature9, creature10, creature11, creature12, creature13, creature14, creature15, creature16, creature17, creature18, creature19, creature20, creature21, creature22, creature23, wolvesLair,
] as unknown as CreatureTemplate[];
const TEMPLATE_BY_ID = new Map(TEMPLATES.map((template) => [template.id, template]));
const RELICS_BY_ID = new Map(ALL_RELICS.map((relic) => [relic.id, relic]));

function mergeElementDefaults(overrides: CreatureTemplate["elements"] = {}) {
  const names = new Set([...CREATURE_ELEMENTS, ...Object.keys(DEFAULT_ELEMENTS), ...Object.keys(overrides)]);
  const result: Record<string, Record<string, number>> = {};
  for (const element of names) {
    result[element] = {
      ...(DEFAULT_ELEMENTS[element] ?? {}),
      ...(overrides[element] ?? {}),
    };
  }
  return result;
}

export function getCreatureTemplate(id: string) {
  return TEMPLATE_BY_ID.get(id) ?? null;
}

export function getCreatureTemplates() {
  return [...TEMPLATES];
}

const WORLD_SCALING = worldConfig.system as {
  maxMonsterLevel: number;
  levelStatBonusPercent: number;
  maxLevelBonusPercent: number;
  scalableStats: string[];
  scalableElementStats: string[];
};

function scaleMonsterInit(init: CreatureInit, level: number, uncappedScaling = false): CreatureInit {
  const finiteLevel = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  const safeLevel = uncappedScaling ? finiteLevel : Math.min(WORLD_SCALING.maxMonsterLevel, finiteLevel);
  const bonusPercent = uncappedScaling ? safeLevel * WORLD_SCALING.levelStatBonusPercent : Math.min(WORLD_SCALING.maxLevelBonusPercent, safeLevel * WORLD_SCALING.levelStatBonusPercent);
  const multiplier = 1 + bonusPercent / 100;
  const scaled: CreatureInit = { ...init };

  for (const stat of WORLD_SCALING.scalableStats) {
    const value = (init as unknown as Record<string, unknown>)[stat];
    if (typeof value === "number") (scaled as unknown as Record<string, unknown>)[stat] = value * multiplier;
  }

  if (init.elements) {
    scaled.elements = Object.fromEntries(Object.entries(init.elements).map(([element, values]) => {
      const next = { ...values };
      for (const stat of WORLD_SCALING.scalableElementStats) {
        const value = next[stat as keyof typeof next];
        if (typeof value === "number") (next as unknown as Record<string, number>)[stat] = value * multiplier;
      }
      return [element, next];
    }));
  }
  return scaled;
}

export function createCreatureFromTemplate(
  creatureId: string,
  team: CreatureTeam = "enemies",
  level = 0,
  uncappedScaling = false,
  nativeHpMultiplier = 1,
): Creature {
  const template = getCreatureTemplate(creatureId);
  if (!template) throw new Error(`Unknown creature template: ${creatureId}`);

  const baseInit: CreatureInit = {
    ...template.baseStats,
    elements: mergeElementDefaults(template.elements),
  };
  const init = scaleMonsterInit(baseInit, level, uncappedScaling);
  // Encounter-only balance is native state before construction/equipment, not a
  // live max-HP modifier/heal. Other template callers retain their authored HP.
  if (typeof init.maxHp === "number" && Number.isFinite(init.maxHp) && Number.isFinite(nativeHpMultiplier) && nativeHpMultiplier > 0) {
    init.maxHp = Math.max(1, nativeHpMultiplier===1 ? init.maxHp : Math.round(init.maxHp * nativeHpMultiplier));
  }
  if(team==="enemies")balanceNativeMonsterStats(init);
  const creature=new Creature(template.kind || creatureId, init, Object.keys(init.elements ?? {}), team);
  bindAutoAttackPresentation(creature,template.autoAttack);
  bindCreatureBody(creature,template.combatBody);
  bindDashDefinition(creature,template.dash);
  if(team==="enemies")bindMonsterBalance(creature);
  const rankByLevel = template.spellRankByLevel;
  if (team === "enemies" && rankByLevel?.length) {
    const rank = rankByLevel[Math.min(Math.max(0, Math.floor(level)), rankByLevel.length - 1)] ?? 1;
    const spellIds = new Set(Object.values(template.spells ?? {}).flat());
    for (const spellId of spellIds) setCreatureSpellRank(creature, spellId, rank);
  }
  return creature;
}

export function equipTemplateStartingRelics(
  creature: Creature,
  creatureId: string,
  level = 1,
): Record<string, ActiveRelicState> {
  const template = getCreatureTemplate(creatureId);
  if (!template) return {};
  const active: Record<string, ActiveRelicState> = {};
  const starting = [
    ...template.relics.starting.map(relicId => ({ relicId, level })),
    ...(template.relics.startingWithLevels ?? []),
  ];
  for (const entry of starting) {
    const { relicId } = entry;
    if (!template.relics.allowed.includes(relicId)) continue;
    const relic = RELICS_BY_ID.get(relicId);
    if (!relic) continue;
    active[relic.id] = equipRelic(creature, relic, entry.level);
  }
  return active;
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickWeightedRule(rules: RoomCreatureSpawnRule[]) {
  const total = rules.reduce((sum, rule) => sum + Math.max(0, rule.weight), 0);
  if (total <= 0) return rules[0] ?? null;
  let roll = Math.random() * total;
  for (const rule of rules) {
    roll -= Math.max(0, rule.weight);
    if (roll <= 0) return rule;
  }
  return rules[rules.length - 1] ?? null;
}

function pickRelicId(template: CreatureTemplate) {
  const pool = template.relics.roomSpawn.pool.filter((id) => template.relics.allowed.includes(id) && RELICS_BY_ID.has(id));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

export function spawnCreatureForRoom(roomType: keyof typeof roomSpawns, level = 1): SpawnedCreature[] {
  const rules = ((roomSpawns[roomType]?.creatures ?? []) as RoomCreatureSpawnRule[]);
  if (!rules.length) return [];

  const primary = pickWeightedRule(rules);
  if (!primary) return [];
  const count = randomInt(Math.max(1, primary.min), Math.max(primary.min, primary.max));
  const spawned: SpawnedCreature[] = [];

  for (let i = 0; i < count; i += 1) {
    const creature = createCreatureFromTemplate(primary.creatureId, "enemies", level);
    creature.resetForNewRun();
    const template = getCreatureTemplate(primary.creatureId)!;
    const activeRelics = equipTemplateStartingRelics(creature, primary.creatureId, 1);
    const relicIds = Object.keys(activeRelics);

    const extraCount = randomInt(template.relics.roomSpawn.min, template.relics.roomSpawn.max);
    const used = new Set(relicIds);
    for (let relicIndex = 0; relicIndex < extraCount; relicIndex += 1) {
      const relicId = pickRelicId(template);
      if (!relicId || used.has(relicId)) continue;
      const relic = RELICS_BY_ID.get(relicId);
      if (!relic) continue;
      activeRelics[relic.id] = equipRelic(creature, relic, 1);
      relicIds.push(relic.id);
      used.add(relic.id);
    }

    spawned.push({ creatureId: primary.creatureId, creature, relicIds, level, activeRelics });
  }
  return spawned;
}
