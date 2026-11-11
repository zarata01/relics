import type { RuleValue, CombatRule } from "@shared/relicRuleConditions";
import type { ResourceActionPool } from "@shared/relicBattleCapabilities";
import type { RelicSpellDefinition, SpellAmount } from "@/lib/relicSpellTypes";
export type StructuredEventAmount = "damageTaken" | "hpLost" | "manaGained" | "manaOffered" | "manaOverflow" | "hpDamage" | "shieldDamage" | "totalDamage" | "manaSpent" | "ailmentEffectPercent" | "healing" | "overheal" | "incomingDamage" | "targetMaxHp" | "requestedHealing" | "effectiveHealing" | "suppressedHealing" | "potentialOverheal" | "shieldPointsLost" | "universalShieldDamage" | "shieldBeforeHit" | "manaDamage" | "absorbedDamage" | "storedAbsorbedPower";
export type CastLineage = { depth: number; ancestors: string[]; tags: string[]; nodeVisits?: Record<string, number> };
export type ReturningBehavior = {
  damagePercent: number;
  maxTravelSeconds: number;
  sourceRelicId?: string;
  /** Continue the outward trip through successful hits until no pierces remain. */
  returnOnPierceExhausted?: boolean;
  /** A terrain collision reverses the outward projectile even when pierces remain. */
  returnOnWall?: boolean;
  /** Return shortly after leaving the active combat viewport; measured in world units. */
  returnAfterViewportPadding?: number;
};
/** Additional acts live in a registry; trigger and condition vocabularies remain
 * independent from action parameters. No relic id is consulted by the executor. */
export type StructuredRelicMechanic =
  | { kind: "grantAlliesResource"; resource: "health" | "mana" | "shield" | "spellShields";
      amount: SpellAmount; rangeMeters: number; includeSelf: boolean; animation?: {id:string;durationMs?:number} }
  | { kind: "grantAlliesTimedBuff"; id:string; name:string; durationSeconds:number[]; maxLevels:number[]; levelsPerApplication:number[];
      stats:{stat:string;values:number[]}[]; rangeMeters:number; includeSelf:boolean }
  | { kind: "curseKiller"; statusId:"shock"; effectPercent?:number[]; durationSeconds?:number[] }
  | { kind: "consumeStacksAndCast"; stackId: string; spell: RelicSpellDefinition }
  | { kind: "firstHitDodge" }
  | { kind: "grantTimedBuff"; id:string; name:string; durationSeconds:number[]; maxLevels:number[]; levelsPerApplication:number[]; stats:{stat:string;values:number[]}[] }
  | { kind: "maintainStatFormula"; stat:string; amount:RuleValue }
  | { kind: "applyDamageStatus"; statusId:string; to:"target"; effectPercent?:number[]; durationSeconds?:number[] }
  | { kind: "spreadDamageStatus"; statusId:string; rangeMeters:number; targets:number }
  | { kind: "castFormulaSpell"; amount:RuleValue; spell:RelicSpellDefinition; cooldown:number[] }
  | { kind: "armAutoChain"; charges:number; bounces:number; rangeMeters:number }
  | { kind: "gainRoomReward"; currency:"soulShards"|"bloodShards"; amount:RuleValue }
  | { kind: "modifyEnemyReward"; currency:"soulShards"|"bloodShards"; percentages:number[] }

  | { kind: "preventDeath"; group: "deathPrevention"; invulnerabilitySeconds: number[]; cooldown: number[];
      healthPercent?: number[]; manaPercent?: number[] }
  | { kind: "grantInvulnerability"; durationSeconds: number[]; cooldown: number[] }
  | { kind: "gainResourceByFormula"; resource: ResourceActionPool; element?: string; amount: RuleValue; cooldown: number[] }
  | { kind: "refundManaCost"; percentages: number[] }
  | { kind: "absorbHitDamage"; percentages: number[] }
  | { kind: "gainResource"; resource: "mana" | "health" | "shield" | "spellShields"; amount: SpellAmount; cooldown: number[] }
  | { kind: "echoSpell"; delaySeconds: number; cooldown: number[]; percentages: number[]; maxDepth?: number }
  | { kind: "addStatus"; status: { id: string; name: string; element: string; durationSeconds: number; stacksPerHit: number; threshold: number; consume: number }; onThreshold: RelicSpellDefinition; maxDepth?: number }
  | { kind: "grantTemporaryShield"; amount: { event: StructuredEventAmount; percentages: number[] }; durationSeconds: number; cooldown: number[] }
  | { kind: "grantElementalShield"; element: string; amount: { event: StructuredEventAmount; percentages: number[] }; durationSeconds: number; cooldown: number[] }
  | { kind: "gainResourceFromEvent"; resource:string; amount:{event:StructuredEventAmount;percentages:number[]}; cooldown:number[] }
  | { kind: "accumulateEvent"; event: StructuredEventAmount; threshold: SpellAmount; onThreshold: RelicSpellDefinition; cooldown: number[]; maxDepth?: number }
  | { kind: "modifyProjectiles"; returning: { percentages: number[]; maxTravelSeconds: number } }
  | { kind: "sequence"; steps: StructuredSequenceStep[] };
/** A bounded composition of existing typed mechanics. Every step receives the
 * parent trigger's event context and may add its own rule gate. */
export type StructuredSequenceStep = { id: string; rules?: CombatRule; mechanic: StructuredRelicMechanic };
