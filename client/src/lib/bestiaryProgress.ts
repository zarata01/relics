import { getDeveloperMode } from "@/lib/gameStorage";
import { getSpellAchievements } from "@/lib/spellLoadout";

/** Permanent per-creature thresholds; uses the kill ledger that already unlocks monster skills. */
export const BESTIARY_MILESTONES = [10, 100, 500, 1000] as const;
export type BestiaryMilestone = (typeof BESTIARY_MILESTONES)[number];
export type BestiaryProgress = {
  kills: number;
  discovered: boolean;
  studied: boolean;
  skillKnowledge: boolean;
  relicKnowledge: boolean;
  mastered: boolean;
  nextMilestone?: BestiaryMilestone;
};

export function getBestiaryProgress(creatureId: string): BestiaryProgress {
  const kills = Math.max(
    0,
    Number(getSpellAchievements().creatureKillsAllRuns?.[creatureId] ?? 0)
  );
  const reveal = getDeveloperMode(),
    at = (value: number) => reveal || kills >= value;
  return {
    kills,
    discovered: reveal || kills > 0,
    studied: at(10),
    skillKnowledge: at(100),
    relicKnowledge: at(500),
    mastered: at(1000),
    nextMilestone: BESTIARY_MILESTONES.find(value => kills < value),
  };
}
export function bestiaryMilestoneLabel(value: BestiaryMilestone) {
  return (
    {
      10: "Study lore & weaknesses",
      100: "Discover combat skills",
      500: "Reveal relic affinities",
      1000: "Master the creature",
    } as const
  )[value];
}
/** Only negative authored resistance is presented as a weakness. */
export function authoredWeaknesses(creature: {
  elements?: Record<string, { resistance?: number }>;
}) {
  return Object.entries(creature.elements ?? {})
    .filter(([, value]) => Number(value?.resistance) < 0)
    .map(
      ([element, value]) =>
        `${element[0].toUpperCase()}${element.slice(1)} ${Math.abs(Number(value.resistance))}%`
    );
}
