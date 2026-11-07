import {monsterSpellBaseMultiplier} from "@/lib/monsterBalance";
import { getControlSpellDamageIncrease } from "@/lib/elementalControl";
import { getCategorySpellDamageIncrease } from "@/lib/spellCategories";
import type { Creature } from "@/lib/creature";
import type { SpellScalingProfile } from "@/lib/spellCategories";
import type { SpellProjectile } from "@/lib/autoAttackProjectile";
/** All spell projectiles, including relic deliveries, pass through these hooks.
 * Register an outgoing spell modifier once instead of special-casing relics. */
const modifiers = new Set<(spell: SpellProjectile) => void>();
export function registerSpellModifier(modifier: (spell: SpellProjectile) => void) {
  modifiers.add(modifier); return () => { modifiers.delete(modifier); };
}
export function applySpellModifiers(spell: SpellProjectile) {
  if(spell.damageClass === "secondary")return spell; // Already scaled at its originating damage instance.
  const flat = Number(spell.attacker.stats.additionalSpellDamage) || 0;
  const increased = (Number(spell.attacker.stats.increasedSpellDamage) || 0) + getCategorySpellDamageIncrease(spell.attacker, spell.spellScalingProfile);
  const flatElements=new Set<string>();
  spell.damages = spell.damages.map(d => {
    // Only matching normal elements gain their elemental flat attack/spell stat.
    // Apply this newly shared flatDamage once per element in each prepared hit,
    // never once per tick/bounce or to unrelated/true/secondary components.
    const elementStats = d.damageType === "true" ? undefined : spell.attacker.getElement(d.element);
    const matchingFlat=elementStats&&!flatElements.has(d.element)?Math.max(0,Number(elementStats.flatDamage)||0):0;
    if(elementStats)flatElements.add(d.element);
    const elemental = (Number(elementStats?.bonusSpellDamage) || 0)+matchingFlat;
    const controlIncrease = elementStats ? getControlSpellDamageIncrease(elementStats) : 0;
    // Matching Control adds to global/category increased spell damage, once per
    // normal component. Echoes/returns keep the already-scaled packet.
    return { ...d, amount: Math.max(0, d.amount * monsterSpellBaseMultiplier(spell.attacker) + flat + elemental) * Math.max(0, 1 + (increased + controlIncrease) / 100) };
  });
  modifiers.forEach(modifier => modifier(spell));
  spell.damages = spell.damages.map(d => ({ ...d, amount: Number.isFinite(d.amount) ? Math.max(0, d.amount) : 0 }));
  spell.totalDamage = spell.damages.reduce((sum, damage) => sum + damage.amount, 0);
  return spell;
}

/** Apply ordinary numeric spell bonuses to a DPS value once, BEFORE tick partitioning. */
export function scaleSpellDps(caster: Creature, amount: number, element: string, profile: SpellScalingProfile) {
  const stats=caster.getElement(element);
  const flat=(Number(caster.stats.additionalSpellDamage)||0)+(Number(stats?.bonusSpellDamage)||0)+Math.max(0,Number(stats?.flatDamage)||0);
  const increase=(Number(caster.stats.increasedSpellDamage)||0)+getCategorySpellDamageIncrease(caster,profile)+(stats?getControlSpellDamageIncrease(stats):0);
  const result=Math.max(0,amount*monsterSpellBaseMultiplier(caster)+flat)*Math.max(0,1+increase/100);
  return Number.isFinite(result)?result:0;
}
