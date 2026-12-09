export type SpellCooldownTimer = { readyAt?: number; lastCastAt?: number };
export type SpellTarget = "allSpells" | "lastSpellUsed" | "specificSpell" | "spellSlot";
export type ReduceCooldownResult = {
  kind: "reduceCooldown";
  spellTarget: SpellTarget;
  spell?: string;
  spellSlot?: number;
  amount: number;
  amountMode: "milliseconds" | "baseCooldownPercent";
};
export type AvailableSkill = { key: string; spellId: string; baseCooldownSeconds: number; slot?: number };

/** amount is ALWAYS milliseconds. Shifts deadlines / cast timestamps backwards. */
export function reduceCooldown(spell: SpellCooldownTimer, amount: number): SpellCooldownTimer {
  const milliseconds = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (Number.isFinite(spell.readyAt)) spell.readyAt! -= milliseconds;
  if (Number.isFinite(spell.lastCastAt)) spell.lastCastAt! -= milliseconds;
  return spell;
}
export function cooldownReductionAmount(result: ReduceCooldownResult, baseCooldownSeconds: number) {
  const amount = Number.isFinite(result.amount) ? Math.max(0, result.amount) : 0;
  return result.amountMode === "baseCooldownPercent"
    ? Math.max(0, baseCooldownSeconds) * 1000 * Math.min(100, amount) / 100
    : amount;
}

/** One pass over unique timer keys: duplicates never reduce one timer twice.
 * lastSpellUsed targets the exact last-cast slot, including duplicate spells.
 * Base cooldown is read from the spell definition, never haste/remaining time.
 * Expired timers are unchanged; no reduction can be banked for a later cast.
 */
export function reduceSkillCooldowns(
  timers: Record<string, number>, available: AvailableSkill[], lastUsedKey: string | null,
  result: ReduceCooldownResult, now: number,
): Record<string, number> {
  const next = { ...timers };
  const handled = new Set<string>();
  for (const skill of available) {
    if (handled.has(skill.key)) continue;
    if (result.spellTarget === "spellSlot" && (!Number.isInteger(result.spellSlot) || result.spellSlot! < 1 || result.spellSlot! > 5 || skill.slot !== result.spellSlot)) continue;
    if (result.spellTarget === "lastSpellUsed" && skill.key !== lastUsedKey) continue;
    if (result.spellTarget === "specificSpell" && result.spell !== skill.spellId) continue;
    handled.add(skill.key);
    const deadline = next[skill.key];
    if (!Number.isFinite(deadline) || deadline <= now) continue;
    const reduction = cooldownReductionAmount(result, skill.baseCooldownSeconds);
    next[skill.key] = Math.max(now, reduceCooldown({ readyAt: deadline }, reduction).readyAt!);
  }
  return next;
}
