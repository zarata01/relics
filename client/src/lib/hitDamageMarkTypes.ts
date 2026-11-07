import type { CombatRule, RuleValue } from "@/lib/combatRules";
import type { CreatureElement } from "@/lib/creature";

/** Damage nature is separate from its elemental/visual identity. */
export type DamageNature = "normal" | "true";
export type DamageComponent = { element: CreatureElement; amount: number; damageType?: DamageNature; sourceRelicId?: string; calculationMarkId?: string };
export type HitCounterDefinition = { key: string; scope: "sameTarget" | "anyTarget"; divisor: number; remainder?: number };
export type HitDamageDefinition = {
  id: string;
  appliesTo: "auto-attack" | "spell" | "any";
  element: CreatureElement;
  damageType: DamageNature;
  /** JSON expression reads live caster/target stats and event facts at impact. */
  formula: RuleValue;
  rules?: CombatRule;
  counter?: HitCounterDefinition;
  valueUnit?: "percent" | "flat";
  amountDescription?: string;
};
/** Carried by the actual attack, rather than stored as a global damage bonus. */
export type HitDamageMark = HitDamageDefinition & {
  sourceRelicId: string;
  sourceVersion: string;
  effectIndex: number;
  level: number;
  markValue: number;
};
