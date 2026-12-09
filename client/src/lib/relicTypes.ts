import type { NumericComparisonOperator } from "@shared/relicBattleCapabilities";
import type { RelicStackTrack } from "@/lib/relicStackingTypes";
import type { HitDamageDefinition } from "@/lib/hitDamageMarkTypes";
import type { CombatRule } from "@/lib/combatRules";
import type { StructuredRelicMechanic } from "@/lib/structuredRelicTypes";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import type { RuleValue } from "@/lib/combatRules";

export const RELIC_TIERS = ["common", "uncommon", "rare", "epic", "legendary", "mythique", "ultimate"] as const;
export type RelicTier = typeof RELIC_TIERS[number];

export const RELIC_TYPES = ["normal", "curse", "buff", "tree", "soul", "test"] as const;
export type RelicType = typeof RELIC_TYPES[number];

/** Independent event vocabulary: triggers answer WHEN an effect runs. */
export const TRIGGERS = [
  "onEquipe", "onDelete", "onDisactivate", "onDestroy", "onActivate", "onUpgrade", "onAutoAttack", "onDodge", "onDash", "onBlock", "onKill", "onIncomingHit", "onBeforeDeath", "onDeath", "onShieldPointsLost", "onSpellCast", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent", "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal", "periodically",
] as const;
export type RelicTrigger = typeof TRIGGERS[number];

/** Independent action vocabulary: acts answer WHAT happens. Acts may emit further game events. */
export const ACTS = ["addFlatStat", "gainFlatAmountStat", "extraAutoAttack", "giveStatsBasedOnStat", "giveStatsBasedOnStack", "modifyHealingBasedOnStack", "grantStacks", "reduceCooldown", "castSpell", "dodgeHit", "structured", "addHitDamageMark"] as const;
export type RelicAct = typeof ACTS[number];
/** New stack-based action: event destinations are consumable pools, not unowned flat grants. */
export const STACK_BASED_RESOURCE_TRIGGERS = ["onAutoAttack", "onDodge", "onDash", "onBlock", "onKill", "onSpellCast", "onSuccessfulSpellCast", "onSpellHit", "onDamageDealt", "onDamageAbsorbed", "onDamageReduced", "onShieldDamageTaken", "onShieldBroken", "onHpDamageTaken", "onDamageTaken", "onHpLost", "onManaOffered", "onManaGained", "onManaRegenerated", "onManaGainedNonRegen", "onManaSpent", "onAilmentApplied", "onAilmentReceived", "onHealingAttempt", "onHeal", "onOverheal"] as const;
export const STACK_BASED_RESOURCE_STATS = ["currentHp", "currentMana", "currentShield", "currentSpellShields"] as const;

export const CONDITIONS = ["rule", "always", "counterModulo", "statIsLessThanNumber", "statComparison", "spellProjectileSpeedBelowMoveSpeedRatio", "spellProjectileSpeedBelowMoveSpeedFormula"] as const;
export type RelicConditionType = typeof CONDITIONS[number];
/** Conditions own all their parameters, including ranked threshold coefficients. */
export type RelicCondition = {
  type: RelicConditionType;
  parameters: { rule?: CombatRule; stat?: string; number?: number; operator?: NumericComparisonOperator; counter?: string; divisor?: number; remainder?: number; speedScale?: number; moveSpeedPower?: number; speedRatio?: number; percentages?: number[] };
};
export type RelicConditionalBonus = { condition: RelicCondition; values: number[] };

export type RelicEffect = {
  trigger: RelicTrigger;
  act: RelicAct;
  /** Trigger-owned timer for periodic resource actions. Rank scaling resolves
   * before the explicit haste-only/fixed interval policy. */
  periodicIntervalSeconds?: number[];
  periodicIntervalPolicy?: "affected" | "fixed";
  /** Optional per-effect cooldown for repeatable committed events. Unlike a
   * periodic interval, this starts only after the effect successfully runs. */
  internalCooldownSeconds?: number[];
  internalCooldownPolicy?: "affected" | "fixed";
  condition?: RelicCondition;
  parameters: { healingMode?: "increase" | "absorb"; stat?: string; statGiven?: string; statBased?: string; stackId?: string; stackRelicId?: string; operation?: string; operationParameter?: number | string; spellTarget?: "allSpells" | "lastSpellUsed" | "specificSpell" | "spellSlot"; spell?: string; spellSlot?: number; step?: number; amountMode?: "milliseconds" | "baseCooldownPercent" };
  values: number[];
  /** Optional safe formula for direct actions. It replaces `values` as the
   * action amount and may read the current trigger's event facts. */
  amount?: RuleValue;
  hitDamage?: HitDamageDefinition;
  spell?: RelicSpellDefinition;
  rules?: CombatRule;
  mechanic?: StructuredRelicMechanic;
  conditionalBonuses?: RelicConditionalBonus[];
  meta?: Record<string, unknown>;
};

export type Relic = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  tier: RelicTier;
  type: RelicType;
  image?: string;
  /** Excludes this relic from random reward tables unless explicitly named. */
  dropRestricted?: boolean;
  /** Optional explicit level cap; otherwise derived from effect level arrays. */
  maxLevel?: number;
  effects: RelicEffect[];
  stacking?: RelicStackTrack[];
};

/** Data-driven caps let soul nodes have 1–10 ranks without truncating normal relics. */
export function getRelicMaxLevel(relic: Relic) {
  const stackRanks = (node: unknown): number => Array.isArray(node) ? (node.length && node.every(n => typeof n === "number") ? node.length : Math.max(0,...node.map(stackRanks))) : node && typeof node === "object" ? Math.max(0,...Object.values(node).map(stackRanks)) : 0;
  const available = Math.max(1, stackRanks(relic.stacking), ...relic.effects.map(effect => Math.max(effect.values.length, effect.spell?.cooldown.length ?? 0, effect.condition?.parameters.percentages?.length ?? 0)));
  const requested = Number.isFinite(relic.maxLevel) ? Math.floor(relic.maxLevel!) : available;
  return Math.max(1, Math.min(available, requested));
}
