import type { Creature, CreatureTeam } from "@/lib/creature";
import { createCreatureFromTemplate, equipTemplateStartingRelics } from "@/lib/creatures";
import type { ActiveRelicState } from "@/lib/relicEffects/runtime";
import { equipRelic } from "@/lib/relicEffects/runtime";
import { ALL_RELICS } from "@/lib/relics";

export type MinionMode = "aggressive" | "defensive";

export type SummonSkillDefinition = {
  id: string;
  creatureId: string;
  wolvesPerCast: number[];
  maximumLiving: number[];
  cooldownSeconds: number[];
  /** A summon skill owns its own cap; different skills never share it. */
  limitKey?: string;
};

export type MinionMetadata = {
  isMinion: true;
  summonSkillId: string;
  rootOwnerId: string;
  summonerId: string;
  inheritedLevel: number;
  mode: MinionMode;
};

export type SummonedCreature = {
  creature: Creature;
  activeRelics: Record<string, ActiveRelicState>;
  metadata: MinionMetadata;
};

const metadata = new WeakMap<Creature, MinionMetadata>();
const livingBySkill = new WeakMap<Creature, Map<string, Set<Creature>>>();

export function getMinionMetadata(creature: Creature) { return metadata.get(creature); }
export function isMinion(creature: Creature) { return metadata.has(creature); }
export function getRootSummoner(creature: Creature) {
  return metadata.get(creature)?.rootOwnerId ?? creature.id;
}

function skillSet(caster: Creature, skillId: string) {
  let bySkill = livingBySkill.get(caster);
  if (!bySkill) { bySkill = new Map(); livingBySkill.set(caster, bySkill); }
  let set = bySkill.get(skillId);
  if (!set) { set = new Set(); bySkill.set(skillId, set); }
  for (const item of set) if (!item.isAlive()) set.delete(item);
  return set;
}

export function getLivingMinionCount(caster: Creature, skillId: string) {
  return skillSet(caster, skillId).size;
}

export function getSummonSkillStatus(caster: Creature, skill: SummonSkillDefinition, skillRank: number) {
  const index = Math.max(0, Math.min(skill.maximumLiving.length - 1, skillRank - 1));
  return {
    living: getLivingMinionCount(caster, skill.limitKey ?? skill.id),
    maximum: Math.max(0, Math.floor(skill.maximumLiving[index] ?? 0)),
  };
}

/**
 * Creates only the number of minions that fit the skill's remaining cap.
 * Callers should check mana/cooldown before invoking this function; a full
 * cap therefore produces no cast and no consumption in the action layer.
 */
export function summonMinions(
  caster: Creature,
  skill: SummonSkillDefinition,
  skillRank: number,
  stage: number,
  mode: MinionMode = "aggressive",
  sharedRelics: Array<{ relicId: string; level: number }> = [],
  team: CreatureTeam = caster.team,
): SummonedCreature[] {
  const index = Math.max(0, Math.min(skill.wolvesPerCast.length - 1, skillRank - 1));
  const requested = Math.max(0, Math.floor(skill.wolvesPerCast[index] ?? 0));
  const limit = Math.max(0, Math.floor(skill.maximumLiving[index] ?? 0));
  const living = skillSet(caster, skill.limitKey ?? skill.id);
  const count = Math.min(requested, Math.max(0, limit - living.size));
  if (!count) return [];
  const result: SummonedCreature[] = [];
  const rootOwnerId = getRootSummoner(caster);
  const template = createCreatureFromTemplate(skill.creatureId, team, stage);
  // Player-owned minions start with no relics. Enemy-owned summons may use the
  // summoned template's authored starting relics; this is intentionally kept
  // separate so player minion gear can be added later without changing combat.
  const playerOwned = caster.team === "allies";
  const shared = playerOwned ? {} : sharedRelics.length
    ? sharedRelics.map(item => ({ ...item }))
    : equipTemplateStartingRelics(template, skill.creatureId, 1);
  for (let i = 0; i < count; i += 1) {
    const creature = i === 0 ? template : createCreatureFromTemplate(skill.creatureId, team, stage);
    creature.resetForNewRun();
    const activeRelics: Record<string, ActiveRelicState> = {};
    for (const assignment of playerOwned ? [] : sharedRelics.length ? sharedRelics : Object.keys(shared).map(relicId => ({ relicId, level: 1 }))) {
      const relic = ALL_RELICS.find(item => item.id === assignment.relicId);
      if (relic) activeRelics[relic.id] = equipRelic(creature, relic, assignment.level);
    }
    const info: MinionMetadata = {
      isMinion: true, summonSkillId: skill.id, rootOwnerId,
      summonerId: caster.id, inheritedLevel: stage, mode,
    };
    metadata.set(creature, info);
    living.add(creature);
    result.push({ creature, activeRelics, metadata: info });
  }
  return result;
}

export function forgetMinion(caster: Creature, skillId: string, minion: Creature) {
  livingBySkill.get(caster)?.get(skillId)?.delete(minion);
}
