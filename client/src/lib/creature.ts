import {clearSpellStatBuffs} from "@/lib/spellStatBuffs";
import {clearNativeSpellAction} from "@/lib/spellActionRuntime";
import {resetDash} from "@/lib/dashSystem";
import { getChillRateMultiplier } from "@/lib/coldEffects";
import { recordShieldEnd } from "@/lib/shieldEvents";
import { isInvulnerable } from "@/lib/battleProtection";
import { emitManaGain, emitHpLoss, emitShieldPointsLost, type ManaGainContext, type HpLossContext } from "@/lib/resourceEvents";
import { gameClock } from "@/lib/gameClock";
import { modifyHealingByStacks, notifyStackingEvent, resetStackingRun, restoreStackingSnapshot } from "@/lib/relicStacking";
import type { StackingSnapshot } from "@/lib/relicStackingTypes";
import { DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT, DEFAULT_CONTROL_SPELL_DAMAGE_PERCENT_PER_POINT, getControlAbsorptionCapacityBonus } from "@/lib/elementalControl";
import { clearElementalShields } from "@/lib/elementalShields";
import { createCreatureRegenState, advanceCreatureRegen } from "@/lib/creatureRegenSystem";
import { emitCombatTelemetry } from "@/lib/combatTelemetry";
import { emitHealing, getHealingContext, type HealingContext, type HealingEvent } from "@/lib/healingEvents";
import { spendManaDetailed } from "@/lib/manaSpending";
import { expireTemporaryShields, getTemporaryShieldTotal, trackTemporaryShieldConsumption, clearTemporaryShields } from "@/lib/temporaryShields";
import { notifyFormulaResourcePulse, resetStructuredCombat } from "@/lib/structuredRelics";
import { playGainHealthSound, playGainManaSound, playGainResourceSound, playHurtSound } from "@/lib/sounds";
import { ChangeStat, configureFinalStat, createStatBonusBuckets, getStatBonusMode, getUnderlyingStat, type StatBonusBuckets } from "@/lib/statSystem";
import { createCounterState, getCounter, setCounter as setNamedCounter, recordAutoAttack as recordCounterAutoAttack, resetRoomCounters, resetRunCounters, type CounterState } from "@/lib/counters";

import { DEFAULT_ABSORBED_POWER_SETTINGS, decayElementAbsorbedPower, resetElementAbsorptionDecay, storeAbsorbedPower } from "@/lib/absorbedPowerSystem";

export const CREATURE_ELEMENTS = ["physical", "fire", "cold", "light"] as const;
export type CreatureElement = string;
export type CreatureTeam = "allies" | "enemies";
/** Ailments are enabled by matching actual elemental damage, but their chance
 * and behaviour belong to the creature rather than to an element bucket. */
const LEGACY_AILMENT_STAT_PATHS: Record<string, keyof CreatureStats> = {
  "elements.physical.bleedChance": "bleedChance", "elements.physical.bleedDurationSeconds": "bleedDurationSeconds", "elements.physical.bleedTickIntervalSeconds": "bleedTickIntervalSeconds", "elements.physical.bleedDamagePercent": "bleedDamagePercent",
  "elements.fire.igniteChance": "burnChance", "elements.fire.igniteDurationSeconds": "burnDurationSeconds", "elements.fire.igniteTickIntervalSeconds": "burnTickIntervalSeconds", "elements.fire.igniteDamagePercent": "burnDamagePercent", "elements.fire.increasedBurnDuration": "increasedBurnDuration", "elements.fire.increasedBurnTickSpeed": "increasedBurnTickSpeed", "elements.fire.increasedBurnDamage": "increasedBurnDamage", "elements.fire.instantBurnDamagePercent": "instantBurnDamagePercent", "elements.fire.burnSpreadChance": "burnSpreadChance",
  "elements.cold.chillChance": "chillChance", "elements.cold.chillEffect": "chillEffect", "elements.cold.additionalChillEffect": "additionalChillEffect", "elements.cold.increasedChillEffectiveness": "increasedChillEffectiveness", "elements.cold.chillDurationSeconds": "chillDurationSeconds", "elements.cold.increasedChillDuration": "increasedChillDuration", "elements.cold.freezeChance": "freezeChance", "elements.cold.freezeDurationSeconds": "freezeDurationSeconds", "elements.cold.increasedFreezeDuration": "increasedFreezeDuration",
  "elements.light.shockChance": "shockChance", "elements.light.shockEffect": "shockEffect", "elements.light.increasedShockEffect": "increasedShockEffect", "elements.light.shockDurationSeconds": "shockDurationSeconds",
};
const LEGACY_AILMENT_STATS = new Set(Object.keys(LEGACY_AILMENT_STAT_PATHS).map(path => path.split(".").at(-1)!));

export type ElementStats = {
  resistance: number;
  control: number;
  controlAbsorptionCapacityPerPoint: number; // capacity units per Control point; default 20
  controlSpellDamagePercentPerPoint: number; // spell-damage percentage points per Control point; default 0.1
  flatDamage: number;
  increasedFlatDamage: number; // additive percent modifier of elemental flatDamage
  bonusSpellDamage: number; // flat addition to matching elemental SPELL components only
  attackSpeedCooldownConversion: number; // percent of Increased Attack Speed copied to matching spell cooldown recovery
  conductivity: number; // Lightning relay power; normally granted by relics
  frozenConductorReturn: number; // permits a Frozen Conductor chain to return once to its origin
  currentElementShield: number; // transient elemental barrier, not a stat-bonus bucket
  reduceFlatDamage: number;
  reducePercentDamage: number;
  currentAbsorbedPower: number;
  maxAbsorbedPower: number;
  bonusMaxAbsorbedPower: number;
  absorbPercent: number;
  absorbFlat: number;
  increasedResistance: number;
  increasedControl: number;
  // Independently configurable decay settings and clocks for each element.
  absorbedPowerDecayPercent: number;
  absorbedPowerDecayFlat: number;
  absorbedPowerDecayBaseLevel: number;
  absorbedPowerDecayLevel: number;
  absorbedPowerDecayLevelIncreasePerSecond: number;
  absorbedPowerDecayIntervalSeconds: number;
  absorbedPowerDecayDelaySeconds: number;
  absorbedPowerLastAbsorbedAt: number;
  absorbedPowerLastDecayAt: number;
};

export type CreatureStats = {
  currentHp: number;
  maxHp: number;
  hpRegen: number; // rate per second, before Healing Power
  hpRegenIntervalSeconds: number;
  manaRegenIntervalSeconds: number;
  increasedHpRegenInterval: number;
  increasedManaRegenInterval: number;
  can_regenerate_health: number; // >0 permits normal HP regeneration, separate from non-regen healing
  can_heal_by_spells: number; // >0 allows non-regen HP restoration; regen has its own permission
  regen_when_full_health: number; // >0 allows regen offers at full HP
  regen_mana_at_full_mana: number; // false=0 by default; >0 permits full-mana regen offers
  currentMana: number;
  maxMana: number;
  currentShield: number; // non-decaying points only; timed shields live in temporaryShields
  maxShield: number;
  currentSpellShields: number;
  maxSpellShields: number;
  manaRegen: number;
  damage_taken_from_mana_before_life: number;
  manaEfficiency: number;
  reducedManaSpending: number;
  increasedThermalShatterDamage: number;
  increasedFrozenShatterDamage: number;
  increasedDotDuration: number;
  increasedDotTickSpeed: number;
  burnChance: number;
  burnDurationSeconds: number;
  burnTickIntervalSeconds: number;
  burnDamagePercent: number;
  increasedBurnDuration: number;
  increasedBurnTickSpeed: number;
  increasedBurnDamage: number;
  instantBurnDamagePercent: number;
  burnSpreadChance: number;
  bleedChance: number;
  bleedDurationSeconds: number;
  bleedTickIntervalSeconds: number;
  bleedDamagePercent: number;
  chillChance: number;
  chillEffect: number;
  additionalChillEffect: number;
  increasedChillEffectiveness: number;
  chillDurationSeconds: number;
  increasedChillDuration: number;
  freezeChance: number;
  freezeDurationSeconds: number;
  increasedFreezeDuration: number;
  shockChance: number;
  shockEffect: number;
  increasedShockEffect: number;
  shockDurationSeconds: number;
  avoidAilmentChance: number;
  avoidChillChance: number;
  avoidFreezeChance: number;
  avoidShockChance: number;
  avoidBurnChance: number;
  reducedAilmentEffect: number;
  reducedChillEffect: number;
  reducedFreezeEffect: number;
  freezeImmune: number;
  chillImmune: number;
  reducedShockEffect: number; // target-side % reduction, effective 0..100
  attackSpeed: number;
  haste: number;
  additionalTargetedSpellRange: number;
  increasedTargetedSpellRange: number;
  additionalDashCharges: number;
  increasedDashRecoveryRate: number;
  increasedDashDistance: number;
  increasedDashSpeed: number;

  increasedProjectileSpellDamage: number;
  increasedProjectileSpellSpeed: number;
  projectileSpellHaste: number;
  reducedProjectileSpellScatter: number;
  projectiles_auto_aim: number; // >0 enables homing; numeric permission, default false
  projectiles_auto_aim_rotating_speed: number; // additive degrees per active second
  additionalAoeSpellRadius: number;
  increasedAoeSpellRadius: number;
  increasedAoeSpellDamage: number;
  aoeSpellHaste: number;
  additionalAoeSpellHits: number;
  increasedHealingSpellEffect: number;
  increasedShieldingSpellEffect: number;
  supportSpellHaste: number;
  increasedSupportSpellDuration: number;
  additionalSpellDamage: number;
  increasedSpellDamage: number;
  additionalSpellRange: number;
  increasedSpellRange: number;
  spellCooldownReductionSeconds: number;
  reducedSpellCooldown: number;
  additionalSpellProjectiles: number;
  increasedSpellProjectiles: number;
  moveSpeed: number;
  attackDamage: number;
  dodgeChance: number;
  blockChance: number;
  durability: number;
  omnivamp: number;
  soulShardDropChance: number; // independent chance (%) to gain one extra shard per credited kill
  lifesteal: number;
  healingPower: number;
  increasedMaxHp: number;
  increasedMaxMana: number;
  increasedHpRegen: number;
  increasedManaRegen: number;
  increasedAttackSpeed: number;
  increasedMoveSpeed: number;
  increasedHaste: number;
  elements: Record<string, ElementStats>;
};

export type CreatureInit = Partial<Omit<CreatureStats, "elements">> & {
  elements?: Record<string, Partial<ElementStats>>;
};

/** Preserve old local saves while removing the obsolete element-owned paths.
 * A current creature-wide value always wins, so reopening a migrated save is
 * idempotent. */
function migrateLegacyAilmentStats(value: unknown) {
  if (!value || typeof value !== "object") return;
  const stats = value as Record<string, unknown>;
  const elements = stats.elements as Record<string, Record<string, unknown>> | undefined;
  for (const [legacyPath, currentStat] of Object.entries(LEGACY_AILMENT_STAT_PATHS)) {
    const [, element, legacyStat] = legacyPath.split(".");
    const bucket = elements?.[element];
    if (!bucket || !(legacyStat in bucket)) continue;
    if (stats[currentStat] === undefined) stats[currentStat] = bucket[legacyStat];
    delete bucket[legacyStat];
  }
}

function migrateLegacyAilmentBonusBuckets(buckets: StatBonusBuckets) {
  for (const bucket of [buckets.flat, buckets.percent]) {
    for (const [legacyPath, currentStat] of Object.entries(LEGACY_AILMENT_STAT_PATHS)) {
      const value = bucket[legacyPath];
      if (value === undefined) continue;
      bucket[currentStat] = (bucket[currentStat] ?? 0) + value;
      delete bucket[legacyPath];
    }
  }
}

export class Creature {
  readonly id: string;
  readonly kind: string;
  readonly team: CreatureTeam;
  stats: CreatureStats;
  baseStats: CreatureStats;
  statBonuses: StatBonusBuckets;
  readonly counters: CounterState;
  private regenState = createCreatureRegenState();
  private absorptionRecalculationDepth = 0;
  private absorptionPoolsDirty = false;
  private resourceReconstructionDepth = 1; // constructor is not a live capacity grant

  constructor(
    kind = "creature",
    init: CreatureInit = {},
    elements: readonly string[] = CREATURE_ELEMENTS,
    team: CreatureTeam = defaultCreatureTeam(kind),
  ) {
    this.id = globalThis.crypto?.randomUUID?.() ?? `creature-${gameClock.wallNow()}-${Math.random().toString(36).slice(2)}`;
    this.kind = kind;
    this.team = team;
    // Fresh player baselines only. Explicit template/save values still win;
    // generic creatures and enemies retain their authored/default balance.
    const initialStats = kind === "player" ? {
      ...init,
      maxMana: init.maxMana ?? 120,
      manaRegen: init.manaRegen ?? 2,
      attackDamage: init.attackDamage ?? 7,
    } : init;
    this.stats = createCreatureStats(initialStats, elements);
    this.baseStats = structuredClone(this.stats);
    this.statBonuses = createStatBonusBuckets(this.stats);
    this.counters = createCounterState();
    this.recalculateAllModifiedStats();
    this.recalculateStat("hpRegenIntervalSeconds");
    this.recalculateStat("manaRegenIntervalSeconds");
    for (const [element, stats] of Object.entries(this.stats.elements)) {
      if (stats.increasedControl !== 0) this.recalculateStat(`elements.${element}.control`);
      if (stats.increasedFlatDamage !== 0) this.recalculateStat(`elements.${element}.flatDamage`);
      if (element === "light" && this.stats.increasedShockEffect !== 0) this.recalculateStat("shockEffect");
    }
    this.resourceReconstructionDepth = 0;
  }

  /** Suppress capacity heals while reconstructing existing state; never use for live rewards. */
  withResourceReconstruction<T>(update: () => T): T {
    this.resourceReconstructionDepth++;
    try { return update(); } finally { this.resourceReconstructionDepth--; }
  }

  /** Backward-compatible numeric API: actual HP restored. It never short-circuits
   * a denied living offer before publishing its complete healing receipt. */
  gainHealth(amount: number, context: HealingContext = {}) {
    return this.gainHealthDetailed(amount, context)?.healing ?? 0;
  }

  gainHealthDetailed(amount: number, context: HealingContext = {}): HealingEvent | undefined {
    if (!this.isAlive() || !Number.isFinite(amount) || amount <= 0) return undefined;
    const origin = getHealingContext(this, context), reason = origin.reason ?? "generic";
    const offeredAtHp = this.stats.currentHp, offeredAtMaxHp = this.stats.maxHp;
    // Old/incomplete snapshots must not turn every valid heal into NaN.
    // Explicit numeric zero/negative modifiers and prevention remain meaningful.
    const healingPower = Number.isFinite(this.stats.healingPower) ? this.stats.healingPower : 0;
    const powered = amount * (1 + Math.max(0, healingPower) / 100);
    const received = modifyHealingByStacks(this, powered, "increase");
    notifyStackingEvent(this,"onReceiveHealing",{target:origin.source ?? this,lineage:origin.lineage,
      facts:{requestedHealing:amount,receivedHealing:received,effectiveHealing:received,hpBeforeHeal:offeredAtHp,maxHpAtHeal:offeredAtMaxHp},now:gameClock.wallNow()});
    const effective = modifyHealingByStacks(this, received, "absorb");
    if (!Number.isFinite(effective) || effective < 0) return undefined;
    // Capture final eligibility state AFTER pre-heal stack/modifier processing.
    // Even fully absorbed offers publish a zero-restoration immutable receipt.
    const before = this.stats.currentHp, maximum = this.stats.maxHp;
    const missing = Math.max(0, maximum - before);
    const permission = reason === "regen" ? this.stats.can_regenerate_health : this.stats.can_heal_by_spells;
    // Missing legacy permission means the default, not a prohibition. Keep 0.
    const healingAllowed = (permission ?? 1) > 0;
    const potentialOverheal = Math.max(0, effective - missing);
    const healing = healingAllowed ? Math.min(effective, missing) : 0;
    // A denied offer below full HP does not pretend it filled that missing HP.
    // Blocked offers never generate overheal, even when already at full HP.
    const overheal = healingAllowed ? potentialOverheal : 0;
    const suppressedHealing = healingAllowed ? 0 : Math.max(0, effective - overheal);
    if (healing > 0) { this.stats.currentHp = clamp(before + healing, 0, maximum); playGainHealthSound(healing); }
    const receipt: HealingEvent = { creature: this, source: origin.source ?? this, requested: amount, received, effective,
      healing, overheal, healingAllowed, suppressedHealing, potentialOverheal,
      hpBefore: before, hpAfter: this.stats.currentHp, maxHp: maximum,
      reason, sourceId: origin.sourceId, lineage: origin.lineage, now: gameClock.wallNow() };
    emitHealing(receipt);
    return receipt;
  }

  gainMana(amount: number, context: ManaGainContext = {}) {
    if (!this.isAlive() || !Number.isFinite(amount) || amount <= 0) return 0;
    const before = this.stats.currentMana, maximum = this.stats.maxMana;
    this.stats.currentMana = clamp(before + amount, 0, maximum);
    const after = this.stats.currentMana, gained = Math.max(0, after - before);
    if (gained > 0) playGainManaSound(gained);
    if(gained>0)emitCombatTelemetry({type:"resource",creature:this,key:"manaGained",amount:gained});
    const origin = getHealingContext(this);
    emitManaGain({creature:this,offered:amount,gained,overflow:Math.max(0,amount-gained),before,after,maximum,reason:context.reason ?? "nonRegen",sourceId:context.sourceId ?? origin.sourceId,lineage:context.lineage ?? origin.lineage});
    return gained;
  }

  gainShield(amount: number) {
    expireTemporaryShields(this);
    const before = this.stats.currentShield;
    this.stats.currentShield = clamp(before + Math.max(0, amount), 0, this.stats.maxShield);
    const gained = this.stats.currentShield - before;
    if (gained > 0) playGainResourceSound(gained, this.stats.maxShield);
    if(gained>0)emitCombatTelemetry({type:"resource",creature:this,key:"shieldGained",amount:gained});
    return gained;
  }

  gainSpellShields(amount: number) {
    const before = this.stats.currentSpellShields;
    this.stats.currentSpellShields = clamp(before + Math.max(0, amount), 0, this.stats.maxSpellShields);
    const gained = this.stats.currentSpellShields - before;
    if (gained > 0) playGainResourceSound(gained, this.stats.maxSpellShields);
    if(gained>0)emitCombatTelemetry({type:"resource",creature:this,key:"spellShieldsGained",amount:gained});
    return gained;
  }

  /** Force/store elemental power; returns only the amount accepted by capacity.
   * Damage absorption calls this for storage only; hit mitigation is calculated
   * independently in absorbLayer, so a full power bar does not cancel protection.
   */
  absorb(amount: number, element: CreatureElement) {
    const stat = this.getElement(element);
    const now = gameClock.wallNow();
    this.refreshElementAbsorptionPool(element);
    // Process elapsed active-game decay before accepting new power; paused time is excluded.
    decayElementAbsorbedPower(stat, now);
    return storeAbsorbedPower(stat, amount, now);
  }

  /** Spend stored power without treating consumption as a new absorption event.
   * The spell-cost layer refreshes natural decay before its atomic preflight. */
  consumeAbsorbedPower(amount: number, element: CreatureElement) {
    if (!Number.isFinite(amount) || amount < 0) return 0;
    const stat = this.getElement(element);
    if (!Number.isFinite(stat.currentAbsorbedPower) || stat.currentAbsorbedPower < amount) return 0;
    stat.currentAbsorbedPower = Math.max(0, stat.currentAbsorbedPower - amount);
    if (stat.currentAbsorbedPower === 0) {
      stat.absorbedPowerLastAbsorbedAt = 0;
      resetElementAbsorptionDecay(stat);
    }
    return amount;
  }

  /** Tick every element independently. Returns whether visible state changed. */
  decayAbsorbedPower(now = gameClock.wallNow()) {
    this.recalculateElementAbsorptionPools();
    let changed = false;
    for (const stat of Object.values(this.stats.elements)) {
      if (decayElementAbsorbedPower(stat, now)) changed = true;
    }
    return changed;
  }

  clearAbsorbedPower() {
    for (const stat of Object.values(this.stats.elements)) {
      stat.currentAbsorbedPower = 0;
      stat.absorbedPowerLastAbsorbedAt = 0;
      resetElementAbsorptionDecay(stat);
    }
  }

  loseHealth(amount: number, context: HpLossContext = {}) {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const before = this.stats.currentHp;
    this.stats.currentHp = clamp(before - Math.max(0, amount), 0, this.stats.maxHp);
    const lost = before - this.stats.currentHp;
    if(lost>0)emitCombatTelemetry({type:"resource",creature:this,key:"hpLost",amount:lost});
    if (lost > 0) {
      const origin = getHealingContext(this);
      emitHpLoss({creature:this,amount:lost,before,after:this.stats.currentHp,maximum:this.stats.maxHp,reason:context.reason ?? "effect",sourceId:context.sourceId ?? origin.sourceId,lineage:context.lineage ?? origin.lineage});
    }
    // Finalized death owns cleanup. A fatal hit may still be rescued before cleanup.
    if (lost >= this.stats.maxHp * 0.2) playHurtSound();
    return lost;
  }

  loseShield(amount: number, damage=false, context: Pick<HpLossContext,"sourceId"|"lineage"> = {}) {
    expireTemporaryShields(this);
    // Universal shield payments/damage retain temporary-first routing, but
    // currentShield stores durable points only. Commit before reactive events.
    const before = this.stats.currentShield, temporary = getTemporaryShieldTotal(this);
    const lost = Math.min(before + temporary, Math.max(0, Number.isFinite(amount) ? amount : 0));
    const durableLost = Math.max(0, lost - temporary);
    this.stats.currentShield = before - durableLost;
    const durableBroken = damage && before > 0 && durableLost >= before;
    trackTemporaryShieldConsumption(this, lost, damage);
    if(durableBroken)recordShieldEnd({creature:this,id:`${this.id}:universal`,type:"universal",reason:"damage",amount:durableLost});
    // Durable-only receipt after all shield writes. Temporary portions never count.
    if(durableLost>0)emitShieldPointsLost({creature:this,amount:durableLost,before,after:before-durableLost,
      reason:damage?"damage":"effect",sourceId:context.sourceId,lineage:context.lineage});
    return lost;
  }

  heal(amount: number) {
    return this.gainHealth(amount);
  }

  restoreMana(amount: number) {
    return this.gainMana(amount);
  }

  takeDamage(amount: number) {
    const damage = Math.max(0, amount * (1 - this.stats.durability / 100));
    return isInvulnerable(this) ? 0 : this.loseHealth(damage, {reason:"damage"});
  }

  consumeMana(amount: number) {
    const payment=spendManaDetailed(this,amount);
    return payment.consumed;
  }

  spendMana(amount: number) { return spendManaDetailed(this,amount).success; }

  isAlive() { return this.stats.currentHp > 0; }

  /**
   * Restore a run snapshot without reconstructing one-time modifiers. Newer
   * snapshots include baseStats/statBonuses; legacy snapshots fall back to the
   * saved final stats as their baseline so future changes remain incremental.
   */
  restoreSerializedState(snapshot: { stats: CreatureStats; baseStats?: CreatureStats; statBonuses?: StatBonusBuckets; stackingState?: StackingSnapshot }) {
    clearNativeSpellAction(this,false);clearSpellStatBuffs(this);
    clearTemporaryShields(this); clearElementalShields(this); resetStructuredCombat(this);
    this.withResourceReconstruction(()=>restoreStackingSnapshot(this,snapshot.stackingState));
    this.regenState = createCreatureRegenState();
    this.stats = structuredClone(snapshot.stats);
    this.baseStats = structuredClone(snapshot.baseStats ?? snapshot.stats);
    migrateLegacyAilmentStats(this.stats);
    migrateLegacyAilmentStats(this.baseStats);
    this.statBonuses = structuredClone(snapshot.statBonuses ?? createStatBonusBuckets(this.stats));
    migrateLegacyAilmentBonusBuckets(this.statBonuses);
    // Backfill old saves without replaying equipped relic modifiers.
    for (const stat of ["additionalTargetedSpellRange", "increasedTargetedSpellRange", "additionalDashCharges", "increasedDashRecoveryRate", "increasedDashDistance", "increasedDashSpeed", "increasedThermalShatterDamage", "increasedFrozenShatterDamage", "avoidAilmentChance", "avoidChillChance", "avoidFreezeChance", "avoidShockChance", "avoidBurnChance", "reducedAilmentEffect", "reducedChillEffect", "reducedFreezeEffect", "freezeImmune", "chillImmune", "projectiles_auto_aim", "projectiles_auto_aim_rotating_speed", "haste", "increasedHaste", "increasedProjectileSpellDamage", "increasedProjectileSpellSpeed", "projectileSpellHaste", "reducedProjectileSpellScatter", "additionalAoeSpellRadius", "increasedAoeSpellRadius", "increasedAoeSpellDamage", "aoeSpellHaste", "additionalAoeSpellHits", "increasedHealingSpellEffect", "increasedShieldingSpellEffect", "supportSpellHaste", "increasedSupportSpellDuration", "soulShardDropChance", "damage_taken_from_mana_before_life", "manaEfficiency", "reducedManaSpending", "reducedShockEffect", "increasedDotDuration", "increasedDotTickSpeed", "additionalSpellDamage", "increasedSpellDamage", "additionalSpellRange", "increasedSpellRange", "spellCooldownReductionSeconds", "reducedSpellCooldown", "additionalSpellProjectiles", "increasedSpellProjectiles"] as const) {
      this.stats[stat] ??= 0;
      this.baseStats[stat] ??= 0;
    }
    for (const [stat, value] of Object.entries({ hpRegenIntervalSeconds: 1, manaRegenIntervalSeconds: 1,
      increasedHpRegenInterval: 0, increasedManaRegenInterval: 0, healingPower: 0, can_regenerate_health: 1, can_heal_by_spells: 1, regen_when_full_health: 0, regen_mana_at_full_mana: 0 })) {
      if ((this.stats as unknown as Record<string, unknown>)[stat] === undefined) (this.stats as unknown as Record<string, unknown>)[stat] = value;
      if ((this.baseStats as unknown as Record<string, unknown>)[stat] === undefined) (this.baseStats as unknown as Record<string, unknown>)[stat] = value;
    }
    // Timed shields are not in clean snapshots. Bound restored durable points
    // independently; do not infer a missing historical temporary ledger.
    this.stats.maxShield = this.stats.maxHp * 5;
    this.stats.currentShield = clamp(this.stats.currentShield ?? 0, 0, this.stats.maxShield);
    // Backfill new decay fields and replace legacy HP-squared capacities on load.
    // One-time stat bonuses remain untouched; no relic is equipped a second time.
    for (const [element, values] of Object.entries(this.stats.elements)) {
      this.stats.elements[element] = createElementStats(this.stats, values, true);
    }
    for (const [element, values] of Object.entries(this.baseStats.elements)) {
      this.baseStats.elements[element] = createElementStats(this.baseStats, values, false);
    }
    // Cold state is transient, not serialized. Reconstruct rates from clean owned
    // buckets so copying/saving during Chill cannot bake its slowdown into a new room.
    if(snapshot.baseStats&&snapshot.statBonuses){this.recalculateStat("moveSpeed");this.recalculateStat("attackSpeed");}
  }

  /** Record an auto attack for achievements, relic conditions, and future counters. */
  /** Reset transient combat state before this creature is used in a new run. */
  resetForNewRun() {
    clearNativeSpellAction(this,false);clearSpellStatBuffs(this);
    resetDash(this);
    resetStackingRun(this);
    this.regenState = createCreatureRegenState();
    clearTemporaryShields(this); clearElementalShields(this); resetStructuredCombat(this);
    this.stats.currentHp = this.stats.maxHp;
    this.stats.currentMana = this.stats.maxMana;
    this.stats.currentShield = 0;
    this.stats.currentSpellShields = 0;
    // Pools store damage that has actually been absorbed, not starting resources.
    this.clearAbsorbedPower();
    this.resetRunCounters();
    this.resetRoomCounters();
  }

  recordAutoAttack(target?: Creature) {
    recordCounterAutoAttack(this.counters);
    emitCombatTelemetry({type:"counter",creature:this,key:"autoAttacks",amount:1});
    notifyStackingEvent(this,"onAutoAttack",{target});
    notifyFormulaResourcePulse(this,"onAutoAttack",target);
  }

  getCounter(key: string) {
    return getCounter(this.counters, key);
  }

  setCounter(key: string, value: number) { const before=this.counters.named[key]??0;const next=setNamedCounter(this.counters,key,value);if(next>before)emitCombatTelemetry({type:"counter",creature:this,key,amount:next-before});return next; }

  resetRoomCounters() { resetRoomCounters(this.counters); }
  resetRunCounters() { resetRunCounters(this.counters); }

  tick(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    advanceCreatureRegen(this, this.regenState, seconds * 1000);
    this.decayAbsorbedPower();
  }

  /** Apply a flat bonus or an Increased* percentage modifier and rebuild immediately. */
  ChangeStat(stat: string, amount: number) {
    const resolvedMode = getStatBonusMode(stat);
    ChangeStat(stat, amount, this.statBonuses);
    const targetStat = resolvedMode === "percent" ? getUnderlyingStat(stat) : stat;
    const result = this.recalculateStat(targetStat);

    // Keep the public Increased* modifier field synchronized for UI/debugging.
    if (resolvedMode === "percent" && getPathValue(this.stats as unknown as Record<string, unknown>, stat) !== undefined) {
      const baseIncrease = (stat.endsWith(".increasedFlatDamage") || stat.endsWith(".increasedControl") || stat === "increasedShockEffect" || stat === "increasedHpRegenInterval" || stat === "increasedManaRegenInterval") ? Number(getPathValue(this.baseStats as unknown as Record<string, unknown>, stat)) || 0 : 0;
      setPathValue(this.stats as unknown as Record<string, unknown>, stat, baseIncrease + (this.statBonuses.percent[targetStat] ?? 0));
    }
    return result;
  }

  changeStat(stat: string, amount: number) {
    return this.ChangeStat(stat, amount);
  }

  recalculateStat(stat: string) {
    const previousMaximumHp = this.stats.maxHp;
    const baseValue = getPathValue(this.baseStats as unknown as Record<string, unknown>, stat)
      ?? getPathValue(this.stats as unknown as Record<string, unknown>, stat)
      ?? 0;
    const elementalFlat = stat.match(/^elements\.([^.]+)\.flatDamage$/);
    const elementalControl = stat.match(/^elements\.([^.]+)\.control$/);
    const baseIncrease = elementalControl ? Number(this.baseStats.elements[elementalControl[1]]?.increasedControl) || 0
      : elementalFlat ? Number(this.baseStats.elements[elementalFlat[1]]?.increasedFlatDamage) || 0
      : stat === "shockEffect" ? 0
      : stat === "hpRegenIntervalSeconds" ? Number(this.baseStats.increasedHpRegenInterval) || 0
      : stat === "manaRegenIntervalSeconds" ? Number(this.baseStats.increasedManaRegenInterval) || 0 : 0;
    const unchilledValue = configureFinalStat(Number(baseValue), this.statBonuses, stat, baseIncrease);
    // A separate final-rate layer: no saved-stat snapshots, bonus-bucket drift or lost buffs.
    const finalValue = (stat === "moveSpeed" || stat === "attackSpeed") ? unchilledValue * getChillRateMultiplier(this) : unchilledValue;
    setPathValue(this.stats as unknown as Record<string, unknown>, stat, finalValue);

    if (stat === "maxHp") {
      this.stats.maxShield = this.stats.maxHp * 5;
      if (this.absorptionRecalculationDepth === 0) this.settleMaximumHpChange(previousMaximumHp);
      this.stats.currentShield = clamp(this.stats.currentShield, 0, this.stats.maxShield);
      this.recalculateElementAbsorptionPools();
    }
    if (stat === "maxSpellShields") {
      this.stats.maxSpellShields = Math.max(0, this.stats.maxSpellShields);
      this.stats.currentSpellShields = clamp(this.stats.currentSpellShields, 0, this.stats.maxSpellShields);
    }
    if (stat === "maxMana") {
      this.stats.currentMana = clamp(this.stats.currentMana, 0, this.stats.maxMana);
      this.recalculateElementAbsorptionPools();
    }
    if (stat.endsWith(".flatDamage") || stat === "attackDamage") this.syncDerivedAttackDamage();
    if (stat.endsWith(".resistance") || stat.endsWith(".flatDamage") || stat.endsWith(".bonusMaxAbsorbedPower") || stat.endsWith(".control") || stat.endsWith(".controlAbsorptionCapacityPerPoint")) this.recalculateElementAbsorptionPools();
    return finalValue;
  }

  refreshElementAbsorptionPool(element: CreatureElement) {
    const value = this.getElement(element);
    value.maxAbsorbedPower = calculateElementMaxAbsorbedPower(this.stats.maxHp, this.stats.maxMana, value.flatDamage, value.resistance, value.bonusMaxAbsorbedPower, value.control, value.controlAbsorptionCapacityPerPoint);
    value.currentAbsorbedPower = clamp(value.currentAbsorbedPower, 0, value.maxAbsorbedPower);
    if (value.currentAbsorbedPower === 0) resetElementAbsorptionDecay(value);
    return value;
  }

  /** Dynamic effects may remove/reapply modifiers while reading a clean source.
   * Do not clamp stored power against a temporary, half-updated capacity.
   */
  withDeferredAbsorptionRecalculation<T>(update: () => T): T {
    const previousMaximumHp = this.stats.maxHp;
    this.absorptionRecalculationDepth += 1;
    try { return update(); }
    finally {
      this.absorptionRecalculationDepth -= 1;
      if (this.absorptionRecalculationDepth === 0) this.settleMaximumHpChange(previousMaximumHp);
      if (this.absorptionRecalculationDepth === 0 && this.absorptionPoolsDirty) {
        this.absorptionPoolsDirty = false;
        this.recalculateElementAbsorptionPools();
      }
    }
  }

  private settleMaximumHpChange(previous: number) {
    // Capacity clamps are assignments, never damage or HP-loss events.
    this.stats.currentHp = clamp(this.stats.currentHp, 0, this.stats.maxHp);
    const delta = this.stats.maxHp - previous;
    if (delta > 0 && !this.resourceReconstructionDepth && this.isAlive())
      this.gainHealth(delta, {reason:"maxHp",source:this,sourceId:"maximum-hp-increase"});
  }

  private recalculateElementAbsorptionPools() {
    if (this.absorptionRecalculationDepth > 0) {
      this.absorptionPoolsDirty = true;
      return;
    }
    for (const element of Object.keys(this.stats.elements)) this.refreshElementAbsorptionPool(element);
  }

  private recalculateAllModifiedStats() {
    for (const stat of Object.keys(this.statBonuses.flat)) this.recalculateStat(stat);
    for (const stat of Object.keys(this.statBonuses.percent)) this.recalculateStat(stat);
    this.syncDerivedAttackDamage();
  }

  /** Attack Damage shown to combat/UI includes the base physical attack damage plus elemental flat damage bonuses. */
  getTotalAttackDamage() {
    // Attack Damage is the creature's physical base attack damage plus every
    // positive elemental flat-damage bonus, including physical flat damage.
    return Math.max(0, this.stats.attackDamage) + Object.values(this.stats.elements)
      .reduce((sum, element) => sum + Math.max(0, Number(element.flatDamage) || 0), 0);
  }

  private syncDerivedAttackDamage() {
    // attackDamage itself remains the creature's physical/base attack stat;
    // getTotalAttackDamage() exposes the combined value without double-counting projectile components.
  }

  getElement(element: string): ElementStats {
    if (!this.stats.elements[element]) {
      this.stats.elements[element] = createElementStats(this.stats, {}, false);
      this.baseStats.elements[element] = createElementStats(this.baseStats, {}, false);
    }
    return this.stats.elements[element];
  }
}

function getPathValue(root: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => {
    if (!value || typeof value !== "object") return undefined;
    return (value as Record<string, unknown>)[key];
  }, root);
}

function setPathValue(root: Record<string, unknown>, path: string, value: number) {
  const keys = path.split(".");
  let cursor: Record<string, unknown> = root;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    const next = cursor[key];
    if (!next || typeof next !== "object") cursor[key] = {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function calculateElementMaxAbsorbedPower(
  maxHp: number,
  maxMana: number,
  elementPower: number,
  resistance: number,
  bonusMaxAbsorbedPower = 0,
  control = 0,
  controlAbsorptionCapacityPerPoint = DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT,
) {
  return Math.max(0, maxHp * 10 + maxMana * 3 + elementPower * 7 + resistance * 4 + bonusMaxAbsorbedPower + getControlAbsorptionCapacityBonus(control, controlAbsorptionCapacityPerPoint));
}

function createElementStats(base: Pick<CreatureStats, "maxHp" | "maxMana"> & Partial<CreatureStats>, overrides: Partial<ElementStats> = {}, controlIsFinal = false): ElementStats {
  const resistance = overrides.resistance ?? 0;
  const bonus = overrides.bonusMaxAbsorbedPower ?? 0;
  const elementPower = overrides.flatDamage ?? 0;
  const control = overrides.control ?? 0;
  const controlAbsorptionCapacityPerPoint = overrides.controlAbsorptionCapacityPerPoint ?? DEFAULT_CONTROL_ABSORPTION_CAPACITY_PER_POINT;
  const controlSpellDamagePercentPerPoint = overrides.controlSpellDamagePercentPerPoint ?? DEFAULT_CONTROL_SPELL_DAMAGE_PERCENT_PER_POINT;
  // Capacity uses final Control on restored live stats, base Control plus its
  // configured base increase on new/base stats; never multiply a saved final twice.
  // A supplied maxAbsorbedPower is intentionally ignored so the formula cannot drift.
  const maxAbsorbedPower = calculateElementMaxAbsorbedPower(
    base.maxHp,
    base.maxMana,
    elementPower,
    resistance,
    bonus,
    controlIsFinal ? control : control * (1 + (overrides.increasedControl ?? 0) / 100),
    controlAbsorptionCapacityPerPoint,
  );
  const stats: ElementStats = {
    resistance,
    control,
    controlAbsorptionCapacityPerPoint,
    controlSpellDamagePercentPerPoint,
    flatDamage: elementPower,
    increasedFlatDamage: overrides.increasedFlatDamage ?? 0,
    bonusSpellDamage: overrides.bonusSpellDamage ?? 0,
    attackSpeedCooldownConversion: overrides.attackSpeedCooldownConversion ?? 0,
    conductivity: overrides.conductivity ?? 0,
    frozenConductorReturn: overrides.frozenConductorReturn ?? 0,
    currentElementShield: 0, // live pool is always rebuilt by elementalShields, never persisted
    reduceFlatDamage: overrides.reduceFlatDamage ?? 0,
    reducePercentDamage: overrides.reducePercentDamage ?? 0,
    currentAbsorbedPower: clamp(overrides.currentAbsorbedPower ?? 0, 0, maxAbsorbedPower),
    maxAbsorbedPower,
    bonusMaxAbsorbedPower: bonus,
    absorbPercent: overrides.absorbPercent ?? 0,
    absorbFlat: overrides.absorbFlat ?? 0,
    increasedResistance: overrides.increasedResistance ?? 0,
    increasedControl: overrides.increasedControl ?? 0,
    absorbedPowerDecayPercent: overrides.absorbedPowerDecayPercent ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayPercent,
    absorbedPowerDecayFlat: overrides.absorbedPowerDecayFlat ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayFlat,
    absorbedPowerDecayBaseLevel: overrides.absorbedPowerDecayBaseLevel ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayBaseLevel,
    absorbedPowerDecayLevel: overrides.absorbedPowerDecayLevel ?? overrides.absorbedPowerDecayBaseLevel ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayBaseLevel,
    absorbedPowerDecayLevelIncreasePerSecond: overrides.absorbedPowerDecayLevelIncreasePerSecond ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayLevelIncreasePerSecond,
    absorbedPowerDecayIntervalSeconds: overrides.absorbedPowerDecayIntervalSeconds ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayIntervalSeconds,
    absorbedPowerDecayDelaySeconds: overrides.absorbedPowerDecayDelaySeconds ?? DEFAULT_ABSORBED_POWER_SETTINGS.absorbedPowerDecayDelaySeconds,
    absorbedPowerLastAbsorbedAt: overrides.absorbedPowerLastAbsorbedAt ?? 0,
    absorbedPowerLastDecayAt: overrides.absorbedPowerLastDecayAt ?? ((overrides.currentAbsorbedPower ?? 0) > 0 ? gameClock.wallNow() : 0),
  };
  return stats;
}

export function createCreatureStats(init: CreatureInit = {}, elements: readonly string[] = CREATURE_ELEMENTS): CreatureStats {
  init = structuredClone(init);
  migrateLegacyAilmentStats(init);
  const maxHp = init.maxHp ?? 100;
  const maxMana = init.maxMana ?? 80;
  const stats: CreatureStats = {
    currentHp: clamp(init.currentHp ?? maxHp, 0, maxHp),
    maxHp,
    hpRegen: init.hpRegen ?? 1,
    hpRegenIntervalSeconds: init.hpRegenIntervalSeconds ?? 1,
    manaRegenIntervalSeconds: init.manaRegenIntervalSeconds ?? 1,
    increasedHpRegenInterval: init.increasedHpRegenInterval ?? 0,
    increasedManaRegenInterval: init.increasedManaRegenInterval ?? 0,
    can_regenerate_health: init.can_regenerate_health ?? 1,
    can_heal_by_spells: init.can_heal_by_spells ?? 1,
    regen_when_full_health: init.regen_when_full_health ?? 0,
    regen_mana_at_full_mana: init.regen_mana_at_full_mana ?? 0,
    currentMana: clamp(init.currentMana ?? maxMana, 0, maxMana),
    maxMana,
    currentShield: clamp(init.currentShield ?? 0, 0, maxHp * 5),
    maxShield: maxHp * 5,
    currentSpellShields: clamp(init.currentSpellShields ?? 0, 0, init.maxSpellShields ?? 10),
    maxSpellShields: init.maxSpellShields ?? 10,
    manaRegen: init.manaRegen ?? 1,
    damage_taken_from_mana_before_life: init.damage_taken_from_mana_before_life ?? 0,
    manaEfficiency: init.manaEfficiency ?? 0,
    reducedManaSpending: init.reducedManaSpending ?? 0,
    increasedThermalShatterDamage: init.increasedThermalShatterDamage ?? 0,
    increasedFrozenShatterDamage: init.increasedFrozenShatterDamage ?? 0,
    increasedDotDuration: init.increasedDotDuration ?? 0,
    increasedDotTickSpeed: init.increasedDotTickSpeed ?? 0,
    burnChance: init.burnChance ?? 0,
    burnDurationSeconds: init.burnDurationSeconds ?? 4,
    burnTickIntervalSeconds: init.burnTickIntervalSeconds ?? 0.25,
    burnDamagePercent: init.burnDamagePercent ?? 25,
    increasedBurnDuration: init.increasedBurnDuration ?? 0,
    increasedBurnTickSpeed: init.increasedBurnTickSpeed ?? 0,
    increasedBurnDamage: init.increasedBurnDamage ?? 0,
    instantBurnDamagePercent: init.instantBurnDamagePercent ?? 0,
    burnSpreadChance: init.burnSpreadChance ?? 0,
    bleedChance: init.bleedChance ?? 0,
    bleedDurationSeconds: init.bleedDurationSeconds ?? 4,
    bleedTickIntervalSeconds: init.bleedTickIntervalSeconds ?? 0.5,
    bleedDamagePercent: init.bleedDamagePercent ?? 25,
    chillChance: init.chillChance ?? 0,
    chillEffect: init.chillEffect ?? 15,
    additionalChillEffect: init.additionalChillEffect ?? 0,
    increasedChillEffectiveness: init.increasedChillEffectiveness ?? 0,
    chillDurationSeconds: init.chillDurationSeconds ?? 3,
    increasedChillDuration: init.increasedChillDuration ?? 0,
    freezeChance: init.freezeChance ?? 0,
    freezeDurationSeconds: init.freezeDurationSeconds ?? 2,
    increasedFreezeDuration: init.increasedFreezeDuration ?? 0,
    shockChance: init.shockChance ?? 0,
    shockEffect: init.shockEffect ?? 10,
    increasedShockEffect: init.increasedShockEffect ?? 0,
    shockDurationSeconds: init.shockDurationSeconds ?? 3,
    avoidAilmentChance: init.avoidAilmentChance ?? 0,
    avoidChillChance: init.avoidChillChance ?? 0,
    avoidFreezeChance: init.avoidFreezeChance ?? 0,
    avoidShockChance: init.avoidShockChance ?? 0,
    avoidBurnChance: init.avoidBurnChance ?? 0,
    reducedAilmentEffect: init.reducedAilmentEffect ?? 0,
    reducedChillEffect: init.reducedChillEffect ?? 0,
    reducedFreezeEffect: init.reducedFreezeEffect ?? 0,
    freezeImmune: init.freezeImmune ?? 0,
    chillImmune: init.chillImmune ?? 0,
    reducedShockEffect: init.reducedShockEffect ?? 0,
    attackSpeed: init.attackSpeed ?? 1,
    haste: init.haste ?? 0,
    additionalTargetedSpellRange: init.additionalTargetedSpellRange ?? 0,
    increasedTargetedSpellRange: init.increasedTargetedSpellRange ?? 0,
    additionalDashCharges: init.additionalDashCharges ?? 0,
    increasedDashRecoveryRate: init.increasedDashRecoveryRate ?? 0,
    increasedDashDistance: init.increasedDashDistance ?? 0,
    increasedDashSpeed: init.increasedDashSpeed ?? 0,

    increasedProjectileSpellDamage: init.increasedProjectileSpellDamage ?? 0,
    increasedProjectileSpellSpeed: init.increasedProjectileSpellSpeed ?? 0,
    projectileSpellHaste: init.projectileSpellHaste ?? 0,
    reducedProjectileSpellScatter: init.reducedProjectileSpellScatter ?? 0,
    projectiles_auto_aim: init.projectiles_auto_aim ?? 0,
    projectiles_auto_aim_rotating_speed: init.projectiles_auto_aim_rotating_speed ?? 0,
    additionalAoeSpellRadius: init.additionalAoeSpellRadius ?? 0,
    increasedAoeSpellRadius: init.increasedAoeSpellRadius ?? 0,
    increasedAoeSpellDamage: init.increasedAoeSpellDamage ?? 0,
    aoeSpellHaste: init.aoeSpellHaste ?? 0,
    additionalAoeSpellHits: init.additionalAoeSpellHits ?? 0,
    increasedHealingSpellEffect: init.increasedHealingSpellEffect ?? 0,
    increasedShieldingSpellEffect: init.increasedShieldingSpellEffect ?? 0,
    supportSpellHaste: init.supportSpellHaste ?? 0,
    increasedSupportSpellDuration: init.increasedSupportSpellDuration ?? 0,
    additionalSpellDamage: init.additionalSpellDamage ?? 0,
    increasedSpellDamage: init.increasedSpellDamage ?? 0,
    additionalSpellRange: init.additionalSpellRange ?? 0,
    increasedSpellRange: init.increasedSpellRange ?? 0,
    spellCooldownReductionSeconds: init.spellCooldownReductionSeconds ?? 0,
    reducedSpellCooldown: init.reducedSpellCooldown ?? 0,
    additionalSpellProjectiles: init.additionalSpellProjectiles ?? 0,
    increasedSpellProjectiles: init.increasedSpellProjectiles ?? 0,
    moveSpeed: init.moveSpeed ?? 4,
    attackDamage: init.attackDamage ?? 5,
    dodgeChance: init.dodgeChance ?? 0,
    blockChance: init.blockChance ?? 0,
    durability: init.durability ?? 0,
    omnivamp: init.omnivamp ?? 0,
    soulShardDropChance: init.soulShardDropChance ?? 0,
    lifesteal: init.lifesteal ?? 0,
    healingPower: init.healingPower ?? 0,
    increasedMaxHp: init.increasedMaxHp ?? 0,
    increasedMaxMana: init.increasedMaxMana ?? 0,
    increasedHpRegen: init.increasedHpRegen ?? 0,
    increasedManaRegen: init.increasedManaRegen ?? 0,
    increasedAttackSpeed: init.increasedAttackSpeed ?? 0,
    increasedMoveSpeed: init.increasedMoveSpeed ?? 0,
    increasedHaste: init.increasedHaste ?? 0,
    elements: {},
  };

  const overrides = init.elements ?? {};
  for (const element of elements) {
    stats.elements[element] = createElementStats(stats, overrides[element], false);
  }
  return stats;
}

export function formatCreatureStat(value: number, percent = false) {
  return `${Number.isInteger(value) ? value : value.toFixed(2)}${percent ? "%" : ""}`;
}

function defaultCreatureTeam(kind: string): CreatureTeam {
  return kind === "enemy" || kind === "monster" ? "enemies" : "allies";
}
