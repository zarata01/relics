import spellDefinitions from "@/config/spells/index";
import { getCreatureSpellRank } from "@/lib/spellRanks";
import { resolveSpellAmount } from "@/lib/spellSystem";
import type { Creature } from "@/lib/creature";

/** Built-in Elemental Hit trigger: every performed auto attack shortens its cooldown. */
export function elementalHitAutoAttackCooldownReductionPercent(creature:Creature) {
  const definition=(spellDefinitions as Record<string,any>)["elemental-hit"];
  return Math.max(0,resolveSpellAmount(creature,definition?.elementalHit?.autoAttackCooldownReductionPercent ?? 0,getCreatureSpellRank(creature,"elemental-hit")));
}
