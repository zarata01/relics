import type { RuleValue, CombatRule } from "@/lib/combatRules";
import type { RelicCondition } from "@/lib/relicTypes";
import type { RelicSpellDefinition, SpellAmount } from "@/lib/relicSpellTypes";
/** Completed events plus an explicit pre-final-healing offer stage. Never speculative incoming-hit guesses. */
export const STACK_EVENTS = ["onShieldPointsLost", "onReceiveHealing", "onHitLanded", "onAutoAttackHit", "onHitTaken", "onDamageInstance", "onHitDamage", "onHpDamageDealt", "onRoomLeaving", "onAutoAttack", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced", "onDodge", "onDash", "onBlock", "onKill", "onEliteKill", "onRoomCompleted", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent", "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal"] as const;
export const STACK_RESETS = ["room_start", "run_start", "timer", "never"] as const;
export const STACK_REWARD_MODES = ["once", "repeat", "continuous"] as const;
export const STACK_OVERFLOW_MODES = ["carry", "discard_excess", "discard_remainder"] as const;
export type StackRank = number | number[];
export type StackEventName = typeof STACK_EVENTS[number];
export type StackReward =
 | { id: string; kind: "stat"; stat: string; values: number[]; maxGranted?: StackRank }
 | { id: string; kind: "resource"; resource: "health" | "mana"; amount: SpellAmount }
 | { id: string; kind: "temporaryShield"; amount: SpellAmount; durationSeconds: StackRank }
 | { id: string; kind: "spell"; spell: RelicSpellDefinition };
/** Per-relic/track objective policy. Completed stacks are NOT progress. */
export type StackResetRule = { event: StackEventName; rules?: CombatRule } | { idle: { event: StackEventName; seconds: number; rules?: CombatRule } } | { rules: CombatRule } | { all: StackResetRule[] } | { any: StackResetRule[] };
export type StackObjective = {
 metric: "count" | "amount" | "elapsed"; amount?: RuleValue;
 windowSeconds?: number; perTarget?: boolean; retainExtraProgress: boolean;
 /** -1 means no per-event limit. Counts completions, not earned stacks. */
 progressBarLimit: number; resetWhen?: StackResetRule;
};
export type StackLocalProgress = { samples: { amount: number; age: number }[]; value: number };
export type StackObjectiveState = { targets: Record<string, StackLocalProgress>; idle: Record<string, number> };
export type StackGenerator = { event: StackEventName; stacksPerTrigger?: StackRank; condition?: RelicCondition; rules?: CombatRule };
/** A persistent, relic-owned bank. This is separate from incomplete objective progress.
 * Lifetime: current run/removal, or explicit consumeStacksAndCast.
 * Timed/refreshing completed stacks are not implemented. */
export type CompletedStackDefinition = { id: string; name?: string; maxStacks: StackRank; stacksPerObjective?: StackRank };
/** Immutable authoring data. Objective progress, completedStacks and rewardCount belong ONLY in saves. */
export type RelicStackTrack = {
 objective?: StackObjective;
 enabled: boolean; stackNameOrID: string; name?: string;
 stacksNeedForObjectiv: StackRank; maxStacks: StackRank; stacksPerTrigger: StackRank;
 currentStackScope: "relic" | "room" | "run";
 stackResetCondition: typeof STACK_RESETS[number]; timerResetSeconds?: StackRank;
 stackRewardMode: typeof STACK_REWARD_MODES[number]; stackOverflowMode: typeof STACK_OVERFLOW_MODES[number];
 stackConsumeMode?: "threshold" | "reset";
 /** Independent from stack resets. Resetting rewards also removes owned stat grants. */
 rewardResetCondition: "room_start" | "run_start" | "never";
 maxRewards: StackRank; generators: StackGenerator[]; rewardPerObjective: StackReward[];
 completedStack?: CompletedStackDefinition;
};
export type OwnedStackGrant = { rewardId: string; stat: string; amount: number };
/** `completedStacks` is the visible total. External entries identify the part
 * granted by another equipped relic, so removing that source cannot subtract
 * stacks earned by this relic later. */
export type ExternalStackGrant = { sourceRelicId: string; grantId: string; amount: number };
export type StackTrackState = { objective?: StackObjectiveState; currentStacks: number; completedStacks: number; externalStackGrants?: Record<string, ExternalStackGrant>; rewardCount: number; timerRemainingMs: number; grants: OwnedStackGrant[]; spellCooldowns: Record<string, number> };
/** Version1 reads may omit the newly introduced completed bank field. */
export type LegacyStackTrackState = Omit<StackTrackState,"completedStacks"> & { completedStacks?: number };
export type StackingSnapshot = {
 version: 1 | 2 | 3; derivedGrants?: Record<string, OwnedStackGrant[]>; resources?: { hp: number; mana: number; shield: number; spellShields: number; absorbed: Record<string,number> }; roomId?: string; completedRoomId?: string; roomDamage: number; roomHpDamage: number;
 relics: Record<string, Record<string, StackTrackState | LegacyStackTrackState>>;
};
export function stackRank(value: StackRank | undefined, level: number, fallback = 0): number {
 const n = Array.isArray(value) ? value[Math.max(0, Math.min(value.length - 1, Math.floor(level) - 1))] : value;
 return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}
