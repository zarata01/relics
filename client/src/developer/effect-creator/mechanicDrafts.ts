/** Minimal authoring payloads for existing structured runtime mechanics.
 * They are used only after an author explicitly selects a mechanic; existing
 * stored payloads are never migrated or rewritten by opening the editor. */
export function mechanicDraft(kind: string, levelCount: number, trigger: string): Record<string, unknown> | undefined {
  const ranked = (value: number) => Array.from({ length: Math.max(1, levelCount) }, () => value);
  const spell = () => ({ id: "new-spell", name: "New Spell", type: "projectile", cooldown: ranked(1), targeting: { mode: "nearestEnemy" }, element: "physical", damage: ranked(1), projectileCount: ranked(1) });
  const amount = () => ({ levels: ranked(1) });
  const buff = () => ({ id: "new-buff", name: "New Buff", durationSeconds: ranked(5), maxLevels: ranked(1), levelsPerApplication: ranked(1), stats: [{ stat: "maxHp", values: ranked(1) }] });
  const event = trigger === "onOverheal" ? "overheal" : trigger === "onHeal" ? "healing" : trigger === "onManaSpent" ? "manaSpent" : trigger === "onHpLost" ? "hpLost" : trigger === "onManaOffered" ? "manaOffered" : "damageTaken";
  const eventAmount = () => ({ event, percentages: ranked(10) });
  switch (kind) {
    case "grantAlliesResource": return { kind, resource: "health", amount: ranked(1), rangeMeters: 8, includeSelf: false };
    case "grantAlliesTimedBuff": return { kind, ...buff(), rangeMeters: 8, includeSelf: false };
    case "curseKiller": return { kind, statusId: "shock", effectPercent: ranked(10), durationSeconds: ranked(3) };
    case "consumeStacksAndCast": return { kind, stackId: "new-stack", spell: spell() };
    case "firstHitDodge": return { kind };
    case "grantTimedBuff": return { kind, ...buff() };
    case "maintainStatFormula": return { kind, stat: "maxHp", amount: amount() };
    case "applyDamageStatus": return { kind, statusId: "shock", to: "target", effectPercent: ranked(10), durationSeconds: ranked(3) };
    case "spreadDamageStatus": return { kind, statusId: "shock", rangeMeters: 4, targets: 1 };
    case "castFormulaSpell": return { kind, amount: amount(), spell: spell(), cooldown: ranked(1) };
    case "armAutoChain": return { kind, charges: 1, bounces: 1, rangeMeters: 4 };
    case "gainRoomReward": return { kind, currency: "soulShards", amount: amount() };
    case "modifyEnemyReward": return { kind, currency: "soulShards", percentages: ranked(10) };
    case "preventDeath": return { kind, group: "deathPrevention", invulnerabilitySeconds: ranked(2), cooldown: ranked(60), healthPercent: ranked(25), manaPercent: ranked(25) };
    case "grantInvulnerability": return { kind, durationSeconds: ranked(1), cooldown: ranked(10) };
    case "gainResourceByFormula": return { kind, resource: "mana", amount: amount(), cooldown: ranked(1) };
    case "refundManaCost": return { kind, percentages: ranked(10) };
    case "absorbHitDamage": return { kind, percentages: ranked(10) };
    case "gainResource": return { kind, resource: "mana", amount: ranked(1), cooldown: ranked(1) };
    case "echoSpell": return { kind, delaySeconds: 0.5, cooldown: ranked(1), percentages: ranked(10) };
    case "addStatus": return { kind, status: { id: "new-status", name: "New Status", element: "cold", durationSeconds: 3, stacksPerHit: 1, threshold: 3, consume: 3 }, onThreshold: spell() };
    case "grantTemporaryShield": return { kind, amount: eventAmount(), durationSeconds: 3, cooldown: ranked(1) };
    case "grantElementalShield": return { kind, element: "cold", amount: eventAmount(), durationSeconds: 3, cooldown: ranked(1) };
    case "gainResourceFromEvent": return { kind, resource: "mana", amount: eventAmount(), cooldown: ranked(1) };
    case "accumulateEvent": return { kind, event, threshold: ranked(1), onThreshold: spell(), cooldown: ranked(1) };
    case "modifyProjectiles": return { kind, returning: { percentages: ranked(10), maxTravelSeconds: 1 } };
    case "sequence": return { kind, steps: [{ id: "step-1", mechanic: trigger === "onDeath" ? { kind: "grantAlliesResource", resource: "health", amount: ranked(1), rangeMeters: 8, includeSelf: false } : { kind: "gainResourceByFormula", resource: "mana", amount: amount(), cooldown: ranked(1) } }] };
    default: return undefined;
  }
}
