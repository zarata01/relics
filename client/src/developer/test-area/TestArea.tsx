import {useProjectileProjection} from "@/hooks/useProjectileProjection";
import {CombatHudPulse} from "@/components/CombatHudPulse";
import {flushDeferredPersistence} from "@/lib/deferredPersistence";
import {publishCombatFrame} from "@/lib/combatFramePresentation";
import {requestActionInterruption} from "@/lib/actionControl";
import {clearSpellStatBuffs} from "@/lib/spellStatBuffs";
import {SpellActionHud} from "@/components/SpellActionHud";
import {tryStartDash, subscribeDashStarted} from "@/lib/dashSystem";
import {DashHud} from "@/components/DashHud";
import {beginSpellAchievementBatch} from "@/lib/spellLoadout";
import {requestResourceParticles} from "@/lib/combatParticleRequests";
import {bindSpatialCombat,advanceSpatialSkill,isSpatialBusy,clearSpatialSkill} from "@/lib/spatialSkills";
import {SpatialSkillLayer} from "@/components/SpatialSkillLayer";
import {monsterProjectileSpeedMultiplier} from "@/lib/monsterBalance";
import { CombatParticleLayer } from "@/components/CombatParticleLayer";
import { CombatOptions } from "@/components/CombatOptions";
import { PeriodicAuraLayer } from "@/components/PeriodicAuraLayer";
import { resetStructuredCombat } from "@/lib/structuredRelics";
import { Link } from "wouter";
import { testActorNode, testActorCandidates, testActorContacts, type TestCombatActor } from "@/lib/testCombatActors";
import { ProjectileWake } from "@/components/ProjectileWake";
import { TestAreaSkillList, testAreaSkillIds } from "./TestAreaSkillList";
import { createTestAreaPlayer } from "./testAreaPlayer";
import { getTemporaryShieldTotal } from "@/lib/temporaryShields";
import { useGamePause } from "@/hooks/useGamePause";
import { GamePauseControls } from "@/components/GamePauseControls";
import {createProjectileMotion,stepProjectileMotion,projectileAutoAimEnabled,projectileTargetTrackingEnabled,type ProjectileMotion} from "@/lib/projectileHoming";
import { gameClock } from "@/lib/gameClock";
import { advanceStackingTime, beginStackingRoom } from "@/lib/relicStacking";
import { stepEnemyMovement, enemyMovementSpeed } from "@/lib/enemyMovement";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { subscribeHealing, getSpellHealingFeedback } from "@/lib/healingEvents";
import { subscribeManaSpent, getManaCost } from "@/lib/manaSpending";
import { getCreaturePortraitRect, getPortraitWorldBounds, segmentPortraitHit } from "@/lib/creatureHitbox";
import { CombatCreaturePortrait } from "@/components/CombatCreaturePortrait";
import { CombatImpactVisual, type CombatImpact } from "@/components/CombatImpactVisual";
import { createCombatImpact, appendCombatImpact } from "@/lib/damageFeedback";
import { DAMAGE_FEEDBACK_LIFETIME_MS } from "@/lib/damageFeedback";
import { CombatStatusLayer } from "@/components/CombatStatusLayer";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject, type MouseEvent } from "react";
import { ArrowLeft, ArrowRight, Circle, Droplets, Footprints, Flame, Gauge, Gem, Heart, HeartPulse, Shield, ShieldCheck, Snowflake, Sparkles, Sun, Swords, Wind, X, Zap, Skull, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Creature, CREATURE_ELEMENTS, formatCreatureStat } from "@/lib/creature";
import { createMonsterFromEncounter } from "@/lib/worlds";
import type { MonsterEncounterSpec } from "@/lib/worlds/types";
import { CreatureResourceBars } from "@/components/CreatureResourceBars";

import { ReturningProjectileVisual } from "@/components/ReturningProjectileVisual";
import { RelicSpellDeliveryVisual } from "@/components/RelicSpellDeliveryVisual";
import { getTotalBonusFlatDamage } from "@/lib/spellSystem";
import { rotateSpellAim } from "@/lib/spellVolley";
import { OwnedRelicTooltip } from "@/components/OwnedRelicTooltip";
import { SpellEffectLayer } from "@/components/SpellEffectLayer";
import { RelicProcVisual } from "@/components/RelicProcVisual";
import { enqueueSpellProgram, advanceSpellPrograms, clearSpellPrograms, clipSpellLine } from "@/lib/spellPrograms";
import { updateRelicSpells, reduceRelicSpellCooldowns } from "@/lib/relicSpellSystem";
import { AbsorbedPowerBars } from "@/components/AbsorbedPowerBars";
import { startCreatureAbsorptionDecay } from "@/lib/absorbedPowerSystem";
import { canPerformDeliberateAction, isFrozen, pruneColdEffects } from "@/lib/coldEffects";
import { AutoAttackProjectile, canProjectileHit, consumeProjectilePierce, createAutoAttackProjectile, projectileElementClass, getAutoAttackCooldownMs } from "@/lib/autoAttackProjectile";
import { elementalHitAutoAttackCooldownReductionPercent } from "@/lib/elementalHit";
import { processCreatureDeath } from "@/lib/creatureDeath";
import { resolveCreatureHit } from "@/lib/damage/resolveHit";
import { applyAutoAttackLifesteal } from "@/lib/damage/lifesteal";
import damageConfig from "@/config/damage.json";
import { startCreatureRegen } from "@/lib/creatureRegenSystem";
import { reduceSkillCooldowns, type ReduceCooldownResult } from "@/lib/relicEffects/reduceCooldown";
import { isReduceCooldownAction, subscribeRelicActionResults } from "@/lib/relicEffects/actionEvents";
import { getBaseSpellCooldown, castSpell, getSpellCooldown, type SpellId } from "@/lib/casting";
import spellDefinitions from "@/config/spells/index";
import { PLACEHOLDER_RELICS, ALL_RELICS, CURSES } from "@/lib/relics";
import { deleteRelic, equipRelic, upgradeRelic, triggerRelicEffects, updateConditionalRelicEffects, updateTimedPeriodicRelicEffects, updatePeriodicResourceActions, updatePeriodicRelicEffects, type ActiveRelicState } from "@/lib/relicEffects/runtime";
import { CONDITIONAL_STAT_INTERVAL_MS } from "@/lib/relicEffects/periodic";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";

type TestAction =
  | "enemy-auto" | "enemy-spell" | "enemy-shield" | "enemy-heal" | "enemy-mana"
  | "player-auto" | "player-spell" | "player-shield" | "player-heal" | "player-mana";

const TESTS: Array<{ id: TestAction; label: string; side: "enemy" | "player"; tone: string; icon: typeof Skull }> = [
  { id: "enemy-auto", label: "Auto Attack", side: "enemy", tone: "enemy-attack", icon: Skull },
  { id: "enemy-spell", label: "Elemental Hit", side: "enemy", tone: "enemy-spell", icon: WandSparkles },
  { id: "enemy-shield", label: "+100 Shield", side: "enemy", tone: "enemy-shield", icon: Shield },
  { id: "enemy-heal", label: "Heal +50", side: "enemy", tone: "enemy-heal", icon: Heart },
  { id: "enemy-mana", label: "Mana +50", side: "enemy", tone: "enemy-mana", icon: Droplets },
  { id: "player-auto", label: "Auto Attack", side: "player", tone: "player-attack", icon: Swords },
  { id: "player-spell", label: "Elemental Hit", side: "player", tone: "player-spell", icon: WandSparkles },
  { id: "player-shield", label: "+100 Shield", side: "player", tone: "player-shield", icon: Shield },
  { id: "player-heal", label: "Heal +50", side: "player", tone: "player-heal", icon: Heart },
  { id: "player-mana", label: "Mana +50", side: "player", tone: "player-mana", icon: Droplets },
];

const baseStatRows = (creature: Creature) => [
  ["Current HP", `${formatCreatureStat(creature.stats.currentHp)} / ${formatCreatureStat(creature.stats.maxHp)}`, Heart, "hp"],
  ["HP Regen", `${formatCreatureStat(creature.stats.hpRegen)} /s`, Sparkles, "hp"],
  ["HP Regen Interval", `${formatCreatureStat(creature.stats.hpRegenIntervalSeconds)} s`, Sparkles, "hp"],
  ["Spell / External Healing", `${creature.stats.can_heal_by_spells > 0 ? "Allowed" : "Blocked"} (${formatCreatureStat(creature.stats.can_heal_by_spells)})`, Heart, "hp"],
  ["Regen at Full HP", `${creature.stats.regen_when_full_health > 0 ? "Allowed" : "Skipped"} (${formatCreatureStat(creature.stats.regen_when_full_health)})`, Heart, "hp"],
  ["Current Mana", `${formatCreatureStat(creature.stats.currentMana)} / ${formatCreatureStat(creature.stats.maxMana)}`, Droplets, "mana"],
  ["Shield Points (no decay)", `${formatCreatureStat(creature.stats.currentShield)} / ${formatCreatureStat(creature.stats.maxShield)}`, Shield, "shield"],
  ["Temporary Shield (timed)", formatCreatureStat(getTemporaryShieldTotal(creature)), Shield, "shield"],
  ["Regen at Full Mana", creature.stats.regen_mana_at_full_mana > 0 ? "Allowed" : "Skipped", Droplets, "mana"],
  ["Spell Shields", `${formatCreatureStat(creature.stats.currentSpellShields)} / ${formatCreatureStat(creature.stats.maxSpellShields)}`, ShieldCheck, "spell-shield"],
  ["Mana Before Life", formatCreatureStat(creature.stats.damage_taken_from_mana_before_life,true), Droplets, "mana"],
  ["Mana Efficiency", formatCreatureStat(creature.stats.manaEfficiency,true), Droplets, "mana"],
  ["Reduced Mana Spending", formatCreatureStat(creature.stats.reducedManaSpending,true), Droplets, "mana"],
  ["Mana Regen", `${formatCreatureStat(creature.stats.manaRegen)} /s`, Droplets, "mana"],
  ["Mana Regen Interval", `${formatCreatureStat(creature.stats.manaRegenIntervalSeconds)} s`, Droplets, "mana"],
  ["Attack Speed", formatCreatureStat(creature.stats.attackSpeed), Gauge, "attack-speed"],
  ["Haste", formatCreatureStat(creature.stats.haste), Zap, "haste"],
  ["Projectile Spell Damage", formatCreatureStat(creature.stats.increasedProjectileSpellDamage, true), Wind, "spell-damage"],
  ["Projectile Spell Speed", formatCreatureStat(creature.stats.increasedProjectileSpellSpeed, true), Wind, "spell-damage"],
  ["Projectile Spell Haste", formatCreatureStat(creature.stats.projectileSpellHaste), Zap, "spell-damage"],
  ["Reduced Projectile Scatter", formatCreatureStat(creature.stats.reducedProjectileSpellScatter, true), Wind, "spell-damage"],
  ["Additional Area Radius", `${formatCreatureStat(creature.stats.additionalAoeSpellRadius)} m`, Circle, "spell-damage"],
  ["Increased Area Radius", formatCreatureStat(creature.stats.increasedAoeSpellRadius, true), Circle, "spell-damage"],
  ["Area Spell Damage", formatCreatureStat(creature.stats.increasedAoeSpellDamage, true), Circle, "spell-damage"],
  ["Area Spell Haste", formatCreatureStat(creature.stats.aoeSpellHaste), Zap, "spell-damage"],
  ["Additional Area Hits", formatCreatureStat(creature.stats.additionalAoeSpellHits), Circle, "spell-damage"],
  ["Healing Spell Effect", formatCreatureStat(creature.stats.increasedHealingSpellEffect, true), Heart, "spell-damage"],
  ["Shielding Spell Effect", formatCreatureStat(creature.stats.increasedShieldingSpellEffect, true), Shield, "spell-damage"],
  ["Healing / Shielding Spell Haste", formatCreatureStat(creature.stats.supportSpellHaste), Heart, "spell-damage"],
  ["Support Spell Duration", formatCreatureStat(creature.stats.increasedSupportSpellDuration, true), Heart, "spell-damage"],
  ["Additional Spell Damage", formatCreatureStat(creature.stats.additionalSpellDamage), WandSparkles, "spell-damage"],
  ["Reduced Shock Effect on You", formatCreatureStat(creature.stats.reducedShockEffect, true), ShieldCheck, "shock-reduction"],
  ["Shock Chance", formatCreatureStat(creature.stats.shockChance, true), Zap, "shock-chance"],
  ["Shock Effect", formatCreatureStat(creature.stats.shockEffect, true), Zap, "shock-effect"],
  ["Increased Shock Effect", formatCreatureStat(creature.stats.increasedShockEffect, true), Zap, "shock-effect"],
  ["Shock Duration (s)", formatCreatureStat(creature.stats.shockDurationSeconds), Gauge, "shock-duration"],
  ["Burn Chance", formatCreatureStat(creature.stats.burnChance, true), Sparkles, "ignite-chance"],
  ["Increased Spell Damage", formatCreatureStat(creature.stats.increasedSpellDamage, true), WandSparkles, "spell-damage"],
  ["Additional Spell Range (m)", formatCreatureStat(creature.stats.additionalSpellRange), Circle, "spell-range"],
  ["Increased Spell Range", formatCreatureStat(creature.stats.increasedSpellRange, true), Circle, "spell-range"],
  ["Spell Cooldown Reduction (s)", formatCreatureStat(creature.stats.spellCooldownReductionSeconds), Zap, "haste"],
  ["Reduced Spell Cooldown", formatCreatureStat(creature.stats.reducedSpellCooldown, true), Zap, "haste"],
  ["Additional Spell Projectiles", formatCreatureStat(creature.stats.additionalSpellProjectiles), Wind, "projectiles"],
  ["Increased Spell Projectiles", formatCreatureStat(creature.stats.increasedSpellProjectiles, true), Wind, "projectiles"],
  ["Move Speed", formatCreatureStat(creature.stats.moveSpeed), Footprints, "move-speed"],
  ["Total Bonus Flat Damage", formatCreatureStat(getTotalBonusFlatDamage(creature)), Swords, "attack"],
  ["Attack Damage", formatCreatureStat(creature.getTotalAttackDamage()), Swords, "attack"],
  ["Dodge Chance", formatCreatureStat(creature.stats.dodgeChance, true), Wind, "dodge"],
  ["Block Chance", formatCreatureStat(creature.stats.blockChance, true), ShieldCheck, "block"],
  ["Durability", formatCreatureStat(creature.stats.durability, true), Shield, "durability"],
  ["Omnivamp", formatCreatureStat(creature.stats.omnivamp, true), HeartPulse, "omnivamp"],
  ["Extra Soul-Shard Chance", formatCreatureStat(creature.stats.soulShardDropChance, true), Sparkles, "soul-shards"],
  ["Lifesteal", formatCreatureStat(creature.stats.lifesteal, true), Heart, "lifesteal"],
] as const;

const ELEMENT_META: Record<string, { label: string; icon: typeof Flame; className: string }> = {
  physical: { label: "Physical", icon: Circle, className: "element-physical" },
  fire: { label: "Fire", icon: Flame, className: "element-fire" },
  cold: { label: "Cold", icon: Snowflake, className: "element-cold" },
  light: { label: "Light", icon: Sun, className: "element-light" },
};

const elementRows = (stat: ReturnType<Creature["getElement"]>) => [
  ["Resistance", formatCreatureStat(stat.resistance, true), ShieldCheck, "resistance"],
  ["Control", formatCreatureStat(stat.control, true), Sparkles, "control"],
  ["Capacity / Control", formatCreatureStat(stat.controlAbsorptionCapacityPerPoint), Sparkles, "control-capacity-rate"],
  ["Spell Damage / Control", `${stat.controlSpellDamagePercentPerPoint}%`, WandSparkles, "control-spell-rate"],
  ["Flat Damage", formatCreatureStat(stat.flatDamage), Swords, "flat-damage"],
  ["Increased Flat Damage", formatCreatureStat(stat.increasedFlatDamage, true), Swords, "increased-flat-damage"],
  ["Bonus Spell Damage", formatCreatureStat(stat.bonusSpellDamage), WandSparkles, "bonus-spell-damage"],
  ["Elemental Barrier", formatCreatureStat(stat.currentElementShield), Shield, "elemental-barrier"],
  ["Reduce Flat Damage", formatCreatureStat(stat.reduceFlatDamage), Shield, "reduce-flat"],
  ["Reduce % Damage", formatCreatureStat(stat.reducePercentDamage, true), ShieldCheck, "reduce-percent"],
  ["Absorbed Power", `${formatCreatureStat(stat.currentAbsorbedPower)} / ${formatCreatureStat(stat.maxAbsorbedPower)}`, Gem, "absorbed"],
  ["Bonus Max Absorbed", formatCreatureStat(stat.bonusMaxAbsorbedPower), Gem, "bonus-absorbed"],
  ["Absorb %", formatCreatureStat(stat.absorbPercent, true), Sparkles, "absorb-percent"],
  ["Absorb Flat", formatCreatureStat(stat.absorbFlat), Gem, "absorb-flat"],
  ["Decay Percent", formatCreatureStat(stat.absorbedPowerDecayPercent, true), Sparkles, "absorbed"],
  ["Decay Flat", formatCreatureStat(stat.absorbedPowerDecayFlat), Gem, "absorbed"],
  ["Decay Multiplier", `×${formatCreatureStat(stat.absorbedPowerDecayLevel)}`, Gauge, "absorbed"],
  ["Decay Level / Second", `+${formatCreatureStat(stat.absorbedPowerDecayLevelIncreasePerSecond * 100)}%`, Gauge, "absorbed"],
] as const;

export function StatsPanel({ side, title, creature, onClose }: { side: "left" | "right"; title: string; creature: Creature; onClose: () => void }) {
  // Live mutable stats cannot depend on movement causing parent renders.
  const [,refreshStats]=useState(0);
  useEffect(()=>{const timer=gameClock.setInterval(()=>refreshStats(n=>n+1),120);return()=>gameClock.clearInterval(timer);},[]);
  const [elementIndex, setElementIndex] = useState(0);
  const currentElement = CREATURE_ELEMENTS[elementIndex] ?? CREATURE_ELEMENTS[0];
  const currentStat = creature.getElement(currentElement);
  const currentMeta = ELEMENT_META[currentElement] ?? { label: currentElement, icon: Circle, className: "element-generic" };
  const CurrentElementIcon = currentMeta.icon;

  return (
    <aside className={`test-stats-panel test-stats-panel-${side}`} onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()}>
      <button className="test-stats-close" onClick={onClose} aria-label={`Close ${title} stats`}><X size={16} /></button>
      <p className="eyebrow">Creature / {creature.kind}</p>
      <h2>{title}</h2>
      <Tabs defaultValue="base" className="creature-stats-tabs">
        <TabsList className="creature-tabs-list">
          <TabsTrigger value="base">Base stats</TabsTrigger>
          <TabsTrigger value="elements">Elements</TabsTrigger>
        </TabsList>
        <TabsContent value="base" className="creature-tab-content">
          <div className="test-stat-list">
            {baseStatRows(creature).map(([label, value, Icon, tone]) => (
              <span key={label} className={`stat-row stat-row-${tone}`}>
                <span className="stat-row-label"><Icon size={13} strokeWidth={1.8} /><em>{label}</em></span>
                <strong>{value}</strong>
              </span>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="elements" className="creature-tab-content creature-elements-content">
          <section className={`creature-element-block creature-element-slide ${currentMeta.className}`}>
            <div className="element-slide-header">
              <button className="element-slide-arrow" onClick={() => setElementIndex((index) => (index - 1 + CREATURE_ELEMENTS.length) % CREATURE_ELEMENTS.length)} aria-label="Previous element"><ArrowLeft size={15} /></button>
              <h3>
                <span className="element-title-icon"><CurrentElementIcon size={15} strokeWidth={1.8} /></span>
                <span>{currentMeta.label}</span>
                <small>{elementIndex + 1} / {CREATURE_ELEMENTS.length}</small>
              </h3>
              <button className="element-slide-arrow" onClick={() => setElementIndex((index) => (index + 1) % CREATURE_ELEMENTS.length)} aria-label="Next element"><ArrowRight size={15} /></button>
            </div>
            <div className="test-stat-list">
              {elementRows(currentStat).map(([label, value, Icon, tone]) => (
                <span key={label} className={`stat-row stat-row-${tone}`}>
                  <span className="stat-row-label"><Icon size={12} strokeWidth={1.8} /><em>{label}</em></span>
                  <strong>{value}</strong>
                </span>
              ))}
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </aside>
  );
}

type Impact = CombatImpact;

function ProjectileVisual({ projectile, frameRef, enemyRef, playerRef, actors, onCollision, onExpire }: {
  actors?: readonly TestCombatActor[];
  projectile: AutoAttackProjectile;
  frameRef: RefObject<HTMLDivElement | null>;
  enemyRef: RefObject<HTMLDivElement | null>;
  playerRef: RefObject<HTMLDivElement | null>;
  onCollision: (projectile: AutoAttackProjectile, target: Creature, x: number, y: number) => boolean;
  onExpire: (projectile: AutoAttackProjectile, x: number, y: number) => void;
}) {
  const callbacks = useRef({ onCollision, onExpire }); callbacks.current = { onCollision, onExpire };
  const {node:projectileNode,ready,project:setPosition}=useProjectileProjection();

  useEffect(() => {
    const frame = frameRef.current;
    const attackerNode = testActorNode(actors,projectile.attacker) ?? (projectile.attacker.kind === "enemy" ? enemyRef.current : playerRef.current);
    const targetNode = testActorNode(actors,projectile.target) ?? (projectile.attacker.kind === "enemy" ? playerRef.current : enemyRef.current);
    if (!frame || !attackerNode || !targetNode) return;

    const frameRect = frame.getBoundingClientRect();
    const attackerRect = getCreaturePortraitRect(attackerNode);
    const targetRect = getCreaturePortraitRect(targetNode);
    const start = projectile.castOrigin ?? {
      x: attackerRect.left + attackerRect.width / 2 - frameRect.left,
      y: attackerRect.top + attackerRect.height / 2 - frameRect.top,
    };
    // Resolve a direction once when the projectile is created. The projectile
    // keeps travelling on that vector instead of stopping at the target's
    // current position. This applies to both auto attacks and elemental spells.
    // For player shots, aimPoint is the mouse position; for enemy shots, the
    // target's position at launch establishes the direction.
    const directionPoint = projectile.aimPoint ?? {
      x: targetRect.left + targetRect.width / 2 - frameRect.left,
      y: targetRect.top + targetRect.height / 2 - frameRect.top,
    };
    if(enqueueSpellProgram(projectile,start,directionPoint)) {
      callbacks.current.onExpire(projectile,0,0);return;
    }
    if(projectile.delivery?.direct) {
      const timer=gameClock.setTimeout(()=>{
        if(!projectile.spellLifetime?.cancelled && canProjectileHit(projectile,projectile.target)) callbacks.current.onCollision(projectile,projectile.target,directionPoint.x,directionPoint.y);
        callbacks.current.onExpire(projectile,0,0);
      },projectile.delivery.delayMs ?? 0);
      return ()=>gameClock.clearTimeout(timer);
    }
    const scatteredAim = rotateSpellAim(start, directionPoint, projectile.scatterOffsetDegrees);
    const directionDx = scatteredAim.x - start.x;
    const directionDy = scatteredAim.y - start.y;
    const directionDistance = Math.max(1, Math.hypot(directionDx, directionDy));
    const travelDistance = Math.max(
      1200,
      Math.hypot(frame.clientWidth, frame.clientHeight) * 2.5,
    );
    const directionX = directionDx / directionDistance;
    const directionY = directionDy / directionDistance;
    const end = {
      x: start.x + directionX * travelDistance,
      y: start.y + directionY * travelDistance,
    };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const distance = Math.hypot(dx, dy);
    const duration = Math.max(160, (distance / (projectile.speed*monsterProjectileSpeedMultiplier(projectile.attacker))) * 1000);
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const createdAt = gameClock.now();
    let raf = 0;
    let lifetimeTimer = 0;
    let previousPoint={...start};
    let motion: ProjectileMotion | undefined;
    let previousAt = createdAt;
    let collisionChecked = false;
    const attempted = new Set<string>();
    let destroyed = false;

    // Place the projectile at the attacker before making it visible. This prevents
    // the first render from appearing in the canvas corner at (0, 0).
    setPosition({ x: start.x, y: start.y, angle });


    const stop = () => {
      destroyed = true;
      gameClock.cancelAnimationFrame(raf);
      gameClock.clearTimeout(lifetimeTimer);
    };

    const expire = (x: number, y: number) => {
      if (destroyed) return;
      // Reserve completion before notifying the parent; cancellation never recurses.
      stop();
      const cancelled = projectile.spellLifetime?.cancelled;
      callbacks.current.onExpire(projectile, cancelled ? 0 : x, cancelled ? 0 : y);
    };

    const remainingLifetime = Math.max(0, damageConfig.projectileLifetimeMs/monsterProjectileSpeedMultiplier(projectile.attacker) - (gameClock.now() - createdAt));
    lifetimeTimer = gameClock.setTimeout(() => expire(motion?.point.x ?? end.x, motion?.point.y ?? end.y), remainingLifetime);

    const frameLoop = (now: number) => {
      if (destroyed) return;
      if (projectile.spellLifetime?.cancelled) { expire(0, 0); return; }
      const progress = Math.min(1, (now - createdAt) / duration);
      if (motion || projectileTargetTrackingEnabled(projectile) || projectile.acceleration !== undefined || projectile.directionChangeDegreesPerSecond !== undefined) {
        motion ??= createProjectileMotion(previousPoint,{x:previousPoint.x+dx,y:previousPoint.y+dy},previousAt);
        const liveRect = getCreaturePortraitRect(targetNode);
        const targetPoint = {x:liveRect.left+liveRect.width/2-frameRect.left,y:liveRect.top+liveRect.height/2-frameRect.top};
        stepProjectileMotion(projectile,motion,now,distance/duration*1000,actors ? testActorCandidates(actors,frame) : [{creature:projectile.target,point:targetPoint}]);
      }
      previousAt = now;
      const x = motion?.point.x ?? start.x + dx * progress;
      const y = motion?.point.y ?? start.y + dy * progress;
      setPosition({ x, y, angle: motion ? motion.angle*180/Math.PI : angle });

      if (actors) {
        for (const contact of testActorContacts(projectile,actors,frame,previousPoint,{x,y})) {
          if(attempted.has(contact.creature.id))continue;
          attempted.add(contact.creature.id);
          if(callbacks.current.onCollision(projectile,contact.creature,contact.point.x,contact.point.y)){stop();return;}
        }
      }
      const liveTargetRect = getCreaturePortraitRect(targetNode);
      const contact=segmentPortraitHit(previousPoint,{x,y},{left:liveTargetRect.left-frameRect.left,right:liveTargetRect.right-frameRect.left,top:liveTargetRect.top-frameRect.top,bottom:liveTargetRect.bottom-frameRect.top});
      previousPoint={x,y};
      if (!actors && !collisionChecked && contact) {
        collisionChecked = true;
        if (canProjectileHit(projectile, projectile.target)) {
          const shouldDestroy = callbacks.current.onCollision(projectile, projectile.target, contact.x, contact.y);
          if (shouldDestroy) {
            stop();
            return;
          }
          // Dodge: keep flying through the target and expire normally.
        }
      }

      if (motion || progress < 1) raf = gameClock.requestAnimationFrame(frameLoop);
    };

    raf = gameClock.requestAnimationFrame(frameLoop);
    // Unmount disposes scheduled work without reporting a second expiry.
    return stop;
  }, [enemyRef, frameRef, playerRef, projectile, actors]);

  return (
    <div
      ref={projectileNode}
      className={`test-projectile ${ready ? "test-projectile-ready" : "test-projectile-hidden"} ${projectileElementClass(projectile)} ${projectile.source === "spell" ? "projectile-spell" : ""}`}
      style={{left:0,top:0,visibility:"hidden"}}
      aria-label={projectile.source === "spell" ? "Spell projectile" : "Auto attack projectile"}
    >
      {ready && <ProjectileWake projectile={projectile}/>}
      <img src={projectile.source === "spell" ? "/elemental-ball-projectile.svg" : "/auto-attack-projectile.svg"} alt="" draggable={false} />
    </div>
  );
}

type ResourceFeedback = {
  id: string;
  x: number;
  y: number;
  amount: number;
  displayAmount?: number; label?: string;
  kind: "health" | "mana-gain" | "mana-spent" | "shield-gain";
  durationMs: number;
};

function ResourceFeedbackVisual({ feedback }: { feedback: ResourceFeedback }) {
  return <div className={`test-resource-feedback test-resource-feedback-${feedback.kind}`} style={{ left: feedback.x, top: feedback.y, "--feedback-duration": `${feedback.durationMs}ms` } as CSSProperties} aria-hidden="true"><strong>{feedback.label ?? `${feedback.kind === "mana-spent" ? "-" : "+"}${Math.round(feedback.displayAmount ?? feedback.amount)}`}</strong></div>;
}

type RoomLabEncounter = { id:string; title:string; waves:Array<{groups:Array<Array<{monsterId:string;count:number;role?:"normal"|"elite"|"boss"}>>}> };

export default function TestArea({ multiTarget = false, roomLabEncounter }: { multiTarget?: boolean; roomLabEncounter?: RoomLabEncounter }) {
  const [practiceRound,setPracticeRound] = useState(0);
  return <TestAreaScene key={`${roomLabEncounter?.id ?? multiTarget}:${practiceRound}`} multiTarget={multiTarget} roomLabEncounter={roomLabEncounter} onReset={()=>setPracticeRound(n=>n+1)}/>;
}
function TestAreaScene({multiTarget,onReset,roomLabEncounter}:{multiTarget:boolean;onReset:()=>void;roomLabEncounter?:RoomLabEncounter}) {
  useEffect(()=>()=>{try{flushDeferredPersistence();}catch(error){console.warn("Achievement flush on combat disposal failed; retained for retry",error);}},[]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const enemyRef = useRef<HTMLDivElement>(null);
  const secondEnemyRef = useRef<HTMLDivElement>(null);
  const thirdEnemyRef = useRef<HTMLDivElement>(null);
  const [lastTest, setLastTest] = useState<TestAction | null>(null);
  const [selectedPanel, setSelectedPanel] = useState<"player" | "enemy" | null>(null);
  const [{ player, relics: initialPlayerRelics }] = useState(createTestAreaPlayer);
  const [labSpawns] = useState(() => {
    const firstGroup = roomLabEncounter?.waves.flatMap(wave => wave.groups).find(group => group.length);
    return (firstGroup ?? []).flatMap(monster => createMonsterFromEncounter({
      monsterId: monster.monsterId, count: monster.count, role: monster.role ?? "normal", level: 6, relics: [], levelScaling: "endless",
    } satisfies MonsterEncounterSpec));
  });
  const [enemy] = useState(() => labSpawns[0]?.creature ?? new Creature("enemy", {maxHp:10000,maxMana:10000,...(multiTarget?{hpRegen:0,manaRegen:0}:{})}, undefined, "enemies"));
  const [extraEnemies] = useState(() => labSpawns.length ? labSpawns.slice(1,3).map(entry => entry.creature) : multiTarget ? [0,1].map(()=>new Creature("enemy",{maxHp:10000,currentHp:10000,maxMana:10000,hpRegen:0,manaRegen:0},undefined,"enemies")) : []);
  const actors = useMemo<TestCombatActor[]>(()=>[{creature:player,node:playerRef},{creature:enemy,node:enemyRef},...extraEnemies.map((creature,i)=>({creature,node:i===0?secondEnemyRef:thirdEnemyRef}))],[player,enemy,extraEnemies]);
  const combatCreatures = useMemo(()=>actors.map(a=>a.creature),[actors]);
  const [selectedTarget,setSelectedTarget] = useState<Creature>(enemy);
  const selectedEnemy = selectedTarget.isAlive() ? selectedTarget : combatCreatures.find(c=>c!==player&&c.isAlive()) ?? enemy;
  const [absorptionAmount, setAbsorptionAmount] = useState("100");
  const [absorptionTarget, setAbsorptionTarget] = useState<"player" | "enemy">("player");
  const [activeProjectiles, setActiveProjectiles] = useState<AutoAttackProjectile[]>([]);
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [resourceFeedback, setResourceFeedback] = useState<ResourceFeedback[]>([]);
  const [, setResourceRevision] = useState(0);
  type TestPoint={x:number;y:number};
  const playerPosition=useRef<TestPoint|null>(null);
  const projectActor=(node:HTMLElement|null,point:TestPoint,centered:boolean)=>{
    if(!node)return;node.style.left="0px";node.style.top="0px";node.style.right="auto";
    node.style.transform=`translate3d(${point.x}px,${point.y}px,0) ${centered?"translate(-50%,-50%)":"translateY(-50%)"}`;
  };
  const setPlayerPosition=useCallback((next:TestPoint|null|((previous:TestPoint|null)=>TestPoint|null))=>{
    const point=typeof next==="function"?next(playerPosition.current):next;playerPosition.current=point;
    if(point)projectActor(playerRef.current,point,false);
  },[]);
  const [enemyMoving,setEnemyMoving]=useState(false);

  const enemyPositionRef=useRef<{x:number;y:number}|null>(null);
  const setEnemyPosition=useCallback((point:TestPoint)=>{enemyPositionRef.current=point;projectActor(enemyRef.current,point,true);},[]);
  const extraPositions=useRef<Record<string,TestPoint>>({});
  const setExtraPositions=useCallback((update:(previous:Record<string,TestPoint>)=>Record<string,TestPoint>)=>{
    const next=update(extraPositions.current);extraPositions.current=next;
    for(const actor of actors){const point=next[actor.creature.id];if(point)projectActor(actor.node.current,point,true);}
  },[actors]);
  const forcedPoints=useRef<Record<string,{x:number;y:number}>>({});
  useEffect(()=>{
    const position=(c:Creature)=>{
      if(isSpatialBusy(c)&&forcedPoints.current[c.id])return forcedPoints.current[c.id];
      const node=testActorNode(actors,c),frame=canvasRef.current;if(!node||!frame)return undefined;
      const b=getCreaturePortraitRect(node),f=frame.getBoundingClientRect();return{x:b.left+b.width/2-f.left,y:b.top+b.height/2-f.top};
    };
    const context={equipment:{get:(c:Creature)=>c===player?playerEquipment.current:c===enemy?enemyEquipment.current:extraEquipment.current[c.id]??{},
      replace:(c:Creature,next:Record<string,ActiveRelicState>)=>{
        if(c===player){playerEquipment.current=next;setActivePlayerRelics(next);}
        else if(c===enemy){enemyEquipment.current=next;setActiveEnemyRelics(next);}
        else extraEquipment.current[c.id]=next;
        setResourceRevision(n=>n+1);
      }},creatures:()=>combatCreatures,unitsPerMeter:64,position,started:(c:Creature)=>{delete forcedPoints.current[c.id];},
      bounds:(c:Creature)=>{const at=position(c),node=testActorNode(actors,c);if(!at||!node)return undefined;const b=getCreaturePortraitRect(node);return{left:at.x-b.width/2,right:at.x+b.width/2,top:at.y-b.height/2,bottom:at.y+b.height/2};},
      dashClipLine:(from:{x:number;y:number},to:{x:number;y:number})=>{const frame=canvasRef.current;if(!frame)return from;return clipSpellLine(from,to,(_a,b)=>b.x<45||b.y<45||b.x>frame.clientWidth-45||b.y>frame.clientHeight-45);},
      movementSpeed:(c:Creature)=>Math.max(0,c.stats.moveSpeed)*(c===player?90:60),
      move:(c:Creature,to:{x:number;y:number})=>{
        const from=position(c),node=testActorNode(actors,c),frame=canvasRef.current;if(!from||!node||!frame)return to;
        const at={x:Math.max(45,Math.min(frame.clientWidth-45,to.x)),y:Math.max(45,Math.min(frame.clientHeight-45,to.y))};
        // Preserve the locked line at sandbox edges instead of sliding along them.
        if(Math.hypot(at.x-to.x,at.y-to.y)>.01)return from;
        const dx=at.x-from.x,dy=at.y-from.y,outer=node.getBoundingClientRect(),f=frame.getBoundingClientRect();forcedPoints.current[c.id]=at;
        if(c===player)setPlayerPosition(p=>({x:(p?.x??outer.left-f.left)+dx,y:(p?.y??outer.top-f.top)+dy}));
        else if(c===enemy){const old=enemyPositionRef.current??{x:outer.left+outer.width/2-f.left,y:outer.top+outer.height/2-f.top};const next={x:old.x+dx,y:old.y+dy};enemyPositionRef.current=next;setEnemyPosition(next);}
        else setExtraPositions(old=>({...old,[c.id]:{x:(old[c.id]?.x??outer.left+outer.width/2-f.left)+dx,y:(old[c.id]?.y??outer.top+outer.height/2-f.top)+dy}}));
        return at;
      },interrupted:(c:Creature,id:string)=>setSpellCooldowns(old=>({...old,[`${c.id}:${id}`]:0}))};
    const stops=combatCreatures.map(c=>bindSpatialCombat(c,context));return()=>{stops.forEach(stop=>stop());combatCreatures.forEach(clearSpatialSkill);};
  },[actors,combatCreatures,player,enemy]);
  const [playerAutoCooldownUntil, setPlayerAutoCooldownUntil] = useState(0);
  const [playerSpellCooldownUntil, setPlayerSpellCooldownUntil] = useState(0);
  const [spellCooldowns, setSpellCooldowns] = useState<Record<string, number>>({});
  const lastUsedSkillKey = useRef<Record<string, string>>({});
  const dodgeEventsHandled = useRef(new Set<string>());
  const [skillsOpen, setSkillsOpen] = useState(false);
  const playerMouseDownRef = useRef(false);
  const movementKeysRef = useRef(new Set<string>());
  useEffect(()=>{for(const creature of combatCreatures)beginStackingRoom(creature,"stack-test-0");},[combatCreatures]);
  const pause = useGamePause(() => { movementKeysRef.current.clear(); playerMouseDownRef.current = false; });
  const lastAimPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const requestPlayerDash=useCallback(()=>{
    if(gameClock.isPaused())return;
    if(tryStartDash(player,lastAimPointRef.current)){playerMouseDownRef.current=false;setResourceRevision(n=>n+1);}
  },[player]);
  const [activePlayerRelics, setActivePlayerRelics] = useState<Record<string, ActiveRelicState>>(initialPlayerRelics);
  const [activeEnemyRelics, setActiveEnemyRelics] = useState<Record<string, ActiveRelicState>>({});
  const playerEquipment=useRef(activePlayerRelics),enemyEquipment=useRef(activeEnemyRelics),extraEquipment=useRef<Record<string,Record<string,ActiveRelicState>>>({});
  playerEquipment.current=activePlayerRelics;enemyEquipment.current=activeEnemyRelics;
  const [relicTrayOpen, setRelicTrayOpen] = useState(false);
  const [relicTrayKind, setRelicTrayKind] = useState<"relics" | "curses">("relics");
  const [relicPreview, setRelicPreview] = useState<typeof PLACEHOLDER_RELICS[number] | null>(null);
  const [hoveredCreature, setHoveredCreature] = useState<"player" | "enemy" | null>(null);
  const [hoveredEquippedRelic, setHoveredEquippedRelic] = useState<typeof PLACEHOLDER_RELICS[number] | null>(null);
  const relicHoverHideTimer = useRef<number | null>(null);
  const relicDetailHideTimer = useRef<number | null>(null);
  const hoveredRelicSide = useRef<"player" | "enemy" | null>(null);
  const [hoveredRelicAnchor, setHoveredRelicAnchor] = useState<HTMLElement | null>(null);
  const clearRelicDetailTimer = useCallback(() => {
    if (relicDetailHideTimer.current !== null) gameClock.clearTimeout(relicDetailHideTimer.current);
    relicDetailHideTimer.current = null;
  }, []);
  const scheduleRelicDetailHide = useCallback(() => {
    clearRelicDetailTimer();
    relicDetailHideTimer.current = gameClock.setTimeout(() => { setHoveredEquippedRelic(null); setHoveredRelicAnchor(null); relicDetailHideTimer.current = null; }, 350);
  }, [clearRelicDetailTimer]);
  useEffect(() => () => {
    if (relicHoverHideTimer.current !== null) gameClock.clearTimeout(relicHoverHideTimer.current);
    if (relicDetailHideTimer.current !== null) gameClock.clearTimeout(relicDetailHideTimer.current);
  }, []);

  const keepCreatureRelicsVisible = useCallback((side: "player" | "enemy") => {
    if (relicHoverHideTimer.current) gameClock.clearTimeout(relicHoverHideTimer.current);
    clearRelicDetailTimer();
    if (hoveredRelicSide.current !== side) { setHoveredEquippedRelic(null); setHoveredRelicAnchor(null); }
    hoveredRelicSide.current = side;
    setHoveredCreature(side);
  }, [clearRelicDetailTimer]);

  const scheduleCreatureRelicsHide = useCallback((side: "player" | "enemy") => {
    if (relicHoverHideTimer.current) gameClock.clearTimeout(relicHoverHideTimer.current);
    relicHoverHideTimer.current = gameClock.setTimeout(() => {
      setHoveredCreature((current) => current === side ? null : current);
      setHoveredEquippedRelic(null);
    }, 3000);
  }, []);


  const addHealingBurst = useCallback((creature: Creature, amount: number) => {
    if (amount > 0) requestResourceParticles({owner:creature,kind:"health"});
  }, []);

  const addResourceFeedback = useCallback((creature: Creature, amount: number, kind: ResourceFeedback["kind"], displayAmount = amount, label?: string) => {
    if (amount <= 0 && !label) return;
    if (amount > 0 && (kind === "mana-gain" || kind === "shield-gain")) requestResourceParticles({owner:creature,kind});
    const node = testActorNode(actors,creature);
    const frame = canvasRef.current;
    if (!node || !frame) return;
    const nodeRect = getCreaturePortraitRect(node);
    const frameRect = frame.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, amount / Math.max(1, creature.stats.maxMana)));
    const durationMs = kind === "health"
      ? Math.round(520 + Math.min(1, amount / Math.max(1, creature.stats.maxHp)) * 1200)
      : kind === "mana-gain"
        ? Math.round(520 + ratio * 1050)
        : 650;
    const id = `${creature.id}-${kind}-${gameClock.wallNow()}-${Math.random().toString(36).slice(2)}`;
    setResourceFeedback((current) => [...current, {
      id,
      x: nodeRect.left + nodeRect.width / 2 - frameRect.left,
      y: nodeRect.top + nodeRect.height / 2 - frameRect.top,
      amount,
      displayAmount,
      label,
      kind,
      durationMs,
    }]);
    gameClock.setTimeout(() => setResourceFeedback((current) => current.filter((item) => item.id !== id)), durationMs + 80);
  }, []);

  // One presentation owner for every actual-healing receipt, including triggered
  // spells and aura pulses. Callers must not also print their returned HP gain.
  useEffect(()=>subscribeHealing(event=>{
    if(!Number.isFinite(event.healing) || (event.creature!==player && event.creature!==enemy))return;
    if (event.creature !== player && event.reason === "regen") return;
    const label = getSpellHealingFeedback(event);
    if (event.healing > 0) {
      addHealingBurst(event.creature,event.healing);
      addResourceFeedback(event.creature,event.healing,"health");
    } else if (label) addResourceFeedback(event.creature,0,"health",0,label);
    setResourceRevision(v=>v+1);
  }),[player,enemy,addHealingBurst,addResourceFeedback]);

  useEffect(()=>subscribeManaSpent(event=>{
    if(event.creature!==player && event.creature!==enemy)return;
    addResourceFeedback(event.creature,event.amount,"mana-spent");setResourceRevision(v=>v+1);
  }),[player,enemy,addResourceFeedback]);


  useEffect(() => {
    const frame = canvasRef.current;
    if (!frame) return;
    const initial = { x: frame.clientWidth * 0.76, y: frame.clientHeight * 0.43 };
    setPlayerPosition(initial);
    lastAimPointRef.current={x:frame.clientWidth*.5,y:frame.clientHeight*.43};
  }, []);

  useEffect(() => {
    const keys = movementKeysRef.current;
    let raf = 0;
    let last = gameClock.now();
    const movementKeys = new Set([
      "w", "a", "s", "d", "W", "A", "S", "D",
      "z", "Z", "q", "Q",
      "ص", "س", "ش", "ي",
    ]);
    const down = (event: KeyboardEvent) => {
      if (gameClock.isPaused() || (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      if(event.code==="Space"){
        if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.isComposing||(event.target instanceof Element&&event.target.closest("button,a,[role=dialog]")))return;
        event.preventDefault();requestPlayerDash();return;
      }
      if (movementKeys.has(event.key)) {
        keys.add(event.key);
        event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => keys.delete(event.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const loop = (time: number) => {
      const frame = canvasRef.current;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      if(!document.hidden){combatCreatures.forEach(c=>advanceStackingTime(c,dt));}
      combatCreatures.forEach(c=>pruneColdEffects(c));
      if(frame&&keys.size&&!gameClock.isPaused())requestActionInterruption(player,"movement");
      if (frame && keys.size && canPerformDeliberateAction(player)&&!isSpatialBusy(player)) {
        const right = keys.has("d") || keys.has("D") || keys.has("ي");
        const left = keys.has("a") || keys.has("A") || keys.has("q") || keys.has("Q") || keys.has("ش");
        const down = keys.has("s") || keys.has("S") || keys.has("س");
        const up = keys.has("w") || keys.has("W") || keys.has("z") || keys.has("Z") || keys.has("ص");
        const xAxis = (right ? 1 : 0) - (left ? 1 : 0);
        const yAxis = (down ? 1 : 0) - (up ? 1 : 0);
        if (xAxis || yAxis) {
          const length = Math.hypot(xAxis, yAxis) || 1;
          const speed = player.stats.moveSpeed * 90;
          const padding = 45;
          setPlayerPosition((current) => current ? ({
            x: Math.max(padding, Math.min(frame.clientWidth - padding, current.x + (xAxis / length) * speed * dt)),
            y: Math.max(padding, Math.min(frame.clientHeight - padding, current.y + (yAxis / length) * speed * dt)),
          }) : current);
        }
      }
      raf = gameClock.requestAnimationFrame(loop);
    };
    raf = gameClock.requestAnimationFrame(loop);
    return () => {
      gameClock.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [player,requestPlayerDash]);

  useEffect(()=>{
    if(!enemyMoving)return;
    let raf=0,last=gameClock.now();
    const loop=(now:number)=>{
      const frame=canvasRef.current,pn=playerRef.current,en=enemyRef.current;
      const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
      if(frame && pn && en && player.isAlive() && enemy.isAlive()){
        const f=frame.getBoundingClientRect(),p=pn.getBoundingClientRect(),e=en.getBoundingClientRect();
        const position=enemyPositionRef.current??{x:e.left+e.width/2-f.left,y:e.top+e.height/2-f.top};
        const next=stepEnemyMovement({id:enemy.id,position,target:{x:p.left+p.width/2-f.left,y:p.top+p.height/2-f.top},
          moveSpeed:isFrozen(enemy)||isSpatialBusy(enemy)?0:enemy.stats.moveSpeed,dt,width:frame.clientWidth,height:frame.clientHeight,padding:60,profile:"standard"});
        enemyPositionRef.current=next;setEnemyPosition(next);
      }
      raf=gameClock.requestAnimationFrame(loop);
    };
    raf=gameClock.requestAnimationFrame(loop);return()=>gameClock.cancelAnimationFrame(raf);
  },[enemyMoving,player,enemy]);

  const applyCooldownAction = useCallback((owner: Creature, result: ReduceCooldownResult) => {
    const now = gameClock.wallNow();
    reduceRelicSpellCooldowns(owner === player ? activePlayerRelics : activeEnemyRelics, result, lastUsedSkillKey.current[owner.id] ?? null, now);
    const available = Object.entries(spellDefinitions).map(([spellId]) => ({ key: `${owner.id}:${spellId}`, spellId, slot: owner === player && testAreaSkillIds.includes(spellId as SpellId) ? testAreaSkillIds.indexOf(spellId as SpellId) + 1 : undefined, baseCooldownSeconds: getBaseSpellCooldown(owner,spellId as SpellId) }));
    setSpellCooldowns((current) => reduceSkillCooldowns(current, available, lastUsedSkillKey.current[owner.id] ?? null, result, now));
    if (owner === player) {
      setPlayerSpellCooldownUntil((current) => reduceSkillCooldowns({ [`${owner.id}:mouse-elemental`]: current }, [{ key: `${owner.id}:mouse-elemental`, spellId: "elemental-hit", baseCooldownSeconds: spellDefinitions["elemental-hit"].cooldown ?? 0 }], lastUsedSkillKey.current[owner.id] ?? null, result, now)[`${owner.id}:mouse-elemental`]);
    }
  }, [player, activePlayerRelics, activeEnemyRelics]);

  useEffect(() => subscribeRelicActionResults(({ creature, result }) => {
    if (isReduceCooldownAction(result)) applyCooldownAction(creature, result);
  }), [applyCooldownAction]);

  const processDodgeRelics = useCallback((owner: Creature, projectileId: string) => {
    const eventId = `${owner.id}:${projectileId}`;
    if (dodgeEventsHandled.current.has(eventId)) return;
    dodgeEventsHandled.current.add(eventId);
    const beforeMana = owner.stats.currentMana;
    for (const result of triggerRelicEffects(owner, owner === player ? activePlayerRelics : owner===enemy ? activeEnemyRelics : extraEquipment.current[owner.id]??{}, "onDodge")) {
      if (result.kind === "reduceCooldown") applyCooldownAction(owner, result);
    }
    if (owner.stats.currentMana > beforeMana) addResourceFeedback(owner, owner.stats.currentMana - beforeMana, "mana-gain");
  }, [player, activePlayerRelics, activeEnemyRelics, applyCooldownAction, addResourceFeedback]);

  useEffect(
    () =>
      subscribeDashStarted((creature) => {
        if (creature !== player) return;
        const ownedRelics = playerEquipment.current;
        const beforeMana = player.stats.currentMana;
        for (const result of triggerRelicEffects(player, ownedRelics, "onDash")) {
          if (result.kind === "reduceCooldown") applyCooldownAction(player, result);
        }
        const manaGained = player.stats.currentMana - beforeMana;
        if (manaGained > 0) {
          addResourceFeedback(player, manaGained, "mana-gain");
          setResourceRevision((revision) => revision + 1);
        }
      }),
    [player, applyCooldownAction, addResourceFeedback]
  );

  const processAutoAttackRelicEffects = useCallback((attacker: Creature, target: Creature, relicMap: Record<string, ActiveRelicState>, aimPoint?: { x: number; y: number }) => {
    // The counter is updated at the exact point the auto attack is performed.
    attacker.recordAutoAttack(target);
    if(attacker===player){
      const reduction=getSpellCooldown(player,"elemental-hit")*1000*elementalHitAutoAttackCooldownReductionPercent(player)/100;
      if(reduction>0)setPlayerSpellCooldownUntil(current=>Math.max(gameClock.wallNow(),current-reduction));
    }
    const beforeHp = attacker.stats.currentHp;
    const beforeMana = attacker.stats.currentMana;
    const results = triggerRelicEffects(attacker, relicMap, "onAutoAttack", 1);
    const hpGained = attacker.stats.currentHp - beforeHp;
    const manaGained = attacker.stats.currentMana - beforeMana;
    if (manaGained > 0) addResourceFeedback(attacker, manaGained, "mana-gain");
    if (hpGained !== 0 || manaGained !== 0) setResourceRevision((revision) => revision + 1);

    for (const result of results) {
      if (result.kind === "reduceCooldown") {
        applyCooldownAction(attacker, result);
        continue;
      }
      if (result.kind !== "extraAutoAttack") continue;
      // A bonus attack is deliberately not allowed to recursively trigger the
      // same onAutoAttack relics. It is still counted as an attack.
      gameClock.setTimeout(() => {
        if (!attacker.isAlive() || !target.isAlive()) return;
        attacker.recordAutoAttack(target);
        const bonusProjectile = createAutoAttackProjectile(attacker, target, aimPoint);
        if (attacker === player && aimPoint) bonusProjectile.homingTargetMode = "nearest";
        setActiveProjectiles((current) => [...current, bonusProjectile]);
      }, result.delayMs);
    }
  }, [addResourceFeedback, applyCooldownAction, player]);

  const firePlayerAutoAttack = useCallback((aimPoint: { x: number; y: number }) => {
    if(gameClock.isPaused())return;
    requestActionInterruption(player,"attack");
    if(isSpatialBusy(player)) return;
    const currentTime = gameClock.wallNow();
    if (!canPerformDeliberateAction(player) || currentTime < playerAutoCooldownUntil) return;
    const cooldown = getAutoAttackCooldownMs(player);
    processAutoAttackRelicEffects(player, selectedEnemy, activePlayerRelics, aimPoint);
    const projectile = createAutoAttackProjectile(player, selectedEnemy, aimPoint);
    projectile.homingTargetMode = "nearest";
    setPlayerAutoCooldownUntil(currentTime + cooldown);
    setLastTest("player-auto");
    setActiveProjectiles((current) => [...current, projectile]);
  }, [activePlayerRelics, enemy, player, playerAutoCooldownUntil, processAutoAttackRelicEffects, selectedEnemy]);

  const firePlayerSpell = useCallback((aimPoint: { x: number; y: number }) => {
    if (gameClock.isPaused()) return;
    const currentTime = gameClock.wallNow();
    if (!player.isAlive() || currentTime < playerSpellCooldownUntil) return;
    const result = castSpell(player, "elemental-hit", selectedEnemy, aimPoint, undefined, "nearest");
    if (!result.success || !result.projectile) return;
    const projectiles = result.projectiles ?? [result.projectile];
    lastUsedSkillKey.current[player.id] = `${player.id}:mouse-elemental`;
    setPlayerSpellCooldownUntil(currentTime + getSpellCooldown(player, "elemental-hit") * 1000);
    if (result.consumption.consumed > 0) {
      setResourceRevision((revision) => revision + 1);
    }
    setActiveProjectiles((current) => [...current, ...projectiles]);
  }, [addResourceFeedback, enemy, player, playerSpellCooldownUntil, selectedEnemy]);

  const handleCanvasPointer = useCallback((event: MouseEvent<HTMLDivElement>) => {
    if (gameClock.isPaused()) return;
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    const frame = canvasRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    lastAimPointRef.current = point;
    if (event.button === 0) {
      playerMouseDownRef.current = true;
      firePlayerAutoAttack(point);
    }
    if (event.button === 2) firePlayerSpell(point);
  }, [firePlayerAutoAttack, firePlayerSpell]);

  useEffect(() => {
    const release = () => { playerMouseDownRef.current = false; };
    window.addEventListener("mouseup", release);
    window.addEventListener("blur", release);
    return () => { window.removeEventListener("mouseup", release); window.removeEventListener("blur", release); };
  }, []);

  useEffect(() => {
    let timer = 0;
    const loop = () => {
      if (playerMouseDownRef.current) firePlayerAutoAttack(lastAimPointRef.current);
      timer = gameClock.setTimeout(loop, 16);
    };
    timer = gameClock.setTimeout(loop, 16);
    return () => gameClock.clearTimeout(timer);
  }, [firePlayerAutoAttack]);

  useEffect(()=>()=>{combatCreatures.forEach(c=>{clearSpellPrograms(c);clearSpatialSkill(c);resetStructuredCombat(c);clearSpellStatBuffs(c);});},[combatCreatures]);

  // Ordinary periodic actions update once per second; conditional dynamic stats
  // also refresh every 100ms. Previous contributions never accumulate.
  useEffect(() => {
    let raf = 0;
    let last = gameClock.now();
    let accumulator = 0;
    let lastConditional = last;
    const loop = (time: number) => {
      const finishAchievements=beginSpellAchievementBatch();
      try {
      const programCombat={creatures:combatCreatures,unitsPerMeter:playerRef.current?getCreaturePortraitRect(playerRef.current).width:64,position:(c:Creature)=>{
        const node=testActorNode(actors,c),frame=canvasRef.current;if(!node||!frame)return undefined;
        const bounds=getCreaturePortraitRect(node),f=frame.getBoundingClientRect();return {x:bounds.left+bounds.width/2-f.left,y:bounds.top+bounds.height/2-f.top};
      }};
      const spatialHits=combatCreatures.flatMap(owner=>advanceSpatialSkill(owner,time));
      if(spatialHits.length)setActiveProjectiles(current=>[...current,...spatialHits]);
      publishCombatFrame();
      const programHits=combatCreatures.flatMap(owner=>advanceSpellPrograms(owner,programCombat,time).map(hit=>hit.packet));
      if(programHits.length)setActiveProjectiles(current=>[...current,...programHits]);
      if (time - lastConditional >= CONDITIONAL_STAT_INTERVAL_MS) {
        lastConditional = time;
        // Reuse each actor point only during this conditional pulse.
        const points = new Map<Creature, { x: number; y: number }>();
        const combat = { creatures: combatCreatures, unitsPerMeter: playerRef.current ? getCreaturePortraitRect(playerRef.current).width : 64, position: (creature: Creature) => {
          const cached = points.get(creature);
          if (cached) return cached;
          const node = testActorNode(actors,creature);
          const frame = canvasRef.current;
          if (!node || !frame) return undefined;
          const r = getCreaturePortraitRect(node), f = frame.getBoundingClientRect();
          const point = { x: r.left + r.width / 2 - f.left, y: r.top + r.height / 2 - f.top };
          points.set(creature, point);
          return point;
        } };
        const casts = combatCreatures.flatMap(owner => updateRelicSpells(owner, owner === player ? activePlayerRelics : owner===enemy ? activeEnemyRelics : extraEquipment.current[owner.id]??{}, combat, key => { lastUsedSkillKey.current[owner.id] = key; setResourceRevision(revision => revision + 1); }));
        if (casts.length) { setActiveProjectiles(current => [...current, ...casts]); setResourceRevision(revision => revision + 1); }
        const playerChanged = updateConditionalRelicEffects(player, activePlayerRelics) || updateTimedPeriodicRelicEffects(player, activePlayerRelics, time);
        const enemyChanged = updateConditionalRelicEffects(enemy, activeEnemyRelics) || updateTimedPeriodicRelicEffects(enemy, activeEnemyRelics, time);
        if (playerChanged || enemyChanged) setResourceRevision((revision) => revision + 1);
      }
      accumulator += time - last;
      last = time;
      if (accumulator >= 1000) {
        accumulator %= 1000;
        updatePeriodicRelicEffects(player, activePlayerRelics, 1);
        updatePeriodicResourceActions(player);
        updatePeriodicRelicEffects(enemy, activeEnemyRelics, 1);
        updatePeriodicResourceActions(enemy);
        setResourceRevision((revision) => revision + 1);
      }
      raf = gameClock.requestAnimationFrame(loop);
      } finally { finishAchievements(); }
    };
    raf = gameClock.requestAnimationFrame(loop);
    return () => gameClock.cancelAnimationFrame(raf);
  }, [player, enemy, activePlayerRelics, activeEnemyRelics, actors, combatCreatures]);

  useEffect(() => {
    const refresh = () => setResourceRevision((revision) => revision + 1);
    const stopPlayerDecay = startCreatureAbsorptionDecay(player, refresh);
    const stopEnemyDecay = startCreatureAbsorptionDecay(enemy, refresh);
    return () => { stopPlayerDecay(); stopEnemyDecay(); };
  }, [enemy, player]);

  // HP and mana regeneration are deliberately handled by a separate system.
  // Actual HP feedback comes from subscribeHealing; mana keeps its own callback.
  useEffect(() => {
    const stopPlayerRegen = startCreatureRegen(player, {
      onManaGained: (amount) => { setResourceRevision((revision) => revision + 1); addResourceFeedback(player, amount, "mana-gain"); },
    });
    const stopEnemyRegen = startCreatureRegen(enemy);
    return () => { stopPlayerRegen(); stopEnemyRegen(); };
  }, [addResourceFeedback, enemy, player]);

  function portraitPosition(creature: Creature) {
    const node = testActorNode(actors,creature);
    if (!node) return undefined;
    const rect = getCreaturePortraitRect(node);
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function launchAutoAttack(attacker: Creature, target: Creature, test: TestAction) {
    if (gameClock.isPaused()) return;
    requestActionInterruption(attacker,"attack");
    if (!canPerformDeliberateAction(attacker)||isSpatialBusy(attacker)) return;
    const relicMap = attacker === player ? activePlayerRelics : activeEnemyRelics;
    processAutoAttackRelicEffects(attacker, target, relicMap);
    const projectile = createAutoAttackProjectile(attacker, target);
    setLastTest(test);
    // Never disable test actions while projectiles are active: every press creates a new projectile.
    setActiveProjectiles((current) => [...current, projectile]);
  }

  function removeProjectile(id: string) {
    setActiveProjectiles((current) => current.filter((item) => item.id !== id));
  }

  const handleProjectileCollision = useCallback((projectile: AutoAttackProjectile, target: Creature, x: number, y: number) => {
    const finishAchievements=beginSpellAchievementBatch();
    try {
    const result = resolveCreatureHit(projectile, target, { hitPosition:{x,y}, projectileSpeedMultiplier:monsterProjectileSpeedMultiplier(projectile.attacker), activeRelics: target === player ? activePlayerRelics : target===enemy ? activeEnemyRelics : extraEquipment.current[target.id]??{}, movementSpeedMultiplier: target === player ? 90 : target.stats.moveSpeed>0 ? enemyMovementSpeed(target.stats.moveSpeed)/target.stats.moveSpeed : 0 });
    if (!result) return true;

    setResourceRevision((revision) => revision + 1);

    const impact = createCombatImpact(projectile, result, x, y);
    setImpacts(current => appendCombatImpact(current, impact));
    gameClock.setTimeout(() => setImpacts(current => current.filter(item => item.id !== impact.id)), DAMAGE_FEEDBACK_LIFETIME_MS);
    if (result.status === "dodged") {
      processDodgeRelics(target, projectile.id);
      return false;
    }

    // Successful hit attempts must print feedback even when all damage is
    // absorbed/reduced (or current mana was zero). Resolve once, render separately.

    if (projectile.damageClass !== "secondary" && projectile.kind === "auto-attack" && result.totalDamage > 0) {
      applyAutoAttackLifesteal(projectile.attacker, result.totalDamage, projectile.lineage);
    }

    processCreatureDeath({ creature: target, killer: projectile.attacker, lineage: projectile.lineage,
      relics: target === player ? activePlayerRelics : target===enemy ? activeEnemyRelics : extraEquipment.current[target.id]??{} });
    if(result.status === "hit" && consumeProjectilePierce(projectile)) return false;
    if (projectile.spellLifetime?.cancelled || !projectile.returnBehavior) removeProjectile(projectile.id);
    return Boolean(projectile.spellLifetime?.cancelled) || !projectile.returnBehavior || result.status !== "blocked";
    } finally { finishAchievements(); }
  }, [processDodgeRelics, player, activePlayerRelics, activeEnemyRelics]);

  const handleProjectileExpire = useCallback((projectile: AutoAttackProjectile) => {
    removeProjectile(projectile.id);
  }, []);

  function castAnySpell(creature: Creature, target: Creature, spellId: SpellId, aimPoint?: {x:number;y:number}) {
    if (gameClock.isPaused()) return;
    const now = gameClock.wallNow();
    const readyAt = spellCooldowns[`${creature.id}:${spellId}`] ?? 0;
    if (!creature.isAlive() || now < readyAt) return;
    const node = testActorNode(actors,creature);
    const frame = canvasRef.current;
    const rect = node ? getCreaturePortraitRect(node) : undefined;
    const bounds = frame?.getBoundingClientRect();
    const visualOrigin = rect && bounds ? { x: rect.left + rect.width / 2 - bounds.left, y: rect.top + rect.height / 2 - bounds.top } : undefined;
    const result = castSpell(creature, spellId, target, aimPoint, visualOrigin, aimPoint ? "nearest" : "locked");
    if (result.consumption.consumed > 0) {
      setResourceRevision((revision) => revision + 1);
    }
    if (!result.success) return;
    lastUsedSkillKey.current[creature.id] = `${creature.id}:${spellId}`;
    setSpellCooldowns((current) => ({ ...current, [`${creature.id}:${spellId}`]: now + getSpellCooldown(creature, spellId) * 1000 }));
    if (result.effectResults) {
      for (const item of result.effectResults as Array<{applied:number;effect:any}>) {
        if (item.applied > 0 && item.effect.act === "gainMana") addResourceFeedback(creature, item.applied, "mana-gain");
        if (item.applied > 0 && item.effect.act === "gainShield") addResourceFeedback(creature, item.applied, "shield-gain");
      }
      setResourceRevision((revision) => revision + 1);
    }
    if (result.projectiles?.length) setActiveProjectiles((current) => [...current, ...result.projectiles!]);
  }

  function castElementalHit(creature: Creature, target: Creature, aimPoint?: {x:number;y:number}) {
    castAnySpell(creature, target, "elemental-hit", aimPoint);
  }

  function gainHealth(creature: Creature, amount: number) {
    if (gameClock.isPaused()) return;
    const gained = creature.gainHealth(amount);
    setResourceRevision((revision) => revision + 1);
    // Preserve the explicit developer +0 preview; positive gains print via the receipt.
    if (gained <= 0 && amount > 0 && creature.stats.currentHp >= creature.stats.maxHp) {
      addHealingBurst(creature, amount);
      addResourceFeedback(creature, amount, "health", 0);
    }
  }

  function gainMana(creature: Creature, amount: number) {
    if (gameClock.isPaused()) return;
    const gained = creature.gainMana(amount);
    setResourceRevision((revision) => revision + 1);
    if (gained > 0) addResourceFeedback(creature, gained, "mana-gain");
    else if (amount > 0 && creature.stats.currentMana >= creature.stats.maxMana) addResourceFeedback(creature, amount, "mana-gain", 0);
  }

  function gainShield(creature: Creature, amount: number) {
    if (gameClock.isPaused()) return;
    const before = creature.stats.currentShield;
    const gained = creature.gainShield(amount);
    setResourceRevision((revision) => revision + 1);
    if (gained > 0) addResourceFeedback(creature, gained, "shield-gain");
    else if (amount > 0 && before >= creature.stats.maxShield) addResourceFeedback(creature, amount, "shield-gain", 0);
  }

  function toggleCreatureRelic(creature: Creature, relic: typeof PLACEHOLDER_RELICS[number], side: "player" | "enemy") {
    if (gameClock.isPaused()) return;
    const active = side === "player" ? activePlayerRelics[relic.id] : activeEnemyRelics[relic.id];
    if (active) {
      deleteRelic(creature, active);
      if (hoveredEquippedRelic?.id === relic.id) { clearRelicDetailTimer(); setHoveredEquippedRelic(null); setHoveredRelicAnchor(null); }
      if (side === "player") {
        setActivePlayerRelics((current) => { const next = { ...current }; delete next[relic.id]; return next; });
      } else {
        setActiveEnemyRelics((current) => { const next = { ...current }; delete next[relic.id]; return next; });
      }
    } else {
      const equipped = equipRelic(creature, relic, 1);
      if (side === "player") setActivePlayerRelics((current) => ({ ...current, [relic.id]: equipped }));
      else setActiveEnemyRelics((current) => ({ ...current, [relic.id]: equipped }));
    }
    setResourceRevision((revision) => revision + 1);
  }

  function addCreatureRelic(creature: Creature, relic: typeof PLACEHOLDER_RELICS[number], side: "player" | "enemy") {
    if (gameClock.isPaused()) return;
    const active = (side === "player" ? activePlayerRelics : activeEnemyRelics)[relic.id];
    const maxLevel = getRelicMaxLevel(active?.relic ?? relic);
    if (active && active.level >= maxLevel) return;
    const nextLevel = active ? Math.min(maxLevel, active.level + 1) : 1;
    const equipped = active ? upgradeRelic(creature,active,nextLevel) : equipRelic(creature,relic,nextLevel);
    if (side === "player") setActivePlayerRelics(current=>({...current,[relic.id]:equipped}));
    else setActiveEnemyRelics(current=>({...current,[relic.id]:equipped}));
    setResourceRevision(revision => revision + 1);
  }

  function handleRelicDrop(event: React.DragEvent, creature: Creature, side: "player" | "enemy") {
    event.preventDefault();
    event.stopPropagation();
    const relicId = event.dataTransfer.getData("text/relic-id");
    const relic = ALL_RELICS.find((item) => item.id === relicId);
    if (relic) addCreatureRelic(creature, relic, side);
  }

  function forceAbsorb(element: typeof CREATURE_ELEMENTS[number]) {
    if (gameClock.isPaused()) return;
    const creature = absorptionTarget === "player" ? player : enemy;
    const amount = Number(absorptionAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    creature.absorb(amount, element);
    setResourceRevision((revision) => revision + 1);
  }

  function runTest(test: TestAction) {
    if (gameClock.isPaused()) return;
    if (test === "enemy-auto") launchAutoAttack(enemy, player, test);
    else if (test === "player-auto") launchAutoAttack(player, selectedEnemy, test);
    else if (test === "enemy-spell") castElementalHit(enemy, player);
    else if (test === "player-spell") castElementalHit(player, selectedEnemy);
    else if (test === "enemy-shield") gainShield(enemy, 100);
    else if (test === "player-shield") gainShield(player, 100);
    else if (test === "enemy-heal") gainHealth(enemy, 50);
    else if (test === "player-heal") gainHealth(player, 50);
    else if (test === "enemy-mana") gainMana(enemy, 50);
    else if (test === "player-mana") gainMana(player, 50);
    setLastTest(test);
  }

  return (
    <><CombatOptions/><GamePauseControls paused={pause.paused} hidden={pause.hidden} toggle={pause.toggle}/><main ref={pause.rootRef} data-game-paused={pause.paused} className="test-area-shell">
      <button className="test-area-back" onClick={() => window.history.back()}><ArrowLeft size={15} /> Back</button>
      <nav className="test-room-navigation">{roomLabEncounter?<span>{roomLabEncounter.title} · first spawn group loaded</span>:<Link href={multiTarget?"/test-area":"/test-area/multi"}>{multiTarget?"Room 1 · single dummy":"Room 2 · three dummies"}</Link>}<Link href="/spells">Spell library</Link><button type="button" onClick={onReset} title="Reset sandbox actors and practice equipment; saved spell experience remains">Reset practice room</button>{multiTarget&&!roomLabEncounter&&<span>Three targets · 10,000 HP each · click a dummy to target it</span>}</nav>
      <section ref={canvasRef} className="test-canvas-frame" aria-label="Test canvas" onMouseMove={event=>{const f=canvasRef.current;if(f){const b=f.getBoundingClientRect();lastAimPointRef.current={x:event.clientX-b.left,y:event.clientY-b.top};}}} onMouseDown={handleCanvasPointer} onContextMenu={(event) => event.preventDefault()}>
        <CombatParticleLayer creatures={combatCreatures} position={creature=>{
          const node=testActorNode(actors,creature),frame=canvasRef.current;if(!node||!frame)return undefined;
          const rect=getCreaturePortraitRect(node),bounds=frame.getBoundingClientRect();
          return {x:rect.left+rect.width/2-bounds.left-frame.clientLeft,y:rect.top+rect.height/2-bounds.top-frame.clientTop};
        }}/>
        <PeriodicAuraLayer creatures={combatCreatures} position={creature=>{
          const node=testActorNode(actors,creature),frame=canvasRef.current;
          if(!node||!frame)return undefined;
          const rect=getCreaturePortraitRect(node),bounds=frame.getBoundingClientRect();
          return {x:rect.left+rect.width/2-bounds.left-frame.clientLeft,
            y:rect.top+rect.height/2-bounds.top-frame.clientTop};
        }} />
        <SpatialSkillLayer creatures={combatCreatures} portrait={c=>`/creatures/${c===player?"player":"training-dummy"}.svg`} position={creature=>{
          const node=testActorNode(actors,creature),frame=canvasRef.current;if(!node||!frame)return undefined;
          const b=getCreaturePortraitRect(node),f=frame.getBoundingClientRect();return{x:b.left+b.width/2-f.left,y:b.top+b.height/2-f.top};
        }}/>
        <SpellEffectLayer creatures={combatCreatures} />
        <CombatStatusLayer creatures={combatCreatures} position={creature=>{
          const node=testActorNode(actors,creature),frame=canvasRef.current;
          if(!node||!frame)return undefined;const r=getCreaturePortraitRect(node),f=frame.getBoundingClientRect();
          return {x:r.left+r.width/2-f.left,y:r.top+r.height/2-f.top};
        }} />
        <div className="test-upper-right-stack">
          <CombatHudPulse>{()=> <><SpellActionHud creature={player}/><DashHud creature={player} onDash={requestPlayerDash}/></>}</CombatHudPulse>
          <AbsorbedPowerBars creature={absorptionTarget === "player" ? player : enemy} label={absorptionTarget === "player" ? "Player" : "Enemy"} />
        <aside className={`test-spell-bar ${skillsOpen ? "skills-open" : "skills-collapsed"}`} onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()}>
          <button type="button" className="test-spell-toggle" onClick={() => setSkillsOpen((open) => !open)} aria-expanded={skillsOpen} aria-controls="test-player-skill-list">
            <WandSparkles size={14}/><span>Player skills</span><span className="test-spell-toggle-arrow">{skillsOpen ? "▴" : "▾"}</span>
          </button>
          {skillsOpen && <TestAreaSkillList player={player} cooldowns={spellCooldowns} onCast={(id) => castAnySpell(player, selectedEnemy, id)} />}
        </aside>
        </div>
        <div ref={enemyRef} className="test-creature-actor test-creature-actor-enemy" data-test-initial-centered={multiTarget?"true":undefined} style={multiTarget?{"--test-start-x":"34%","--test-start-y":"30%"} as CSSProperties:undefined} onMouseEnter={() => keepCreatureRelicsVisible("enemy")} onMouseLeave={() => scheduleCreatureRelicsHide("enemy")} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleRelicDrop(event, enemy, "enemy")}>
          <RelicProcVisual creature={enemy} />
          <button className="test-placeholder test-placeholder-enemy" onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()} onClick={() => {setSelectedTarget(enemy);setSelectedPanel("enemy");}} aria-label="Open enemy stats">
            <span className="test-placeholder-glyph creature-portrait-frame combat-hit-frame"><CombatCreaturePortrait creature={enemy} position={portraitPosition} creatureId={labSpawns[0]?.creature.kind ?? "training-dummy"} name={labSpawns[0]?.creature.kind ?? "Training Dummy"} curseIntensity={Object.values(activeEnemyRelics).filter(active=>active.relic.type==="curse").reduce((total,active)=>total+active.level,0)}/></span><strong>{labSpawns[0]?.creature.kind ?? "ENEMY"}</strong><small>Creature / click to inspect</small>
          </button>
          {hoveredCreature === "enemy" && (
            <div className="test-hovered-creature-relics" onMouseEnter={() => keepCreatureRelicsVisible("enemy")} onMouseLeave={() => scheduleCreatureRelicsHide("enemy")} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              {(["relics", "curses"] as const).map(kind => <div key={kind} className={`owned-effect-group owned-${kind}`}><small>{kind}</small>
              {Object.values(activeEnemyRelics).filter(active => (active.relic.type === "curse") === (kind === "curses")).map((active) => (
                <button key={active.relic.id} className={`test-equipped-relic ${active.relic.type === "curse" ? "curse-icon" : ""}`} onMouseEnter={event => { keepCreatureRelicsVisible("enemy"); setHoveredEquippedRelic(active.relic); setHoveredRelicAnchor(event.currentTarget); }} onMouseLeave={scheduleRelicDetailHide} onClick={() => toggleCreatureRelic(enemy, active.relic, "enemy")} title={`${active.relic.name} · Lv. ${active.level}/${getRelicMaxLevel(active.relic)} · Click to remove; drop another copy to upgrade`}>
                  {active.relic.image ? <img src={active.relic.image} alt="" /> : <Gem size={14} />}<span className="test-owned-relic-level">{active.level}</span>
                </button>
              ))}
              </div>)}
            </div>
          )}
          <CreatureResourceBars creature={enemy} />
        </div>
        {extraEnemies.map((dummy,index)=><div key={dummy.id} ref={index===0?secondEnemyRef:thirdEnemyRef} className="test-creature-actor test-extra-dummy" data-test-initial-centered="true" style={{"--test-start-x":index===0?"47%":"36%","--test-start-y":index===0?"43%":"57%"} as CSSProperties}>
          <RelicProcVisual creature={dummy}/>
          <button className={`test-placeholder test-placeholder-enemy ${selectedTarget===dummy?"is-targeted":""}`} onMouseDown={event=>event.stopPropagation()} onClick={()=>setSelectedTarget(dummy)} title={`Target Dummy ${index+2}`}>
            <span className="test-placeholder-glyph creature-portrait-frame combat-hit-frame"><CombatCreaturePortrait creature={dummy} position={portraitPosition} creatureId={labSpawns[index+1]?.creature.kind ?? "training-dummy"} name={labSpawns[index+1]?.creature.kind ?? `Dummy ${index+2}`} curseIntensity={Object.values(extraEquipment.current[dummy.id]??{}).filter(active=>active.relic.type==="curse").reduce((total,active)=>total+active.level,0)}/></span><strong>{labSpawns[index+1]?.creature.kind ?? `DUMMY ${index+2}`}</strong><small>{dummy.isAlive()?selectedTarget===dummy?"Target selected":"Click to target":"Defeated"}</small>
          </button><CreatureResourceBars creature={dummy}/>
        </div>)}
        <div ref={playerRef} className="test-creature-actor test-creature-actor-player" onMouseEnter={() => keepCreatureRelicsVisible("player")} onMouseLeave={() => scheduleCreatureRelicsHide("player")} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleRelicDrop(event, player, "player")}>
          <RelicProcVisual creature={player} />
          <button className="test-placeholder test-placeholder-player" onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()} onClick={() => setSelectedPanel("player")} aria-label="Open player stats">
            <span className="test-placeholder-glyph creature-portrait-frame combat-hit-frame"><CombatCreaturePortrait creature={player} position={portraitPosition} creatureId="player" name="Adventurer" curseIntensity={Object.values(activePlayerRelics).filter(active=>active.relic.type==="curse").reduce((total,active)=>total+active.level,0)}/></span><strong>PLAYER</strong><small>Creature / click to inspect</small>
          </button>
          {hoveredCreature === "player" && (
            <div className="test-hovered-creature-relics" onMouseEnter={() => keepCreatureRelicsVisible("player")} onMouseLeave={() => scheduleCreatureRelicsHide("player")} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              {(["relics", "curses"] as const).map(kind => <div key={kind} className={`owned-effect-group owned-${kind}`}><small>{kind}</small>
              {Object.values(activePlayerRelics).filter(active => (active.relic.type === "curse") === (kind === "curses")).map((active) => (
                <button key={active.relic.id} className={`test-equipped-relic ${active.relic.type === "curse" ? "curse-icon" : ""}`} onMouseEnter={event => { keepCreatureRelicsVisible("player"); setHoveredEquippedRelic(active.relic); setHoveredRelicAnchor(event.currentTarget); }} onMouseLeave={scheduleRelicDetailHide} onClick={() => toggleCreatureRelic(player, active.relic, "player")} title={`${active.relic.name} · Lv. ${active.level}/${getRelicMaxLevel(active.relic)} · Click to remove; drop another copy to upgrade`}>
                  {active.relic.image ? <img src={active.relic.image} alt="" /> : <Gem size={14} />}<span className="test-owned-relic-level">{active.level}</span>
                </button>
              ))}
              </div>)}
            </div>
          )}
          <CreatureResourceBars creature={player} />
        </div>

        {hoveredEquippedRelic && hoveredCreature && <OwnedRelicTooltip relic={hoveredEquippedRelic} creature={hoveredCreature === "player" ? player : enemy}
          level={(hoveredCreature === "player" ? activePlayerRelics : activeEnemyRelics)[hoveredEquippedRelic.id]?.level ?? 1}
          anchor={hoveredRelicAnchor}
          onEnter={() => keepCreatureRelicsVisible(hoveredCreature)}
          onLeave={() => { scheduleRelicDetailHide(); scheduleCreatureRelicsHide(hoveredCreature); }} />}

        {activeProjectiles.map((projectile) => (
          projectile.returnBehavior ? <ReturningProjectileVisual key={projectile.id} projectile={projectile} actors={actors} frameRef={canvasRef} enemyRef={enemyRef} playerRef={playerRef} onCollision={handleProjectileCollision} onExpire={handleProjectileExpire} /> :
          projectile.delivery ? <RelicSpellDeliveryVisual key={projectile.id} projectile={projectile} actors={actors} frameRef={canvasRef} enemyRef={enemyRef} playerRef={playerRef} onCollision={handleProjectileCollision} onExpire={handleProjectileExpire} /> :
          <ProjectileVisual key={projectile.id} projectile={projectile} actors={actors} frameRef={canvasRef} enemyRef={enemyRef} playerRef={playerRef} onCollision={handleProjectileCollision} onExpire={handleProjectileExpire} />
        ))}

        {resourceFeedback.map((feedback) => <ResourceFeedbackVisual key={feedback.id} feedback={feedback} />)}

        {impacts.map(impact => <CombatImpactVisual key={impact.id} impact={impact} />)}

        {selectedPanel === "player" && <StatsPanel side="right" title="Player stats" creature={player} onClose={() => setSelectedPanel(null)} />}
        {selectedPanel === "enemy" && <StatsPanel side="left" title="Enemy stats" creature={enemy} onClose={() => setSelectedPanel(null)} />}

        <div className="test-relic-tray" onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()}>
          <button className="test-relic-tray-button" onClick={() => setRelicTrayOpen((open) => !open)} aria-label="Open relic and curse catalogs">
            <Gem size={18} /> <span>Relics / Curses</span>
          </button>
          {relicTrayOpen && (
            <div className="test-relic-tray-popover">
              <div className="effect-catalog-tabs" role="tablist" aria-label="Effect catalog"><button role="tab" aria-selected={relicTrayKind === "relics"} onClick={() => { setRelicTrayKind("relics"); setRelicPreview(null); }}>Relics</button><button role="tab" aria-selected={relicTrayKind === "curses"} onClick={() => { setRelicTrayKind("curses"); setRelicPreview(null); }}>Curses</button></div>
              {relicTrayKind === "curses" && <p className="curse-picker-note">Permanent penalties · drag to apply/upgrade · click an owned curse to remove</p>}
              <div className="test-relic-tray-grid">
                {(relicTrayKind === "curses" ? CURSES : PLACEHOLDER_RELICS).map((relic) => (
                  <button
                    key={relic.id}
                    className={`test-relic-icon ${relic.type === "curse" ? "curse-icon" : ""}`}
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData("text/relic-id", relic.id)}
                    onPointerEnter={() => setRelicPreview(relic)}
                    onPointerLeave={() => setRelicPreview(null)}
                    title={relic.name}
                  >
                    {relic.image ? <img src={relic.image} alt="" /> : <Gem size={16} />}
                  </button>
                ))}
              </div>
              {relicPreview && (
                <article className={`test-relic-hover-card ${relicPreview.type === "curse" ? "curse-detail" : ""}`}>
                  <div className="test-relic-hover-image">{relicPreview.image ? <img src={relicPreview.image} alt="" /> : <Gem size={24} />}</div>
                  <div><strong>{relicPreview.name}</strong><span className="test-relic-hover-rarity">{relicPreview.tier}</span></div>
                  <p>{relicPreview.description}</p>
                  <div className="test-relic-hover-effects">
                    <RelicStackingDisplay relic={relicPreview} />
                    {relicPreview.effects.map((effect, index) => (
                      <div key={index} className="test-relic-hover-effect-item">
                        <RelicEffectDisplay effect={effect} maxLevel={getRelicMaxLevel(relicPreview)} rankMode="inline" compact />
                        
                      </div>
                    ))}
                  </div>
                  <div className="test-relic-hover-tags">{relicPreview.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                </article>
              )}
            </div>
          )}
        </div>

        <div className="test-canvas-controls" onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.stopPropagation()}>
          <div className="test-controls-side test-controls-enemy">
            <span className="test-controls-side-label">Enemy tests</span>
            <Button type="button" variant="outline" className="test-enemy-movement-toggle" aria-pressed={enemyMoving} onClick={()=>setEnemyMoving(value=>!value)}>Enemy movement: {enemyMoving?"On":"Off"}</Button>
            {TESTS.filter((test) => test.side === "enemy").map((test) => {
              const Icon = test.icon;
              return (
                <Button key={test.id} variant="outline" className={`test-action ${test.tone} ${lastTest === test.id ? "active" : ""}`} onClick={() => runTest(test.id)}>
                  <Icon size={14} strokeWidth={2} /><span>{test.label}</span>
                </Button>
              );
            })}
          </div>
          <div className="test-controls-side test-controls-player">
            <span className="test-controls-side-label">Player tests · WASD move · LMB auto · RMB spell</span>
            {TESTS.filter((test) => test.side === "player" && !["player-auto", "player-spell"].includes(test.id)).map((test) => {
              const Icon = test.icon;
              return (
                <Button key={test.id} variant="outline" className={`test-action ${test.tone} ${lastTest === test.id ? "active" : ""}`} onClick={() => runTest(test.id)}>
                  <Icon size={14} strokeWidth={2} /><span>{test.label}</span>
                </Button>
              );
            })}
          </div>
          <div className="test-absorption-controls" onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
            <div className="test-absorption-settings">
              <span>Force absorption</span>
              <label>Target<select value={absorptionTarget} onChange={(event) => setAbsorptionTarget(event.target.value as "player" | "enemy")}><option value="player">Player</option><option value="enemy">Enemy</option></select></label>
              <label>Amount<input type="number" min="0" step="1" value={absorptionAmount} onChange={(event) => setAbsorptionAmount(event.target.value)} /></label>
            </div>
            <div className="test-absorption-buttons">{CREATURE_ELEMENTS.map((element) => {
              const meta = ELEMENT_META[element];
              const Icon = meta.icon;
              return <Button key={element} variant="outline" className={`absorption-force-button absorption-tone-${element}`} onClick={() => forceAbsorb(element)} title={`Call ${absorptionTarget}.absorb(amount, "${element}") directly, without requiring a relic`}>
                <Icon size={14} /><span>Absorb {meta.label}</span>
              </Button>;
            })}</div>
          </div>
        </div>
      </section>
    </main></>
  );
}
