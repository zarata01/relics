import type { CombatRule } from "@/lib/combatRules";
import type { CreatureElement } from "@/lib/creature";
import type { SpellCondition, SpellEffect, SpellConditionalBonus } from "@/lib/spellSystem";

export type SpellAmount = number | number[] | { stat: string; percentages: number[]; flat?: number[] } | { context: string; percentages: number[]; flat?: number[] };
export type SpellResourceCost = {
  resource: string; amount: SpellAmount;
  /** all drains the spendable pool at commitment, bypassing amount discounts. */
  mode?: "amount" | "all"; minimum?: number;
};
export type SpellSpeedScaling = { stat: string; percentages: number[] };
/** Odd counts: center, left/right pairs; even counts: symmetric half-step pairs. */
export type SpellProjectileSpread = { mode: "alternating"; stepDegrees: number };
export type SpellLaunchPattern = {
  pattern?: "circle"; radius?: number; baseCircleCapacity?: number;
  /** Legacy spacing is interpreted as the base circle radius. */
  points?: number; spacing?: number; separationDistance?: number; minGroupIntervalMs?: number;
};
/** Rank values always resolve first. A fixed policy only opts this field out of
 * the creature modifiers that would normally be applied afterward. */
export type RelicSpellModifierPolicy = {
  cooldown?: "affected" | "fixed";
  projectileCount?: "affected" | "fixed";
};
export type RelicSpellDefinition = {
  id: string; name: string; description?: string;
  damageClass?: "primary" | "secondary";
  secondaryScaling?: { radius?: SpellAmount; range?: SpellAmount; speed?: SpellAmount; projectileCount?: SpellAmount };
  type: "projectile" | "aoe" | "aura" | "instant";
  cooldown: number[];
  modifierPolicy?: RelicSpellModifierPolicy;
  targeting: { rules?:CombatRule; mode: "randomEnemy" | "nearestEnemy" | "allEnemies" | "eventTarget" | "self"; range?: number };
  delivery?: { origin?: "caster" | "aboveTarget"; height?: number; speed?: number; speedScaling?: SpellSpeedScaling; visual?: string; flight?: "targeted" | "directional" };
  resourceSelection?: { prefix: string; strategy: "largest"; minimum: number };
  rules?: CombatRule;
  damage?: SpellAmount; element?: CreatureElement | "random";
  damages?: { element: CreatureElement; amount: SpellAmount }[];
  projectileCount?: number[]; scatterAngleDegrees?: number; projectileSpread?: SpellProjectileSpread; launchPattern?: SpellLaunchPattern;
  hits?: number[]; hitIntervalSeconds?: number;
  radius?: number | number[]; distanceUnit?: "world" | "meters";
  animation?: { id: string; durationMs?: number };
  center?: "caster" | "target";
  aura?: { durationSeconds?: number[]; tickIntervalSeconds: number;
    /** Equipped intrinsic aura; no repeat casts, activation costs or haste-scaled clocks. */
    persistent?: boolean;
    /** Indefinite manual activation; distinct from intrinsic equipped ownership. */
    durationMode?: "indefinite";
    /** One active instance per owner/group, across ordinary and relic sources. */
    uniqueGroup?: string;
    upkeep?: { resource: "mana"; amount: SpellAmount; intervalSeconds: number };
    /** Suspend aura and owner-hit together; resume only above this threshold. */
    healthSafety?: { minimumPercent: number; protectOwnerHit: boolean; restartCooldownSeconds?: number[] };
    periodicDamage?: { element: CreatureElement; amountPerSecond: SpellAmount };
    ownerHit?: { element: CreatureElement; amount: SpellAmount; intervalSeconds: number;
      canDodge: boolean; canBlock: boolean; canCounterSpell: boolean };
    visual?: { asset: string; rotationSeconds: number;
      breathing?: { outerDegreesPerSecond: [number,number]; innerDegreesPerSecond: [number,number];
        periodSeconds: number; innerScale: number; sizePulsePercent: number; glowOpacity: [number,number] } };
    /** Owner effects each pulse. Unlike top-level effects, not once per cast. */
    pulseEffects?: SpellEffect[]; stacking?: "stack" | "refresh"; pulseAnimation?: { id: string; durationMs?: number } };
  costs?: SpellResourceCost[];
  castCondition?: SpellCondition | SpellCondition[];
  conditionalBonuses?: SpellConditionalBonus[];
  effects?: SpellEffect[];
};
