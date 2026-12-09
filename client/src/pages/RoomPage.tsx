import { subscribeHpLoss } from "@/lib/resourceEvents";
import { flagArchiveAlert } from "@/lib/archiveAlerts";
import altarConfig from "@/config/altars.json";
import { flushDeferredPersistence } from "@/lib/deferredPersistence";
import { createSeparationGrid } from "@/lib/separationGrid";
import { publishCombatFrame } from "@/lib/combatFramePresentation";
import { CombatHudPulse } from "@/components/CombatHudPulse";
import { requestActionInterruption } from "@/lib/actionControl";
import { nativeSpellOrigin } from "@/lib/spellActionRuntime";
import { clearSpellStatBuffs } from "@/lib/spellStatBuffs";
import { SpellActionHud } from "@/components/SpellActionHud";
import { tryStartDash, subscribeDashStarted } from "@/lib/dashSystem";
import { DashHud } from "@/components/DashHud";
import { CampaignProjectileLayer } from "@/components/CampaignProjectileLayer";
import { CampaignProjectileStore } from "@/lib/campaignProjectiles";
import { ShardAmount } from "@/components/ShardAmount";
import {
  canCollectSouls,
  getCharacters,
  getDeveloperMode,
  markRelicSeen,
} from "@/lib/gameStorage";
import { requestResourceParticles } from "@/lib/combatParticleRequests";
import {
  bindSpatialCombat,
  advanceSpatialSkill,
  isSpatialBusy,
  isSpatialMovementLocked,
  spatialMovementMultiplier,
  clearSpatialSkill,
} from "@/lib/spatialSkills";
import { SpatialSkillLayer } from "@/components/SpatialSkillLayer";
import { PlayerCurseHud } from "@/components/PlayerCurseHud";
import {
  createEnemyIntent,
  canPlanEnemySpell,
  ENEMY_INTENT_RULES,
  type EnemyIntent,
} from "@/lib/enemyIntent";
import { MasterRewardDialog } from "@/components/MasterRewardDialog";
import {
  normalizeMasterProgress,
  earnMasterXp,
  masterKillXp,
  masterRequirement,
} from "@/lib/runMasterProgress";
import { useGameplayLeaveProtection } from "@/hooks/useGameplayLeaveProtection";
import { addTemporaryShield } from "@/lib/temporaryShields";
import {
  MONSTER_BALANCE,
  monsterProjectileSpeedMultiplier,
} from "@/lib/monsterBalance";
import roomCombatConfig from "@/config/roomCombat.json";
import { CombatDecisionDialog } from "@/components/CombatDecisionDialog";
import { PlayerDefeatDialog } from "@/components/PlayerDefeatDialog";
import { CombatParticleLayer } from "@/components/CombatParticleLayer";
import { CombatOptions } from "@/components/CombatOptions";
import { CombatPickupLayer } from "@/components/CombatPickupLayer";
import {
  CombatPickupField,
  PICKUP_RULES,
  type PickupKind,
} from "@/lib/combatPickups";
import {
  createRoomWavePlan,
  createShrineWavePlan,
  createUniqueRoomWavePlan,
  ROOM_WAVES,
  type SpawnPortal,
} from "@/lib/roomWaves";
import {
  createAdaptiveRoomState,
  recordAdaptiveClear,
  reinforceAdaptiveSpawn,
  type AdaptiveElement,
} from "@/lib/roomAdaptiveDifficulty";
import { PeriodicAuraLayer } from "@/components/PeriodicAuraLayer";
import { clearPeriodicAuras } from "@/lib/periodicAuras";
import {
  getMonsterSpellPlan,
  readyMonsterSkills,
} from "@/lib/monsterSpellCatalog";
import { canPlayerEquipSpell } from "@/lib/spellLoadout";
import { bindRelicRoomRewards } from "@/lib/relicRoomRewards";
import { useGamePause } from "@/hooks/useGamePause";
import { GamePauseControls } from "@/components/GamePauseControls";
import {
  createProjectileMotion,
  stepProjectileMotion,
  projectileAutoAimEnabled,
  projectileTargetTrackingEnabled,
  type ProjectileMotion,
} from "@/lib/projectileHoming";
import { gameClock } from "@/lib/gameClock";
import {
  ROOM_PRESSURE,
  createRoomPressureState,
  advanceRoomPressure,
  pressureSpawnCount,
  pressureGrantCount,
  growPressureRelics,
  refillPressureHealth,
} from "@/lib/roomPressure";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import {
  finalizeStackingRestore,
  refreshStackBasedEffects,
  advanceStackingTime,
  beginStackingRoom,
  completeStackingRoom,
  notifyStackingEvent,
} from "@/lib/relicStacking";
import outcomeConfig from "@/config/runOutcomes.json";
import { settleRoomDeparture } from "@/lib/roomDeparture";
import { finishRun, getTerminalRunDestination } from "@/lib/runOutcome";
import { lastCommittedHpHit } from "@/lib/combatTelemetry";
import {
  normalizeRunStatistics,
  observeRunCombat,
  addMetric,
  rewardAmounts,
} from "@/lib/runStatistics";
import {
  createRoomEnvironment,
  normalizeRoomEnvironment,
  activeObstacles,
  safeEnvironmentPoint,
  moveInEnvironment,
  environmentWaypoint,
  segmentHitsObstacle,
  ENVIRONMENT_ACTOR_RADIUS,
  type EnvironmentState,
} from "@/lib/roomEnvironment";
import {
  stepEnemyMovement,
  getEnemyCombatRanges,
  enemyMovementSpeed,
  type EnemyMovementProfile,
} from "@/lib/enemyMovement";
import {
  createBossRoomState,
  BOSS_SPELL_GLOBAL_COOLDOWN_MS,
  type BossRoomState,
} from "@/lib/bossSystem";
import { ShrinePanel } from "@/components/ShrinePanel";
import {
  createShrineRoomState,
  applyShrineBlessings,
  describeShrineBlessings,
  planShrineGuardians,
  fortifyShrineGuardian,
  describeShrineChallenge,
  getShrineClaimWarning,
  type ShrineRoomState,
} from "@/lib/shrineSystem";
import { AltarPanel } from "@/components/AltarPanel";
import {
  createAltarRoomState,
  migrateAltarRoomState,
  quoteAltarOffer,
  reserveAltarPhase,
  generateAltarWave,
  type AltarRoomState,
  type AltarOffer,
} from "@/lib/altarSystem";
import { paySacrifice } from "@/lib/sacrificeRewards";
import { playAltarSacrificeSound } from "@/lib/sounds";
import type { MonsterEncounterSpec } from "@/lib/worlds/types";
import { cleanCreatureSnapshot } from "@/lib/runPlayerSnapshot";
import { subscribeHealing, getSpellHealingFeedback } from "@/lib/healingEvents";
import { subscribeManaSpent, getManaCost } from "@/lib/manaSpending";
import {
  getCreaturePortraitRect,
  getPortraitWorldBounds,
  segmentPortraitHit,
  observePortraitHitbox,
  seedPortraitHitbox,
  invalidatePortraitHitbox,
} from "@/lib/creatureHitbox";
import { CombatCreaturePortrait } from "@/components/CombatCreaturePortrait";
import {
  CombatImpactVisual,
  type CombatImpact,
} from "@/components/CombatImpactVisual";
import {
  createCombatImpact,
  appendCombatImpact,
  getDamageNumberScale,
} from "@/lib/damageFeedback";
import { DAMAGE_FEEDBACK_LIFETIME_MS } from "@/lib/damageFeedback";
import { CombatStatusLayer } from "@/components/CombatStatusLayer";
// Room attempts replay from entry; only explicit departures commit run changes.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  Circle,
  Gem,
  Shield,
  Skull,
  Sparkles,
  X,
} from "lucide-react";
import { useLocation, useRoute } from "wouter";
import {
  beginRoomAttempt,
  getActiveRunDestination,
  completeCurrentRoom,
  getActiveRunId,
  getRoom,
  getRuns,
  saveRunPlayerSnapshot,
  Run,
  RunRoom,
  ROOM_TYPE_LABELS,
} from "@/lib/runStorage";
import { Creature } from "@/lib/creature";
import { CreatureResourceBars } from "@/components/CreatureResourceBars";
import { rotateSpellAim, resolveSpellLaunchGeometry } from "@/lib/spellVolley";
import {
  createProjectileJourney,
  stepProjectileJourney,
  turnProjectileJourney,
  projectilePhaseHit,
  type ProjectileJourney,
} from "@/lib/projectilePhases";
import { SpellEffectLayer } from "@/components/SpellEffectLayer";
import { RelicProcVisual } from "@/components/RelicProcVisual";
import {
  updateRelicSpells,
  reduceRelicSpellCooldowns,
} from "@/lib/relicSpellSystem";
import { AbsorbedPowerBars } from "@/components/AbsorbedPowerBars";
import { startCreatureAbsorptionDecay } from "@/lib/absorbedPowerSystem";
import {
  canPerformDeliberateAction,
  isFrozen,
  pruneColdEffects,
} from "@/lib/coldEffects";
import {
  AutoAttackProjectile,
  canProjectileHit,
  consumeProjectilePierce,
  createAutoAttackProjectile,
  getAutoAttackCooldownMs,
  projectileElementClass,
  projectileElementAsset,
} from "@/lib/autoAttackProjectile";
import { elementalHitAutoAttackCooldownReductionPercent } from "@/lib/elementalHit";
import { resolveCreatureHit } from "@/lib/damage/resolveHit";
import { applyAutoAttackLifesteal } from "@/lib/damage/lifesteal";
import { startCreatureRegen } from "@/lib/creatureRegenSystem";
import { ALL_RELICS } from "@/lib/relics";
import { getSoulTreeLevelsForCharacter } from "@/lib/progressionTree";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { getBodyAscensionLevelsForCharacter } from "@/lib/bodyAscension";
import {
  equipRelic,
  upgradeRelic,
  restoreRelic,
  triggerRelicEffects,
  updateConditionalRelicEffects,
  updateTimedPeriodicRelicEffects,
  updatePeriodicResourceActions,
  updatePeriodicRelicEffects,
  type ActiveRelicState,
} from "@/lib/relicEffects/runtime";
import {
  reduceSkillCooldowns,
  type ReduceCooldownResult,
} from "@/lib/relicEffects/reduceCooldown";
import { isReduceCooldownAction, subscribeRelicActionResults } from "@/lib/relicEffects/actionEvents";
import {
  enqueueSpellProgram,
  advanceSpellPrograms,
  clearSpellPrograms,
  notifySpellTerrainImpact,
  clipSpellLine,
} from "@/lib/spellPrograms";
import {
  getCreatureSpellRank,
  bindCreatureSpellProgression,
  getPlayerSpellRank,
} from "@/lib/spellRanks";
import { resolveSpellAmount } from "@/lib/spellSystem";
import {
  getBaseSpellCooldown,
  castSpell,
  getSpellCooldown,
  type SpellId,
} from "@/lib/casting";
import {
  createMonsterFromEncounter,
  generateShrineEncounter,
  generateEncounterForLayer,
} from "@/lib/worlds";
import { getCreatureTemplate } from "@/lib/creatures";
import { summonMinions, isMinion, getMinionMetadata, getSummonSkillStatus } from "@/lib/summonSystem";
import { CONDITIONAL_STAT_INTERVAL_MS } from "@/lib/relicEffects/periodic";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { processCreatureDeath } from "@/lib/creatureDeath";
import {
  addReward,
  emptyRoomRewardLedger,
  rewardForMonster,
  type RoomRewardLedger,
} from "@/lib/roomRewards";
import { playInsufficientManaSound, playMasterLevelUpSound, playRelicPickupSound } from "@/lib/sounds";
import {
  beginSpellAchievementBatch,
  DEFAULT_SPELL_ID,
  getUnlockedSpellSlotCount,
  getSpellSlotUnlockText,
  getSpellLoadout,
  recordCreatureKillAllRuns,
  recordSpellAchievement,
} from "@/lib/spellLoadout";
import spellDefinitions from "@/config/spells/index";

type ActorPosition = { x: number; y: number };
type RoomEnemyEntry = {
  creature: Creature;
  creatureId: string;
  level: number;
  activeRelics: Record<string, ActiveRelicState>;
  spec: MonsterEncounterSpec;
  spawnId: string;
  savedPosition?: ActorPosition;
};

type Impact = CombatImpact;
type ResourceFeedback = {
  id: string;
  x: number;
  y: number;
  amount: number;
  displayAmount?: number;
  label?: string;
  kind: "health" | "mana-gain" | "mana-spent" | "shield-gain";
  durationMs: number;
};
type RelicDropObject = {
  id: string;
  relicId: string;
  x: number;
  y: number;
  picked: boolean;
  flying: boolean;
};

function ResourceFeedbackVisual({ feedback }: { feedback: ResourceFeedback }) {
  return (
    <div
      className={`test-resource-feedback test-resource-feedback-${feedback.kind}`}
      style={
        {
          left: feedback.x,
          top: feedback.y,
          "--feedback-duration": `${feedback.durationMs}ms`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <strong>
        {feedback.label ??
          `${feedback.kind === "mana-spent" ? "-" : "+"}${Math.round(feedback.displayAmount ?? feedback.amount)}`}
      </strong>
    </div>
  );
}

function RoomCombat({
  run,
  room,
  onComplete,
  onDefeat,
}: {
  run: Run;
  room: RunRoom;
  onComplete: (savedRun?: Run) => void;
  onDefeat: (savedRun: Run) => void;
}) {
  useEffect(
    () => () => {
      try {
        flushDeferredPersistence();
      } catch (error) {
        console.warn(
          "Achievement flush on combat disposal failed; retained for retry",
          error
        );
      }
    },
    []
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewportSize = useRef({ width: 900, height: 700 });
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => {
      viewportSize.current = {
        width: viewport.clientWidth || 900,
        height: viewport.clientHeight || 700,
      };
    };
    measure();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : undefined;
    observer?.observe(viewport);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  const [environment] = useState<EnvironmentState>(() =>
    room.type === "cache"
      ? createRoomEnvironment(
          `${run.mapSeed}:${room.id}`,
          run.worldId,
          room.type
        )
      : room.environmentState
        ? normalizeRoomEnvironment(room.environmentState)
        : createRoomEnvironment(
            `${run.mapSeed}:${room.id}`,
            run.worldId,
            room.type
          )
  );
  const environmentRef = useRef(environment);
  environmentRef.current = environment;
  const WORLD_WIDTH = environment.plan.width;
  const WORLD_HEIGHT = environment.plan.height;
  const statisticsRef = useRef(normalizeRunStatistics(run.statistics));
  const endingRef = useRef(false),
    outcomeBusy = useRef(false);
  const departurePending = useRef(false);
  useGameplayLeaveProtection(() => !endingRef.current);
  const [master, setMasterState] = useState(() =>
    normalizeMasterProgress(run.masterProgress)
  );
  const [masterLevelBurst, setMasterLevelBurst] = useState(0);
  const masterRef = useRef(master),
    masterPauseRelease = useRef<null | (() => void)>(null),
    masterLevelBurstTimer = useRef<number | null>(null);
  const setMaster = (next: typeof master) => {
    masterRef.current = next;
    setMasterState(next);
  };
  const comebackElapsed = useRef(0),
    comebackTimeBonus = useRef(0);
  const relicDecisionReadyAt = useRef(0);
  useEffect(
    () => () => {
      masterPauseRelease.current?.();
      if (masterLevelBurstTimer.current !== null)
        window.clearTimeout(masterLevelBurstTimer.current);
    },
    []
  );
  const [bossLeaving, setBossLeaving] = useState(false);
  const [outcomeError, setOutcomeError] = useState("");
  const [deathActive, setDeathActive] = useState(false);
  const [defeatSaved, setDefeatSaved] = useState<Run | null>(null);
  const defeatPauseRelease = useRef<null | (() => void)>(null);
  const bossRelicsDeferred = useRef(false);
  useEffect(
    () => () => {
      defeatPauseRelease.current?.();
    },
    []
  );
  const combatStateRef = useRef<BossRoomState | null>(
    !["altar", "shrine", "boss"].includes(room.type)
      ? (room.combatState ?? createBossRoomState())
      : null
  );
  const [shrineState, setShrineState] = useState<ShrineRoomState | null>(() =>
    room.type === "shrine"
      ? (room.shrineState ??
        createShrineRoomState(`${run.mapSeed}:${room.id}`, room.layer))
      : null
  );
  const soulsAllowed = useMemo(
    () => canCollectSouls(getCharacters().find(c => c.id === run.characterId)),
    [run.characterId]
  );
  const canDestroyRelics = useMemo(
    () =>
      getCharacters().find(c => c.id === run.characterId)
        ?.learned_how_to_destroy_relics === true,
    [run.characterId]
  );
  const seenRelicIds = useRef(
    new Set(getCharacters().find(character => character.id === run.characterId)?.seenRelicIds ?? [])
  );
  // Unique encounters reuse normal portal timing, but their roster is frozen in JSON.
  const finiteWaves =
    !!room.uniqueRoomId ||
    (!room.uniqueRoomId && (room.type === "encounter" || room.type === "elite")) ||
    (room.type === "shrine" &&
      (!!shrineState?.wavePlan || !shrineState?.initialized));
  const [wavePlan] = useState(() =>
    finiteWaves
      ? room.uniqueRoomId
        ? createUniqueRoomWavePlan(room.encounter?.uniqueWaves ?? [])
        : shrineState
        ? (shrineState.wavePlan ??
          createShrineWavePlan(
            planShrineGuardians(
              shrineState.definition,
              (
                room.encounter ??
                generateShrineEncounter(
                  run.worldId,
                  room.layer,
                  run.layers.length - 1,
                  run.worldNumber
                )
              )?.monsters ?? []
            )
          ))
        : (combatStateRef.current?.wavePlan ??
          createRoomWavePlan(
            run.worldId,
            run.worldNumber,
            room.layer,
            run.layers.length - 1,
            room.type === "elite",
            room.encounter?.monsters ?? []
          ))
      : undefined
  );
  if (shrineState && wavePlan) shrineState.wavePlan = wavePlan;
  if (combatStateRef.current && wavePlan)
    combatStateRef.current.wavePlan = wavePlan;
  const waveElapsed = useRef(0),
    nextWaveBatch = useRef(0);
  const earlyClearLevelBonus = useRef(0),
    lastEarlyClearBatch = useRef(-1);
  const adaptiveRoom = useRef(createAdaptiveRoomState()),
    adaptiveDueAt = useRef<number | undefined>(undefined);
  const spawnPortals = useRef<SpawnPortal[]>([]);
  const [, setWaveClock] = useState(0);
  const ACTOR_RADIUS = ENVIRONMENT_ACTOR_RADIUS;
  const CAMERA_ZOOM = 0.82;
  const PROJECTILE_LIFETIME_MS = 5000;
  const MONSTER_ATTACK_SPEED_MULTIPLIER = 0.45;
  const SLOT_KEYS = ["RMB", "1 / &", "2 / é", "3 / ”", "4 / ’"];
  const unlockedSpellSlotCount = useMemo(
    () => getUnlockedSpellSlotCount(run.characterId),
    [run.characterId]
  );

  const [altarState, setAltarState] = useState<AltarRoomState | null>(() =>
    room.type === "altar"
      ? room.altarState
        ? migrateAltarRoomState(room.altarState)
        : createAltarRoomState(`${run.mapSeed}:${room.id}`)
      : null
  );
  const altarStateRef = useRef(altarState);
  const bossStateRef = useRef<BossRoomState | null>(
    room.type === "boss" ? (room.bossState ?? createBossRoomState()) : null
  );
  const shrineStateRef = useRef(shrineState);
  const shrineCommitBusy = useRef(false);
  const [roomMessage, setRoomMessage] = useState("");
  const altarCommitBusy = useRef(false);
  const [healthOfferingActive, setHealthOfferingActive] = useState(false);
    const [altarSacrificePulse, setAltarSacrificePulse] = useState(0);
  const healthOfferingActiveRef = useRef(false);
  function setOfferingActive(active: boolean) {
    healthOfferingActiveRef.current = active;
    setHealthOfferingActive(active);
  }
  const roomStorageFault = useRef(false);
  const initialRoomSetupRef = useRef<RunRoom | null>(null);
  const deathCheckpointQueued = useRef(false);
  const altarRuntimeRef = useRef<{
    pulse: (dt: number) => void;
    save: () => void;
  }>({ pulse: () => {}, save: () => {} });
  const ALTAR_POSITION = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
  const SHRINE_POSITION = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };

  const [player] = useState(() => {
    const created = new Creature(
      "player",
      run.playerSnapshot?.stats ?? {},
      undefined,
      "allies"
    );
    if (run.playerSnapshot?.stats)
      created.restoreSerializedState(run.playerSnapshot);
    bindCreatureSpellProgression(created, run.characterId);
    return created;
  });
  const [activePlayerRelics, setActivePlayerRelics] = useState<
    Record<string, ActiveRelicState>
  >(() => {
    const entries: Array<[string, ActiveRelicState]> = [];
    const savedLevels = run.playerSnapshot?.relicLevels ?? {};
    const bodyLevels = run.playerSnapshot
      ? {}
      : getBodyAscensionLevelsForCharacter(run.characterId);
    const soulLevels = run.playerSnapshot
      ? {}
      : getSoulTreeLevelsForCharacter(run.characterId);
    const allLevels = { ...bodyLevels, ...soulLevels, ...savedLevels };
    for (const [relicId, level] of Object.entries(allLevels)) {
      const relic = ALL_RELICS.find(item => item.id === relicId);
      if (!relic || Number(level) <= 0) continue;
      const savedInSnapshot = Object.prototype.hasOwnProperty.call(
        savedLevels,
        relicId
      );
      entries.push([
        relicId,
        savedInSnapshot
          ? restoreRelic(
              player,
              relic,
              Math.min(getRelicMaxLevel(relic), Math.max(1, Number(level) || 1))
            )
          : equipRelic(
              player,
              relic,
              Math.min(getRelicMaxLevel(relic), Math.max(1, Number(level) || 1))
            ),
      ]);
    }
    if (!run.playerSnapshot && run.completedRoomIds.length === 0) {
      player.stats.currentHp = player.stats.maxHp;
      player.stats.currentMana = player.stats.maxMana;
    }
    const equipped = Object.fromEntries(entries);
    // Campaign room entry starts relic cooldowns ready, including periodic
    // spells whose ordinary fresh-equip policy otherwise delays first use.
    for (const active of Object.values(equipped))
      for (const entry of active.effects) {
        if (entry.effect.act === "castSpell")
          entry.spellState = { readyAt: 0, lastCastAt: 0, auras: [] };
      }
    finalizeStackingRestore(player);
    beginStackingRoom(player, room.id);
    player.withResourceReconstruction(() =>
      updatePeriodicRelicEffects(player, equipped)
    );
    return equipped;
  });
  const activePlayerRelicsRef = useRef(activePlayerRelics);
  activePlayerRelicsRef.current = activePlayerRelics;
  const [enemyEntries, setEnemyEntries] = useState<RoomEnemyEntry[]>(() => {
    // Finite room enemies materialize only after their portal warning.
    if (wavePlan) return [];
    const savedEnemies =
      altarState?.enemies ??
      (shrineState?.initialized ? shrineState.enemies : undefined) ??
      (bossStateRef.current?.initialized
        ? bossStateRef.current.enemies
        : undefined) ??
      (combatStateRef.current?.initialized
        ? combatStateRef.current.enemies
        : undefined);
    if (savedEnemies)
      return savedEnemies.map(saved => {
        const spawn = createMonsterFromEncounter({
          ...saved.spec,
          count: 1,
        })[0];
        if (!spawn) throw new Error("Saved room guardian is unavailable");
        // Capture corrected level-scaled native stats before the legacy snapshot overrides them.
        const nativeBase = structuredClone(spawn.creature.baseStats);
        spawn.creature.restoreSerializedState(saved.snapshot);
        const activeRelics = Object.fromEntries(
          saved.spec.relics.flatMap(assignment => {
            const relic = ALL_RELICS.find(
              item => item.id === assignment.relicId
            );
            return relic
              ? [
                  [
                    relic.id,
                    restoreRelic(spawn.creature, relic, assignment.level),
                  ],
                ]
              : [];
          })
        );
        if (saved.spec.hpBalanceVersion !== 203) {
          // Retune legacy native baseline once, preserve current-health proportion;
          // no healing receipt/capacity reward during reconstruction.
          const fraction =
            spawn.creature.stats.maxHp > 0
              ? spawn.creature.stats.currentHp / spawn.creature.stats.maxHp
              : 0;
          spawn.creature.withResourceReconstruction(() => {
            spawn.creature.baseStats.maxHp = nativeBase.maxHp;
            spawn.creature.recalculateStat("maxHp");
          });
          spawn.creature.stats.currentHp = Math.max(
            0,
            Math.min(
              spawn.creature.stats.maxHp,
              spawn.creature.stats.maxHp * fraction
            )
          );
        }
        if (saved.spec.combatBalanceVersion !== MONSTER_BALANCE.version) {
          for (const stat of ["attackDamage", "moveSpeed"] as const) {
            spawn.creature.baseStats[stat] = nativeBase[stat];
            spawn.creature.recalculateStat(stat);
          }
          for (const [element, stats] of Object.entries(nativeBase.elements)) {
            spawn.creature.baseStats.elements[element].flatDamage =
              stats.flatDamage;
            spawn.creature.recalculateStat(`elements.${element}.flatDamage`);
          }
        }
        finalizeStackingRestore(spawn.creature);
        beginStackingRoom(spawn.creature, room.id);
        return {
          creature: spawn.creature,
          creatureId: saved.spec.monsterId,
          level: saved.spec.level,
          activeRelics,
          spec: {
            ...saved.spec,
            hpBalanceVersion: 203,
            combatBalanceVersion: MONSTER_BALANCE.version,
          },
          spawnId: saved.spawnId,
          savedPosition: saved.position,
        };
      });
    const encounter =
      room.encounter ??
      (shrineState
        ? generateShrineEncounter(
            run.worldId,
            room.layer,
            run.layers.length - 1,
            run.worldNumber
          )
        : room.type === "boss"
          ? generateEncounterForLayer(
              run.worldId,
              room.layer,
              run.layers.length - 1,
              "boss",
              run.worldNumber
            )
          : undefined);
    if (room.type === "boss" && !encounter?.monsters.length)
      throw new Error("This boss room has no boss encounter.");
    if (shrineState && !encounter?.monsters.length)
      throw new Error("This shrine has no guardian encounter.");
    const specs =
      shrineState && encounter
        ? planShrineGuardians(shrineState.definition, encounter.monsters)
        : encounter?.monsters;
    return (
      specs?.flatMap((spec, specIndex) =>
        createMonsterFromEncounter(spec).map((entry, index) => {
          beginStackingRoom(entry.creature, room.id);
          if (shrineState && shrineState.definition.guardians.receiveBlessing) {
            applyShrineBlessings(entry.creature, shrineState.blessings);
            fortifyShrineGuardian(
              entry.creature,
              shrineState.definition,
              shrineState.level
            );
          }
          entry.creature.stats.currentHp = entry.creature.stats.maxHp;
          entry.creature.stats.currentMana = entry.creature.stats.maxMana;
          return {
            ...entry,
            creatureId: spec.monsterId,
            level: spec.level,
            spec,
            spawnId: `initial:${specIndex}:${spec.monsterId}:${index}`,
          };
        })
      ) ?? []
    );
  });
  const pressureEnabled = !finiteWaves && room.type === "anomaly";
  const initialEnemyIds = useRef(
    new Set(enemyEntries.map(entry => entry.creature.id))
  );
  const pressureStateRef = useRef(createRoomPressureState());
  const [pressureState, setPressureState] = useState(pressureStateRef.current);
  const enemyEntriesRef = useRef(enemyEntries);
  enemyEntriesRef.current = enemyEntries;
  const enemies = useMemo(
    () => enemyEntries.map(entry => entry.creature),
    [enemyEntries]
  );
  // Lookup membership lazily: pressure changes the ref before React renders.
  const enemyIndexRef = useRef<{
    source: RoomEnemyEntry[];
    entries: Map<string, RoomEnemyEntry>;
  } | null>(null);
  const ownedRelicViews = useRef(
    new WeakMap<
      RoomEnemyEntry,
      {
        source: Record<string, ActiveRelicState>;
        view: Record<string, ActiveRelicState>;
      }
    >()
  );
  const getEnemyEntry = useCallback((id: string) => {
    const source = enemyEntriesRef.current;
    if (enemyIndexRef.current?.source !== source) {
      enemyIndexRef.current = {
        source,
        entries: new Map(source.map(entry => [entry.creature.id, entry])),
      };
    }
    return enemyIndexRef.current.entries.get(id);
  }, []);
  const getOwnedRelics = useCallback(
    (owner: Creature): Record<string, ActiveRelicState> => {
      if (owner === player) return activePlayerRelicsRef.current;
      const entry = getEnemyEntry(owner.id);
      if (!entry) return {};
      let cached = ownedRelicViews.current.get(entry);
      if (!cached || cached.source !== entry.activeRelics) {
        // Preserve existing prefixed keys/order and live ActiveRelicState objects.
        cached = {
          source: entry.activeRelics,
          view: Object.fromEntries(
            Object.entries(entry.activeRelics).map(([id, active]) => [
              `${owner.id}:${id}`,
              active,
            ])
          ),
        };
        ownedRelicViews.current.set(entry, cached);
      }
      return cached.view;
    },
    [player, getEnemyEntry]
  );

  const [, refreshRoom] = useState(0);
  const worldNode = useRef<HTMLDivElement | null>(null);
  const projectActor = useCallback(
    (id: string, node: HTMLButtonElement | null) => {
      if (!node) return;
      const at = positionsRef.current[id];
      if (!at) return;
      const transform = `translate3d(${at.x}px,${at.y}px,0) translate(-50%,-50%)`;
      if (node.style.transform !== transform) node.style.transform = transform;
    },
    []
  );
  const actorNodes = useRef<Record<string, HTMLButtonElement | null>>({});
  const actorRefs = useRef(
    new Map<string, (node: HTMLButtonElement | null) => void>()
  );
  const actorRef = useCallback(
    (id: string) => {
      let callback = actorRefs.current.get(id);
      if (callback) return callback;
      let stop: (() => void) | undefined;
      callback = (node: HTMLButtonElement | null) => {
        stop?.();
        stop = undefined;
        actorNodes.current[id] = node;
        if (node) {
          projectActor(id, node);
          stop = observePortraitHitbox(node);
          seedPortraitHitbox(
            node,
            positionsRef.current[id] ?? { x: 0, y: 0 },
            CAMERA_ZOOM
          );
        } else {
          delete actorNodes.current[id];
          actorRefs.current.delete(id);
        }
      };
      actorRefs.current.set(id, callback);
      return callback;
    },
    [projectActor]
  );
  const positionsRef = useRef<Record<string, ActorPosition>>({});
  const cameraRef = useRef({ x: 0, y: 0 });
  const projectWorldRef = useCallback((node: HTMLDivElement | null) => {
    worldNode.current = node;
    if (!node) return;
    node.style.transform = `scale(${CAMERA_ZOOM}) translate3d(${-cameraRef.current.x}px, ${-cameraRef.current.y}px, 0)`;
    // Child refs may seed before this parent ref applies its initial world scale.
    for (const actor of Object.values(actorNodes.current))
      if (actor) invalidatePortraitHitbox(actor);
  }, []);
  const [projectileStore] = useState(() => new CampaignProjectileStore());
  useEffect(() => () => projectileStore.clear(), [projectileStore]);
  const [selectedRelicOwner, setSelectedRelicOwner] = useState<Creature | null>(
    null
  );
  const [hoveredRelicLevel, setHoveredRelicLevel] = useState<number>();
  const [hoveredEquippedRelic, setHoveredEquippedRelic] = useState<
    (typeof ALL_RELICS)[number] | null
  >(null);
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [resourceFeedback, setResourceFeedback] = useState<ResourceFeedback[]>(
    []
  );
  const lastPlayerAttackRef = useRef(0);
  const lastPlayerSpellRef = useRef(0);
  const [spellLoadout] = useState<Array<string | null>>(() =>
    getSpellLoadout(run.characterId)
  );
  const spellCooldownsRef = useRef<Record<string, number>>({});
  const [cooldownReductionPulses, setCooldownReductionPulses] = useState<
    Record<number, number>
  >({});
  const lastUsedSkillKey = useRef<Record<string, string>>({});
  const dodgeEventsHandled = useRef(new Set<string>());
  const mouseAttackHeld = useRef(false);
  const [combatStarted, setCombatStarted] = useState(room.type === "altar");
  const [countdown, setCountdown] = useState(3);
  const nextEnemyAttack = useRef<Record<string, number>>({});
  const enemyIntents = useRef(new Map<string, EnemyIntent>());
  const nextEnemySpell = useRef<Record<string, number>>({});
  // Boss defenses may interrupt this lock; only hostile boss abilities share it.
  const nextBossOffense = useRef<Record<string, number>>({});
  const nextBossSkill = useRef<Record<string, Record<string, number>>>({});
  const keys = useRef(new Set<string>());
  const pause = useGamePause(() => {
    keys.current.clear();
    mouseAttackHeld.current = false;
  });
  const projectileTargets = useRef(new Set<string>());
  const deadCreatureIds = useRef(new Set<string>());
  const [deadRevision, setDeadRevision] = useState(0);
  const rewardLedgerRef = useRef<RoomRewardLedger>(
    altarState?.ledger ??
      shrineState?.ledger ??
      bossStateRef.current?.ledger ??
      combatStateRef.current?.ledger ??
      emptyRoomRewardLedger()
  );
  const [rewardLedger, setRewardLedger] = useState<RoomRewardLedger>(
    () =>
      altarState?.ledger ??
      shrineState?.ledger ??
      bossStateRef.current?.ledger ??
      combatStateRef.current?.ledger ??
      emptyRoomRewardLedger()
  );
  const rewardsAppliedRef = useRef(
    altarState?.rewardsClaimed ??
      shrineState?.rewardsClaimed ??
      bossStateRef.current?.rewardsClaimed ??
      combatStateRef.current?.rewardsClaimed ??
      false
  );
  const [relicDrops, setRelicDropsState] = useState<RelicDropObject[]>(
    () =>
      (
        altarState?.drops ??
        shrineState?.drops ??
        bossStateRef.current?.drops ??
        combatStateRef.current?.drops
      )?.map(drop => ({ ...drop, flying: false })) ?? []
  );
  const [cacheChestOpened, setCacheChestOpened] = useState(false);
  const pickupCollector = useRef<(kind: PickupKind, amount: number) => void>(
    () => {}
  );
  const [pickupField] = useState(
    () =>
      new CombatPickupField(
        (kind, amount) => pickupCollector.current(kind, amount),
        () => soulsAllowed
      )
  );
  const [pickupRevision, setPickupRevision] = useState(0);
  // This is run progress, not a room-only reward: an unfinished shard carries
  // through checkpoints and is released as whole shards on a hostile death.
  const pendingDamageBlood = useRef(run.bloodShardsAccumulated ?? 0);
  function spawnBloodNearDefeatedMonster(
    amount: number,
    dropPoint: { x: number; y: number }
  ) {
    if (!(amount > 0)) return;
    const angle = Math.random() * Math.PI * 2;
    const pos = safeEnvironmentPoint(
      {
        x: dropPoint.x + Math.cos(angle) * (32 + Math.random() * 40),
        y: dropPoint.y + Math.sin(angle) * (32 + Math.random() * 40),
      },
      environmentRef.current,
      12
    );
    pickupField.spawn("bloodShards", amount, pos, gameClock.now());
  }
  function releaseDamageBloodAtDefeatedMonster(dropPoint: { x: number; y: number }) {
    const amount = Math.floor(pendingDamageBlood.current);
    if (!(amount > 0)) return;
    pendingDamageBlood.current -= amount;
    spawnBloodNearDefeatedMonster(amount, dropPoint);
  }
  pickupCollector.current = (kind, amount) => {
    if (kind === "health")
      player.gainHealth(amount, {
        reason: "generic",
        source: player,
        sourceId: "health-orb",
      });
    else if (kind === "mana") {
      const gained = player.gainMana(amount, {
        reason: "nonRegen",
        sourceId: "mana-orb",
      });
      if (gained > 0) addResourceFeedback(player, gained, "mana-gain");
    } else if (kind === "temporaryShield") {
      const gained = addTemporaryShield(
        player,
        amount,
        roomCombatConfig.comeback.shieldDurationSeconds,
        "comeback-pickup"
      );
      if (gained > 0) addResourceFeedback(player, gained, "shield-gain");
    } else {
      rewardLedgerRef.current = addReward(rewardLedgerRef.current, {
        exp: 0,
        bloodShards: kind === "bloodShards" ? amount : 0,
        soulShards: kind === "soulShards" ? amount : 0,
        relicDrops: [],
      });
      setRewardLedger(rewardLedgerRef.current);
    }
    setPickupRevision(n => n + 1);
    refreshRoom(n => n + 1);
  };
  const [relicChoiceId, setRelicChoiceId] = useState<string | null>(null);
  const relicChoiceRef = useRef<string | null>(null),
    relicPauseRelease = useRef<null | (() => void)>(null);
  const skippedRelicDrops = useRef(new Set<string>());
  const relicPrompt = useRef<(id: string) => void>(() => {});
  relicPrompt.current = pickupRelicDrop;
  useEffect(
    () => () => {
      relicPauseRelease.current?.();
    },
    []
  );
  const relicDropsRef = useRef(relicDrops);
  const setRelicDrops = useCallback(
    (
      update:
        | RelicDropObject[]
        | ((current: RelicDropObject[]) => RelicDropObject[])
    ) => {
      const next =
        typeof update === "function" ? update(relicDropsRef.current) : update;
      relicDropsRef.current = next;
      setRelicDropsState(next);
    },
    []
  );
  const [portalOpen, setPortalOpen] = useState(
    room.type === "altar" || room.type === "cache"
  );
  const [clearHintVisible, setClearHintVisible] = useState(false);
  // Not a combat actor: never inserted into positions, hit candidates or reward ledgers.
  const [emptyArenaTarget] = useState(
    () =>
      new Creature(
        "aim-target",
        { maxHp: 1, currentHp: 1 },
        undefined,
        "enemies"
      )
  );
  useEffect(() => {
    if (room.type !== "altar" || !portalOpen) {
      setClearHintVisible(false);
      return;
    }
    setClearHintVisible(true);
    const timer = gameClock.setTimeout(() => setClearHintVisible(false), 4000);
    return () => gameClock.clearTimeout(timer);
  }, [room.type, portalOpen]);
  const [rewardWindowOpen, setRewardWindowOpen] = useState(
    altarState?.closed ?? false
  );
  const lastAimWorldPoint = useRef<ActorPosition>({
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
  });

  const combatEnabledRef = useRef(false);
  combatEnabledRef.current =
    combatStarted && !rewardWindowOpen && !endingRef.current && !pause.paused;
  useEffect(
    () =>
      bindRelicRoomRewards(player, {
        roomType: room.type,
        gain: (currency, amount) => {
          if (
            endingRef.current ||
            !combatEnabledRef.current ||
            (currency === "soulShards" && !soulsAllowed)
          )
            return;
          rewardLedgerRef.current = addReward(rewardLedgerRef.current, {
            exp: 0,
            bloodShards: currency === "bloodShards" ? amount : 0,
            soulShards: currency === "soulShards" ? amount : 0,
            relicDrops: [],
          });
          setRewardLedger(rewardLedgerRef.current);
        },
      }),
    [player, room.type, soulsAllowed]
  );
  useEffect(
    () =>
      subscribeHpLoss(event => {
        if (
          event.creature !== player ||
          event.reason !== "damage" ||
          !combatEnabledRef.current ||
          endingRef.current
        )
          return;
        pendingDamageBlood.current +=
          event.amount / roomCombatConfig.shardDrops.hpLostPerBloodShard;
      }),
    [player]
  );
  useEffect(
    () =>
      observeRunCombat(
        statisticsRef.current,
        room.id,
        player,
        c =>
          c.kind.startsWith("hazard:")
            ? c.kind.slice(7)
            : (getCreatureTemplate(getEnemyEntry(c.id)?.creatureId ?? "")
                ?.name ?? c.kind),
        () => combatEnabledRef.current && !endingRef.current
      ),
    [room.id, player, getEnemyEntry]
  );
  const pickupsRunning = useRef(false);
  pickupsRunning.current = combatStarted && !rewardWindowOpen;
  // Authoritative pickup movement/consumption lives in the room simulation,
  // never in the particle/DOM projection or its animation frame callback.
  useEffect(() => {
    let previous = gameClock.now();
    const timer = gameClock.setInterval(() => {
      const now = gameClock.now(),
        dt = Math.min(80, Math.max(0, now - previous));
      previous = now;
      const p = positionsRef.current[player.id];
      if (
        !p ||
        !pickupsRunning.current ||
        endingRef.current ||
        !player.isAlive()
      )
        return;
      pickupField.step(now, dt, p, {
        x:
          cameraRef.current.x + (viewportSize.current.width - 80) / CAMERA_ZOOM,
        y: cameraRef.current.y + 80 / CAMERA_ZOOM,
      });
      if (
        endingRef.current ||
        !player.isAlive() ||
        relicChoiceRef.current ||
        masterRef.current.pending.length
      )
        return;
      let nearest: RelicDropObject | undefined,
        nearestDistance = Infinity;
      for (const drop of relicDropsRef.current) {
        if (drop.picked) continue;
        const distance = Math.hypot(p.x - drop.x, p.y - drop.y);
        if (distance > roomCombatConfig.relicPickup.rearmDistance)
          skippedRelicDrops.current.delete(drop.id);
        if (
          !skippedRelicDrops.current.has(drop.id) &&
          distance <= roomCombatConfig.relicPickup.range &&
          distance < nearestDistance &&
          ALL_RELICS.some(r => r.id === drop.relicId)
        ) {
          nearest = drop;
          nearestDistance = distance;
        }
      }
      if (nearest && !seenRelicIds.current.has(nearest.relicId))
        relicPrompt.current(nearest.id);
    }, 16);
    return () => gameClock.clearInterval(timer);
  }, [player, pickupField]);
  const combatCreatures = useMemo(
    () => [player, ...enemies],
    [player, enemies]
  );
  const worldPosition = useCallback(
    (c: Creature) => positionsRef.current[c.id],
    []
  );
  const worldPortrait = useCallback(
    (c: Creature) =>
      c === player
        ? "/creatures/player.svg"
        : getCreatureTemplate(getEnemyEntry(c.id)?.creatureId ?? "")?.picture,
    [player, getEnemyEntry]
  );
  useEffect(() => {
    if (room.type !== "altar" && room.type !== "shrine") return;
    let before = "";
    const timer = gameClock.setInterval(() => {
      const at = positionsRef.current[player.id];
      if (!at) return;
      const next = `${Math.hypot(at.x - ALTAR_POSITION.x, at.y - ALTAR_POSITION.y) <= 220}:${Math.hypot(at.x - SHRINE_POSITION.x, at.y - SHRINE_POSITION.y) <= (shrineStateRef.current?.definition.claim.range ?? 0)}`;
      if (next !== before) {
        before = next;
        refreshRoom(n => n + 1);
      }
    }, 250);
    return () => gameClock.clearInterval(timer);
  }, [player, room.type]);
  const livingEnemies = enemies.filter(
    enemy => enemy.isAlive() && !deadCreatureIds.current.has(enemy.id)
  );
  const allSpawnsReleased =
    (!wavePlan || nextWaveBatch.current >= wavePlan.batches.length) &&
    spawnPortals.current.length === 0;
  const allEnemiesDefeated =
    allSpawnsReleased &&
    (enemyEntries.length > 0 ||
      room.type === "anomaly" ||
      !!bossStateRef.current?.initialized ||
      !!combatStateRef.current?.initialized) &&
    enemyEntries.filter(entry => !isMinion(entry.creature)).every(
      entry =>
        deadCreatureIds.current.has(entry.creature.id) ||
        !entry.creature.isAlive()
    );

  const updateCamera = useCallback((playerPosition: ActorPosition) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const viewW = viewportSize.current.width / CAMERA_ZOOM;
    const viewH = viewportSize.current.height / CAMERA_ZOOM;
    const maxX = Math.max(0, WORLD_WIDTH - viewW);
    const nextCamera = {
      x: Math.max(0, Math.min(maxX, playerPosition.x - viewW / 2)),
      y: Math.max(
        0,
        Math.min(WORLD_HEIGHT - viewH, playerPosition.y - viewH / 2)
      ),
    };
    cameraRef.current = nextCamera;
    if (worldNode.current) {
      const transform = `scale(${CAMERA_ZOOM}) translate3d(${-nextCamera.x}px, ${-nextCamera.y}px, 0)`;
      if (worldNode.current.style.transform !== transform)
        worldNode.current.style.transform = transform;
    }
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const centerY = WORLD_HEIGHT / 2;
    const enemySpacing = 190;
    const initial: Record<string, ActorPosition> = {
      [player.id]:
        altarStateRef.current?.playerPosition ??
        shrineStateRef.current?.playerPosition ??
        bossStateRef.current?.playerPosition ??
        combatStateRef.current?.playerPosition ??
        (room.type === "altar"
          ? { x: WORLD_WIDTH / 2 + 140, y: centerY + 120 }
          : shrineState
            ? { x: WORLD_WIDTH / 2 + 480, y: centerY + 60 }
            : environment.plan.start),
    };
    enemyEntries.forEach((entry, index) => {
      const offset = (index - (enemyEntries.length - 1) / 2) * enemySpacing;
      const angle = (index / Math.max(1, enemyEntries.length)) * Math.PI * 2;
      initial[entry.creature.id] =
        entry.savedPosition ??
        (shrineState
          ? {
              x: SHRINE_POSITION.x + Math.cos(angle) * 340,
              y: SHRINE_POSITION.y + Math.sin(angle) * 240,
            }
          : {
              x: 560 + (index % 2) * 130,
              y: Math.max(180, Math.min(WORLD_HEIGHT - 180, centerY + offset)),
            });
    });
    // Long rooms distribute threats down the route, rather than a single starting cluster.
    if (environment.plan.layoutId === "long-hall" && !room.combatState) {
      enemyEntries.forEach((entry, index) => {
        if (!entry.savedPosition)
          initial[entry.creature.id] = {
            x: WORLD_WIDTH * (index % 2 ? 0.68 : 0.32),
            y:
              WORLD_HEIGHT *
              (0.25 + 0.43 * (index / Math.max(1, enemyEntries.length - 1))),
          };
      });
    }
    for (const id of Object.keys(initial))
      initial[id] = safeEnvironmentPoint(
        initial[id],
        environmentRef.current,
        ACTOR_RADIUS
      );
    positionsRef.current = initial;
    for (const [id, node] of Object.entries(actorNodes.current))
      projectActor(id, node);
    refreshRoom(n => n + 1);
    updateCamera(initial[player.id]);
    // Dynamic wave additions own their spawn positions; never reset existing actors.
  }, [player.id, updateCamera, projectActor]);

  useEffect(() => {
    keys.current.clear();
    if (room.type === "altar") {
      setCountdown(0);
      setCombatStarted(true);
      return;
    }
    let remaining = 3;
    setCountdown(remaining);
    setCombatStarted(false);
    keys.current.clear();
    const timer = gameClock.setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        gameClock.clearInterval(timer);
        setCombatStarted(true);
      }
    }, 1000);
    return () => gameClock.clearInterval(timer);
  }, [room.id, room.type]);

  const programOwners = useMemo(() => new Set<Creature>(), [room.id, player]);
  for (const owner of [player, ...enemies]) programOwners.add(owner);
  // Roster additions must not cancel a living storm: new enemies can enter it.
  useEffect(
    () => () => {
      for (const owner of programOwners) {
        clearSpellPrograms(owner);
        clearPeriodicAuras(owner);
        clearSpatialSkill(owner);
        clearSpellStatBuffs(owner);
      }
    },
    [programOwners]
  );

  useEffect(() => {
    const context = {
      equipment: {
        get: (c: Creature) =>
          c === player
            ? activePlayerRelicsRef.current
            : (getEnemyEntry(c.id)?.activeRelics ?? {}),
        replace: (c: Creature, next: Record<string, ActiveRelicState>) => {
          if (c === player) {
            activePlayerRelicsRef.current = next;
            setActivePlayerRelics(next);
          } else {
            const entry = getEnemyEntry(c.id);
            if (entry) {
              entry.activeRelics = next;
              setEnemyEntries(current => [...current]);
            }
          }
        },
      },
      creatures: () => [
        player,
        ...enemyEntriesRef.current.map(e => e.creature),
      ],
      spawnMinions: (caster: Creature, point: ActorPosition, program: any, rank: number) => {
        const spawned = summonMinions(caster, program.skill, rank, room.layer, program.mode ?? "aggressive", [], caster.team);
        if (!spawned.length) return spawned;
        const additions: RoomEnemyEntry[] = spawned.map((entry, index) => {
          beginStackingRoom(entry.creature, room.id);
          const at = safeEnvironmentPoint(
            { x: point.x + (index - (spawned.length - 1) / 2) * ACTOR_RADIUS * 2.2, y: point.y },
            environmentRef.current,
            ACTOR_RADIUS,
          );
          positionsRef.current[entry.creature.id] = at;
          return {
            creature: entry.creature,
            creatureId: program.skill.creatureId,
            level: room.layer,
            activeRelics: entry.activeRelics,
            spec: { monsterId: program.skill.creatureId, level: room.layer, count: 1, role: "normal", relics: [] },
            spawnId: `minion:${caster.id}:${program.skill.id}:${entry.creature.id}`,
            savedPosition: at,
          };
        });
        enemyEntriesRef.current = [...enemyEntriesRef.current, ...additions];
        setEnemyEntries(enemyEntriesRef.current);
        return spawned;
      },
      unitsPerMeter: ACTOR_RADIUS * 2,
      position: (c: Creature) => positionsRef.current[c.id],
      bounds: (c: Creature) => {
        const p = positionsRef.current[c.id];
        return p
          ? getPortraitWorldBounds(actorNodes.current[c.id], p, CAMERA_ZOOM)
          : undefined;
      },
      relocate: (c: Creature, to: ActorPosition) => {
        const next = safeEnvironmentPoint(
          to,
          environmentRef.current,
          ACTOR_RADIUS
        );
        positionsRef.current[c.id] = next;
        return next;
      },
      movementSpeed: (c: Creature) =>
        c === player
          ? Math.max(0, c.stats.moveSpeed) * 82
          : enemyMovementSpeed(c.stats.moveSpeed),
      move: (c: Creature, to: ActorPosition) => {
        const from = positionsRef.current[c.id];
        if (!from) return to;
        const next = moveInEnvironment(
          from,
          to,
          environmentRef.current,
          ACTOR_RADIUS
        );
        // A committed body rush stops at cover; never use normal wall-slide steering.
        if (Math.hypot(next.x - to.x, next.y - to.y) > 0.01) return from;
        positionsRef.current[c.id] = next;
        return next;
      },
      dashClipLine: (from: ActorPosition, to: ActorPosition) =>
        clipSpellLine(
          from,
          to,
          (a, b) =>
            segmentHitsObstacle(a, b, environmentRef.current, ACTOR_RADIUS) ||
            b.x < ACTOR_RADIUS ||
            b.y < ACTOR_RADIUS ||
            b.x > environmentRef.current.plan.width - ACTOR_RADIUS ||
            b.y > environmentRef.current.plan.height - ACTOR_RADIUS
        ),
      clipLine: (from: ActorPosition, to: ActorPosition) =>
        clipSpellLine(from, to, (a, b) =>
          segmentHitsObstacle(a, b, environmentRef.current)
        ),
      interrupted: (c: Creature, id: string) => {
        if (c === player) {
          for (let i = 0; i < spellLoadout.length; i++)
            if (spellLoadout[i] === id) spellCooldownsRef.current[i] = 0;
        } else {
          delete nextBossSkill.current[c.id]?.[id];
          nextEnemySpell.current[c.id] = gameClock.now() + 300;
        }
      },
    };
    const stops = [player, ...enemies].map(c => bindSpatialCombat(c, context));
    return () => stops.forEach(stop => stop());
  }, [player, enemies, spellLoadout]);

  const addProjectile = useCallback(
    (
      projectile: AutoAttackProjectile,
      from: ActorPosition,
      aimPoint: ActorPosition,
      now: number
    ) => {
      if (projectile.castOrigin) from = projectile.castOrigin;
      if (enqueueSpellProgram(projectile, from, aimPoint, now)) return;
      if (
        projectile.launchOrigin &&
        projectile.delivery?.origin !== "aboveTarget"
      ) {
        const launch = resolveSpellLaunchGeometry(
          from,
          aimPoint,
          projectile.launchOrigin
        );
        from = launch.from;
        aimPoint = launch.aim;
      }
      if (projectile.delivery?.origin !== "aboveTarget")
        aimPoint = rotateSpellAim(
          from,
          aimPoint,
          projectile.scatterOffsetDegrees
        );
      if (projectile.delivery?.origin === "aboveTarget") {
        from = resolveSpellLaunchGeometry(
          {
            x: aimPoint.x,
            y: aimPoint.y - (projectile.delivery.height ?? 280),
          },
          aimPoint,
          projectile.launchOrigin
        ).from;
      }
      if (
        projectile.delivery?.origin === "aboveTarget" &&
        projectileAutoAimEnabled(projectile)
      )
        aimPoint = rotateSpellAim(
          from,
          aimPoint,
          projectile.scatterOffsetDegrees
        );
      if (projectile.delivery?.direct) from = { ...aimPoint };
      const dx = aimPoint.x - from.x;
      const dy = aimPoint.y - from.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const speedFactor = monsterProjectileSpeedMultiplier(projectile.attacker);
      const projectileSpeed = projectile.speed * 1.2 * speedFactor;
      const maxDistance =
        projectile.speed * 1.2 * (PROJECTILE_LIFETIME_MS / 1000);
      const targeted =
        projectile.delivery !== undefined &&
        projectile.delivery.flight !== "directional";
      const to = targeted
        ? { ...aimPoint }
        : {
            x: from.x + (dx / length) * maxDistance,
            y: from.y + (dy / length) * maxDistance,
          };
      projectileStore.add({
        id: projectile.id,
        projectile: { ...projectile, aimPoint },
        from: { ...from },
        to,
        createdAt:
          now +
          (projectile.delivery?.delayMs ?? 0) +
          (projectile.launchDelayMs ?? 0),
        duration: targeted
          ? projectile.delivery?.direct
            ? 1
            : Math.max(80, (length / projectileSpeed) * 1000)
          : PROJECTILE_LIFETIME_MS / speedFactor,
      });
    },
    [projectileStore]
  );

  const screenPointForCreature = useCallback((creature: Creature) => {
    const pos = positionsRef.current[creature.id];
    return pos
      ? {
          x: (pos.x - cameraRef.current.x) * CAMERA_ZOOM,
          y: (pos.y - cameraRef.current.y) * CAMERA_ZOOM,
        }
      : { x: 0, y: 0 };
  }, []);

  const addHealingBurst = useCallback((creature: Creature, amount: number) => {
    if (amount > 0)
      requestResourceParticles({ owner: creature, kind: "health" });
  }, []);

  const addResourceFeedback = useCallback(
    (
      creature: Creature,
      amount: number,
      kind: ResourceFeedback["kind"],
      displayAmount = amount,
      label?: string
    ) => {
      if (amount <= 0 && !label) return;
      if (
        creature !== player &&
        (kind === "mana-gain" || kind === "mana-spent")
      )
        return;
      if (amount > 0 && (kind === "mana-gain" || kind === "shield-gain"))
        requestResourceParticles({ owner: creature, kind });
      const point = screenPointForCreature(creature);
      const id = `${creature.id}-${kind}-${gameClock.wallNow()}-${Math.random()}`;
      const durationMs = kind === "health" ? 900 : 720;
      setResourceFeedback(current => [
        ...current.slice(-31),
        {
          id,
          x: point.x,
          y: point.y,
          amount,
          displayAmount,
          label,
          kind,
          durationMs,
        },
      ]);
      gameClock.setTimeout(
        () =>
          setResourceFeedback(current =>
            current.filter(item => item.id !== id)
          ),
        durationMs + 80
      );
    },
    [screenPointForCreature, player]
  );

  // One presentation owner for every actual-healing receipt, including triggered
  // spells and aura pulses. Callers must not also print their returned HP gain.
  useEffect(
    () =>
      subscribeHealing(event => {
        if (
          !Number.isFinite(event.healing) ||
          (event.creature !== player && !enemies.includes(event.creature))
        )
          return;
        // Regeneration remains real gameplay, but never spawns monster +N labels/bursts.
        if (event.creature !== player && event.reason === "regen") return;
        const label = getSpellHealingFeedback(event);
        if (event.healing > 0) {
          addHealingBurst(event.creature, event.healing);
          addResourceFeedback(event.creature, event.healing, "health");
        } else if (label)
          addResourceFeedback(event.creature, 0, "health", 0, label);
      }),
    [player, enemies, addHealingBurst, addResourceFeedback]
  );

  useEffect(
    () =>
      subscribeManaSpent(event => {
        if (event.creature !== player && !enemies.includes(event.creature))
          return;
        if (event.creature === player)
          recordSpellAchievement("manaSpentThisRun", event.amount);
        addResourceFeedback(event.creature, event.amount, "mana-spent");
      }),
    [player, enemies, addResourceFeedback]
  );

  const applyCooldownAction = useCallback(
    (owner: Creature, result: ReduceCooldownResult) => {
      const now = gameClock.now();
      const owned = getOwnedRelics(owner);
      reduceRelicSpellCooldowns(
        owned,
        result,
        lastUsedSkillKey.current[owner.id] ?? null
      );
      if (owner === player) {
        const unlockedSlots = getUnlockedSpellSlotCount(run.characterId);
        const available = spellLoadout.flatMap((spellId, index) =>
          spellId && index < unlockedSlots
            ? [
                {
                  key: String(index),
                  slot: index + 1,
                  spellId,
                  baseCooldownSeconds: getBaseSpellCooldown(
                    owner,
                    spellId as SpellId
                  ),
                },
              ]
            : []
        );
        const next = reduceSkillCooldowns(
          spellCooldownsRef.current,
          available,
          lastUsedSkillKey.current[owner.id] ?? null,
          result,
          now
        );
        const reducedSlots = available.flatMap(({ key }) =>
          next[key]! < (spellCooldownsRef.current[key] ?? 0)
            ? [Number(key)]
            : []
        );
        spellCooldownsRef.current = next;
        if (reducedSlots.length)
          setCooldownReductionPulses(current => ({
            ...current,
            ...Object.fromEntries(reducedSlots.map(slot => [slot, now])),
          }));
      } else {
        const entry = getEnemyEntry(owner.id);
        const skills = getMonsterSpellPlan(
          entry?.creatureId ?? "",
          room.type === "boss"
        ).map((skill, index) => ({
          key: skill.spellId,
          slot: index + 1,
          spellId: skill.spellId,
          baseCooldownSeconds: getBaseSpellCooldown(owner, skill.spellId),
        }));
        nextBossSkill.current[owner.id] = reduceSkillCooldowns(
          nextBossSkill.current[owner.id] ?? {},
          skills,
          lastUsedSkillKey.current[owner.id] ?? null,
          result,
          now
        );
      }
    },
    [
      player,
      spellLoadout,
      run.characterId,
      room.type,
      activePlayerRelics,
      getOwnedRelics,
      getEnemyEntry,
    ]
  );

  useEffect(
    () => subscribeRelicActionResults(({ creature, result }) => {
      if (!isReduceCooldownAction(result)) return;
      if (creature !== player && !enemies.includes(creature)) return;
      applyCooldownAction(creature, result);
    }),
    [player, enemies, applyCooldownAction]
  );

  const processDodgeRelics = useCallback(
    (owner: Creature, projectileId: string) => {
      const eventId = `${owner.id}:${projectileId}`;
      if (dodgeEventsHandled.current.has(eventId)) return;
      dodgeEventsHandled.current.add(eventId);
      const ownedRelics = getOwnedRelics(owner);
      const beforeMana = owner.stats.currentMana;
      for (const result of triggerRelicEffects(owner, ownedRelics, "onDodge")) {
        if (result.kind === "reduceCooldown")
          applyCooldownAction(owner, result);
      }
      const manaGained = owner.stats.currentMana - beforeMana;
      if (manaGained > 0) addResourceFeedback(owner, manaGained, "mana-gain");
    },
    [
      player,
      activePlayerRelics,
      getOwnedRelics,
      applyCooldownAction,
      addResourceFeedback,
    ]
  );

  // Fire onDash relic effects whenever the player successfully starts a dash.
  useEffect(
    () =>
      subscribeDashStarted((creature) => {
        if (creature !== player || !combatEnabledRef.current) return;
        const ownedRelics = activePlayerRelicsRef.current;
        const beforeMana = player.stats.currentMana;
        for (const result of triggerRelicEffects(player, ownedRelics, "onDash")) {
          if (result.kind === "reduceCooldown")
            applyCooldownAction(player, result);
        }
        const manaGained = player.stats.currentMana - beforeMana;
        if (manaGained > 0) addResourceFeedback(player, manaGained, "mana-gain");
      }),
    [player, applyCooldownAction, addResourceFeedback]
  );

  const processAutoAttackRelics = useCallback(
    (
      attacker: Creature,
      target: Creature,
      relicMap: Record<string, ActiveRelicState>,
      aimPoint?: ActorPosition
    ) => {
      attacker.recordAutoAttack(target);
      if (attacker === player) {
        const reduction =
          (getSpellCooldown(player, "elemental-hit") *
            1000 *
            elementalHitAutoAttackCooldownReductionPercent(player)) /
          100;
        if (reduction > 0) {
          const next = { ...spellCooldownsRef.current };
          for (
            let slotIndex = 0;
            slotIndex < spellLoadout.length;
            slotIndex++
          ) {
            const spellId =
              spellLoadout[slotIndex] ??
              (slotIndex === 0 ? DEFAULT_SPELL_ID : null);
            if (spellId !== "elemental-hit") continue;
            next[slotIndex] = Math.max(
              gameClock.now(),
              (next[slotIndex] ?? gameClock.now()) - reduction
            );
          }
          spellCooldownsRef.current = next;
        }
      }
      const results = triggerRelicEffects(
        attacker,
        relicMap,
        "onAutoAttack",
        1
      );
      for (const result of results) {
        if (result.kind === "reduceCooldown") {
          applyCooldownAction(attacker, result);
          continue;
        }
        if (result.kind !== "extraAutoAttack") continue;
        gameClock.setTimeout(() => {
          if (!attacker.isAlive() || !target.isAlive()) return;
          attacker.recordAutoAttack(target);
          const from = positionsRef.current[attacker.id];
          const projectile = createAutoAttackProjectile(
            attacker,
            target,
            aimPoint ?? positionsRef.current[target.id]
          );
          if (attacker === player && aimPoint)
            projectile.homingTargetMode = "nearest";
          if (from)
            addProjectile(
              projectile,
              from,
              projectile.aimPoint ?? positionsRef.current[target.id] ?? from,
              gameClock.now()
            );
        }, result.delayMs);
      }
    },
    [addProjectile, applyCooldownAction, player]
  );

  const fireProjectile = useCallback(
    (
      attacker: Creature,
      target: Creature,
      now: number,
      spell = false,
      aimPoint?: ActorPosition
    ) => {
      requestActionInterruption(attacker, spell ? "cast" : "attack");
      const livePositions = positionsRef.current;
      const from = livePositions[attacker.id];
      const to = aimPoint ?? livePositions[target.id];
      if (
        !from ||
        !to ||
        !canPerformDeliberateAction(attacker) ||
        isSpatialBusy(attacker)
      )
        return;
      if (!spell) {
        const relicMap = getOwnedRelics(attacker);
        processAutoAttackRelics(attacker, target, relicMap, to);
      }
      const launched = spell
        ? (castSpell(
            attacker,
            "elemental-hit",
            target,
            to,
            undefined,
            attacker === player && aimPoint ? "nearest" : "locked"
          ).projectiles ?? [])
        : [createAutoAttackProjectile(attacker, target, to)];
      for (const projectile of launched) {
        if (attacker === player && aimPoint)
          projectile.homingTargetMode = "nearest";
        addProjectile(projectile, from, projectile.aimPoint ?? to, now);
      }
    },
    [
      getOwnedRelics,
      activePlayerRelics,
      addProjectile,
      player,
      processAutoAttackRelics,
    ]
  );

  const findNearestEnemy = useCallback(() => {
    const p = positionsRef.current[player.id];
    if (!p) return null;
    return enemies
      .filter(enemy => enemy.isAlive())
      .reduce<{ enemy: Creature; distance: number } | null>((best, enemy) => {
        const e = positionsRef.current[enemy.id];
        if (!e) return best;
        const distance = Math.hypot(p.x - e.x, p.y - e.y);
        return !best || distance < best.distance ? { enemy, distance } : best;
      }, null);
  }, [enemies, player.id]);

  const playerAttack = useCallback(
    (now: number) => {
      if (
        gameClock.isPaused() ||
        endingRef.current ||
        !canPerformDeliberateAction(player)
      )
        return;
      requestActionInterruption(player, "attack");
      if (isSpatialBusy(player)) return;
      const target = findNearestEnemy();
      if (!target || now < lastPlayerAttackRef.current) return;
      fireProjectile(
        player,
        target.enemy,
        now,
        false,
        lastAimWorldPoint.current
      );
      const nextReady = now + getAutoAttackCooldownMs(player);
      lastPlayerAttackRef.current = nextReady;
    },
    [findNearestEnemy, fireProjectile, player]
  );

  const playerSpell = useCallback(
    (now: number, slotIndex = 0) => {
      if (
        gameClock.isPaused() ||
        endingRef.current ||
        !combatStarted ||
        !canPerformDeliberateAction(player) ||
        rewardWindowOpen
      )
        return;
      requestActionInterruption(player, "cast");
      if (
        slotIndex < 0 ||
        slotIndex >= getUnlockedSpellSlotCount(run.characterId)
      )
        return;
      const spellId =
        spellLoadout[slotIndex] ?? (slotIndex === 0 ? DEFAULT_SPELL_ID : null);
      if (!spellId || !canPlayerEquipSpell(spellId)) return;
      const target = findNearestEnemy();
      const readyAt = spellCooldownsRef.current[slotIndex] ?? 0;
      if (now < readyAt) return;
      const from = positionsRef.current[player.id];
      if (!from) return;
      const definition = (spellDefinitions as Record<string, any>)[spellId];
      if (!definition) return;
      const beforeHp = player.stats.currentHp;
      // Direct other-creature spells choose the living enemy nearest the cursor,
      // rather than inheriting instant self-support targeting.
      const directTarget =
        definition.targeting?.mode === "otherCreature"
          ? enemies
              .filter(e => e.isAlive())
              .reduce<Creature | undefined>((best, e) => {
                const at = positionsRef.current[e.id],
                  old = best && positionsRef.current[best.id],
                  aim = lastAimWorldPoint.current;
                return at &&
                  (!old ||
                    Math.hypot(at.x - aim.x, at.y - aim.y) <
                      Math.hypot(old.x - aim.x, old.y - aim.y))
                  ? e
                  : best;
              }, undefined)
          : undefined;
      const castTarget =
        definition.targeting?.mode === "otherCreature"
          ? (directTarget ?? emptyArenaTarget)
          : definition.type === "instant"
            ? player
            : (target?.enemy ?? emptyArenaTarget);
      const result = castSpell(
        player,
        spellId as any,
        castTarget,
        lastAimWorldPoint.current,
        from,
        "nearest"
      );
      if (!result.success) {
        if (result.reason === "insufficient-mana") playInsufficientManaSound();
        return;
      }
      const healing = Math.max(0, player.stats.currentHp - beforeHp);
      if (healing > 0) {
        recordSpellAchievement("healingGainedThisRoom", healing);
      }
      const nextReady = now + getSpellCooldown(player, spellId as any) * 1000;
      lastUsedSkillKey.current[player.id] = String(slotIndex);
      spellCooldownsRef.current = {
        ...spellCooldownsRef.current,
        [slotIndex]: nextReady,
      };
      if (slotIndex === 0) {
        lastPlayerSpellRef.current = nextReady;
      }
      for (const projectile of result.projectiles ?? [])
        addProjectile(
          projectile,
          from,
          projectile.aimPoint ?? lastAimWorldPoint.current,
          now
        );
    },
    [
      addProjectile,
      findNearestEnemy,
      player,
      emptyArenaTarget,
      combatStarted,
      rewardWindowOpen,
      spellLoadout,
      run.characterId,
      enemies,
    ]
  );

  const playerDash = useCallback(() => {
    if (
      gameClock.isPaused() ||
      endingRef.current ||
      !combatStarted ||
      rewardWindowOpen
    )
      return;
    if (tryStartDash(player, lastAimWorldPoint.current)) {
      mouseAttackHeld.current = false;
    }
  }, [player, combatStarted, rewardWindowOpen]);

  const openCacheChest = useCallback(() => {
    if (
      room.type !== "cache" ||
      cacheChestOpened ||
      !nearPlayer(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 170)
    )
      return;
    const pool = ALL_RELICS.filter(
      relic =>
        relic.type === "normal" &&
        relic.tier === "common" &&
        !relic.dropRestricted
    );
    const relic = pool[Math.floor(Math.random() * pool.length)];
    if (!relic) return;
    setCacheChestOpened(true);
    playRelicPickupSound();
    const id = `cache-chest-${crypto.randomUUID()}`;
    gameClock.setTimeout(() => {
      setRelicDrops(current => [
        ...current,
        {
          id,
          relicId: relic.id,
          x: WORLD_WIDTH / 2,
          y: WORLD_HEIGHT / 2 - 30,
          picked: false,
          flying: true,
        },
      ]);
      gameClock.setTimeout(
        () =>
          setRelicDrops(current =>
            current.map(drop =>
              drop.id === id ? { ...drop, flying: false } : drop
            )
          ),
        700
      );
    }, 620);
  }, [room.type, cacheChestOpened, WORLD_WIDTH, WORLD_HEIGHT]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (
        gameClock.isPaused() ||
        !combatStarted ||
        (event.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable=true],.room-combat-overlay,.player-curse-hud,.spell-action-hud"
        )
      )
        return;
      if (event.code === "Space") {
        if (
          event.repeat ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.isComposing ||
          (event.target as HTMLElement).closest("button,a,[role=dialog]")
        )
          return;
        event.preventDefault();
        playerDash();
        return;
      }
      if (["1", "&"].includes(event.key)) {
        playerSpell(gameClock.now(), 1);
        event.preventDefault();
        return;
      }
      if (["2", "é"].includes(event.key)) {
        playerSpell(gameClock.now(), 2);
        event.preventDefault();
        return;
      }
      if (["3", '"', "”"].includes(event.key)) {
        playerSpell(gameClock.now(), 3);
        event.preventDefault();
        return;
      }
      if (["4", "'", "’"].includes(event.key)) {
        playerSpell(gameClock.now(), 4);
        event.preventDefault();
        return;
      }
      if (event.key.toLowerCase() === "e") {
        if (!pickupNearestRelicDrop()) openCacheChest();
        event.preventDefault();
        return;
      }
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "W",
          "A",
          "S",
          "D",
          "z",
          "Z",
          "q",
          "Q",
          "ص",
          "س",
          "ش",
          "ي",
        ].includes(event.key)
      ) {
        keys.current.add(event.key);
        event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [combatStarted, playerSpell, playerDash, openCacheChest]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const updateAim = (event: MouseEvent) => {
      const rect = viewport.getBoundingClientRect();
      lastAimWorldPoint.current = {
        x: cameraRef.current.x + (event.clientX - rect.left) / CAMERA_ZOOM,
        y: cameraRef.current.y + (event.clientY - rect.top) / CAMERA_ZOOM,
      };
    };
    const handleMouseDown = (event: MouseEvent) => {
      if (gameClock.isPaused()) return;
      if (
        (event.target as HTMLElement).closest(
          ".room-altar-object,.altar-panel,.room-shrine-object,.shrine-panel,.room-owned-relics,.player-curse-hud,.spell-action-hud,.room-spell-bar,.room-exit-portal,.room-relic-drop,.room-combat-overlay"
        )
      )
        return;
      updateAim(event);
      if (!combatStarted) return;
      if (event.button === 2) {
        event.preventDefault();
        playerSpell(gameClock.now(), 0);
      } else if (event.button === 0) {
        mouseAttackHeld.current = true;
        playerAttack(gameClock.now());
      }
    };
    const handleMouseUp = (event: MouseEvent) => {
      if (event.button === 0) mouseAttackHeld.current = false;
    };
    const handleMouseLeave = () => {
      mouseAttackHeld.current = false;
    };
    const handleContext = (event: MouseEvent) => event.preventDefault();
    viewport.addEventListener("mousedown", handleMouseDown);
    viewport.addEventListener("mousemove", updateAim);
    viewport.addEventListener("mouseup", handleMouseUp);
    viewport.addEventListener("mouseleave", handleMouseLeave);
    viewport.addEventListener("contextmenu", handleContext);
    return () => {
      viewport.removeEventListener("mousedown", handleMouseDown);
      viewport.removeEventListener("mousemove", updateAim);
      viewport.removeEventListener("mouseup", handleMouseUp);
      viewport.removeEventListener("mouseleave", handleMouseLeave);
      viewport.removeEventListener("contextmenu", handleContext);
    };
  }, [combatStarted, playerAttack, playerSpell]);

  useEffect(() => {
    let raf = 0;
    let last = gameClock.now();

    const loop = (now: number) => {
      const viewport = viewportRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const livePositions = positionsRef.current;
      pruneColdEffects(player);
      for (const enemy of enemies) pruneColdEffects(enemy);
      const liveEnemies = enemies.filter(
        enemy => enemy.isAlive() && !deadCreatureIds.current.has(enemy.id)
      );

      if (
        viewport &&
        combatStarted &&
        !rewardWindowOpen &&
        !endingRef.current &&
        !document.hidden &&
        player.isAlive() &&
        livePositions[player.id]
      ) {
        for (const owner of [player, ...liveEnemies])
          for (const hit of advanceSpatialSkill(owner, now)) {
            const at = hit.aimPoint!;
            addProjectile(hit, at, at, now);
          }
        const p = positionsRef.current[player.id];
        const right =
          keys.current.has("d") ||
          keys.current.has("D") ||
          keys.current.has("ي");
        const left =
          keys.current.has("a") ||
          keys.current.has("A") ||
          keys.current.has("q") ||
          keys.current.has("Q") ||
          keys.current.has("ش");
        const down =
          keys.current.has("s") ||
          keys.current.has("S") ||
          keys.current.has("س");
        const up =
          keys.current.has("w") ||
          keys.current.has("W") ||
          keys.current.has("z") ||
          keys.current.has("Z") ||
          keys.current.has("ص");

        let ax = (right ? 1 : 0) - (left ? 1 : 0);
        let ay = (down ? 1 : 0) - (up ? 1 : 0);

        // Movement remains explicit: idle players do not move automatically.

        if (mouseAttackHeld.current) playerAttack(now);

        if (ax || ay) requestActionInterruption(player, "movement");
        const len = Math.hypot(ax, ay) || 1;
        const speed =
          isFrozen(player) || isSpatialMovementLocked(player)
            ? 0
            : Math.max(0, player.stats.moveSpeed) * 82 * spatialMovementMultiplier(player);
        const desiredPlayer = {
          x: Math.max(
            ACTOR_RADIUS,
            Math.min(WORLD_WIDTH - ACTOR_RADIUS, p.x + (ax / len) * speed * dt)
          ),
          y: Math.max(
            ACTOR_RADIUS,
            Math.min(WORLD_HEIGHT - ACTOR_RADIUS, p.y + (ay / len) * speed * dt)
          ),
        };
        const nextPlayer = moveInEnvironment(
          p,
          desiredPlayer,
          environmentRef.current,
          ACTOR_RADIUS
        );
        positionsRef.current = {
          ...positionsRef.current,
          [player.id]: nextPlayer,
        };
        addMetric(statisticsRef.current, room.id, "combatSeconds", dt);
        if (!player.isAlive()) {
          requestDefeat();
          raf = gameClock.requestAnimationFrame(loop);
          return;
        }

        const neighbors = liveEnemies.flatMap(enemy =>
          livePositions[enemy.id]
            ? [{ id: enemy.id, position: livePositions[enemy.id] }]
            : []
        );
        const separation = createSeparationGrid(neighbors);
        liveEnemies.forEach(enemy => {
          const before = livePositions[enemy.id];
          if (!before || deadCreatureIds.current.has(enemy.id)) return;
          // Player-owned minions orbit their owner while searching, then use
          // the nearest hostile as a normal creature target.
          const minion = getMinionMetadata(enemy);
          if (minion && enemy.team === "allies") {
            const orbitRadius = ACTOR_RADIUS * 7;
            const phase = (Number.parseInt(enemy.id.replace(/\D/g, "").slice(-4) || "0", 10) % 360) * Math.PI / 180;
            const angle = phase + now / 2600;
            const orbitTarget = { x: nextPlayer.x + Math.cos(angle) * orbitRadius, y: nextPlayer.y + Math.sin(angle) * orbitRadius };
            const nearest = liveEnemies.filter(other => other !== enemy && other.team !== enemy.team && other.isAlive() && livePositions[other.id])
              .map(other => ({ other, distance: Math.hypot(livePositions[other.id].x - before.x, livePositions[other.id].y - before.y) }))
              .sort((a, b) => a.distance - b.distance)[0]?.other;
            const target = nearest;
            const destination = target && Math.hypot(livePositions[target.id].x - before.x, livePositions[target.id].y - before.y) < ACTOR_RADIUS * 12
              ? livePositions[target.id]
              : orbitTarget;
            positionsRef.current[enemy.id] = moveInEnvironment(before, stepEnemyMovement({
              id: enemy.id, position: before, target: destination, moveSpeed: enemy.stats.moveSpeed, dt,
              width: WORLD_WIDTH, height: WORLD_HEIGHT, padding: ACTOR_RADIUS, profile: "standard", neighbors: separation.near(before),
            }), environmentRef.current, ACTOR_RADIUS);
            if (target && now >= (nextEnemyAttack.current[enemy.id] ?? 0)) {
              const targetPoint = livePositions[target.id];
              if (targetPoint && !segmentHitsObstacle(positionsRef.current[enemy.id], targetPoint, environmentRef.current)) {
                fireProjectile(enemy, target, now, false, targetPoint);
                nextEnemyAttack.current[enemy.id] = now + getAutoAttackCooldownMs(enemy) / MONSTER_ATTACK_SPEED_MULTIPLIER;
              }
            }
            return;
          }
          if (isSpatialBusy(enemy)) {
            enemyIntents.current.delete(enemy.id);
            return;
          }
          const entry = getEnemyEntry(enemy.id);
          const profile: EnemyMovementProfile =
            room.type === "boss"
              ? "boss"
              : "standard";
          const ranges = getEnemyCombatRanges(profile);
          const held = isFrozen(enemy) || enemyIntents.current.has(enemy.id);
          const waypoint = held
            ? before
            : environmentWaypoint(
                before,
                nextPlayer,
                environmentRef.current,
                ACTOR_RADIUS
              );
          const detour = !held && waypoint !== nextPlayer;
          const desiredEnemy = stepEnemyMovement({
            id: enemy.id,
            position: before,
            target: waypoint,
            moveSpeed: held ? 0 : enemy.stats.moveSpeed,
            dt,
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
            padding: ACTOR_RADIUS,
            profile,
            neighbors: separation.near(before),
            stopDistanceOverride: detour ? 4 : undefined,
          });
          const ep = held
            ? before
            : moveInEnvironment(
                before,
                desiredEnemy,
                environmentRef.current,
                ACTOR_RADIUS
              );
          positionsRef.current[enemy.id] = ep;
          const distance = Math.hypot(nextPlayer.x - ep.x, nextPlayer.y - ep.y);
          const pending = enemyIntents.current.get(enemy.id);
          if (!canPerformDeliberateAction(enemy)) {
            if (pending) {
              enemyIntents.current.delete(enemy.id);
              nextEnemySpell.current[enemy.id] =
                now + ENEMY_INTENT_RULES.failedReleaseRetryMs;
              nextEnemyAttack.current[enemy.id] =
                now + ENEMY_INTENT_RULES.failedReleaseRetryMs;
            }
            return;
          }
          if (pending) {
            if (now < pending.readyAt) return;
            // Reserve before callbacks: no duplicate release if effects re-enter.
            enemyIntents.current.delete(enemy.id);
            const allyHeal =
              pending.spellId &&
              (spellDefinitions[pending.spellId] as any).spatialProgram
                ?.type === "allyHeal";
            const inRange =
              allyHeal || (pending.spellId && pending.shape === "self")
                ? canPlanEnemySpell(enemy, player, pending.spellId!)
                : distance <=
                  (pending.kind === "auto"
                    ? ranges.attackRange
                    : ranges.spellRange);
            const clear =
              allyHeal ||
              pending.shape === "self" ||
              !segmentHitsObstacle(ep, pending.aim, environmentRef.current);
            if (inRange && clear && pending.spellId) {
              const result = castSpell(
                enemy,
                pending.spellId,
                player,
                pending.aim,
                ep
              );
              if (result.success) {
                for (const projectile of result.projectiles ?? [])
                  addProjectile(
                    projectile,
                    ep,
                    projectile.aimPoint ?? pending.aim,
                    now
                  );
                lastUsedSkillKey.current[enemy.id] = pending.spellId;
                const deadlines = nextBossSkill.current[enemy.id] ?? {};
                deadlines[pending.spellId] =
                  now +
                  (getSpellCooldown(enemy, pending.spellId) * 1000) /
                    MONSTER_ATTACK_SPEED_MULTIPLIER;
                nextBossSkill.current[enemy.id] = deadlines;
                const dragonOffense =
                  entry?.creatureId === "dragon" &&
                  (pending.spellId === "dragon-breath" || pending.spellId === "fire-bolt");
                const definition = spellDefinitions[pending.spellId] as any;
                const defensiveCast = definition.targeting?.mode === "self" || definition.spatialProgram?.type === "allyHeal";
                if ((room.type === "boss" || entry?.spec.role === "boss") && !defensiveCast)
                  nextBossOffense.current[enemy.id] = now + 2000;
                nextEnemySpell.current[enemy.id] = dragonOffense
                  ? now
                  : now + BOSS_SPELL_GLOBAL_COOLDOWN_MS;
              } else
                nextEnemySpell.current[enemy.id] =
                  now + ENEMY_INTENT_RULES.failedReleaseRetryMs;
            } else if (inRange && clear && pending.kind === "auto") {
              fireProjectile(enemy, player, now, false, pending.aim);
              nextEnemyAttack.current[enemy.id] =
                now +
                getAutoAttackCooldownMs(enemy) /
                  MONSTER_ATTACK_SPEED_MULTIPLIER;
            } else {
              nextEnemySpell.current[enemy.id] =
                now + ENEMY_INTENT_RULES.failedReleaseRetryMs;
              nextEnemyAttack.current[enemy.id] =
                now + ENEMY_INTENT_RULES.failedReleaseRetryMs;
            }
            return;
          }
          const lineOfSight = !segmentHitsObstacle(
            ep,
            nextPlayer,
            environmentRef.current
          );
          const deadlines = nextBossSkill.current[enemy.id] ?? {};
          const bossCaster = room.type === "boss" || entry?.spec.role === "boss";
          const skill = readyMonsterSkills(
            entry?.creatureId ?? "",
            enemy,
            deadlines,
            now,
            bossCaster
          ).find(s => {
                  const definition = spellDefinitions[s.spellId] as any;
                  const friendly =
                    definition.spatialProgram?.type === "allyHeal" ||
                    definition.targeting?.mode === "self";
                  const offensiveBossSkill = bossCaster && !friendly;
                  if (offensiveBossSkill && now < (nextBossOffense.current[enemy.id] ?? 0))
                    return false;
                  if (now < (nextEnemySpell.current[enemy.id] ?? 0) && !s.castWhenReady && !(bossCaster && friendly))
                    return false;
                  return (
                    (friendly ||
                      (distance <= ranges.spellRange && lineOfSight)) &&
                    canPlanEnemySpell(enemy, player, s.spellId)
                  );
                });
          // Keep existing spell rotation priority; only one deliberate action at once.
          const intent = skill
            ? createEnemyIntent(
                enemy,
                nextPlayer,
                now,
                ACTOR_RADIUS * 2,
                skill.spellId,
                bossCaster
              )
            : now >= (nextEnemyAttack.current[enemy.id] ?? 0) &&
                distance <= ranges.attackRange &&
                lineOfSight
              ? createEnemyIntent(enemy, nextPlayer, now, ACTOR_RADIUS * 2)
              : undefined;
          if (intent) {
            // Keep authoritative windup/aim reservations without any intent UI.
            enemyIntents.current.set(enemy.id, intent);
          }
        });

        for (const [id, node] of Object.entries(actorNodes.current))
          projectActor(id, node);
        updateCamera(nextPlayer);
      }
      publishCombatFrame();

      raf = gameClock.requestAnimationFrame(loop);
    };

    raf = gameClock.requestAnimationFrame(loop);
    return () => gameClock.cancelAnimationFrame(raf);
  }, [
    addProjectile,
    combatStarted,
    enemies,
    fireProjectile,
    player,
    playerAttack,
    room.type,
    updateCamera,
    projectActor,
    rewardWindowOpen,
    getEnemyEntry,
  ]);

  useEffect(() => {
    // Resource bars sample their own live state; decay still runs unchanged.
    const stops = [player, ...enemies].map(creature =>
      startCreatureAbsorptionDecay(creature)
    );
    return () => stops.forEach(stop => stop());
  }, [enemies, player]);

  useEffect(() => {
    const stopPlayerRegen = startCreatureRegen(player, {
      onHealthGained: amount => {
        recordSpellAchievement("healingRegeneratedThisRun", amount);
        recordSpellAchievement("healingGainedThisRoom", amount);
      },
      onManaGained: amount => {
        addResourceFeedback(player, amount, "mana-gain");
      },
    });
    return stopPlayerRegen;
  }, [addResourceFeedback, player]);

  useEffect(() => {
    // Resource bars observe live state locally: no room redraw/popups for Mana regen.
    const enemyStops = enemies.map(enemy => startCreatureRegen(enemy));
    return () => {
      enemyStops.forEach(stop => stop());
    };
  }, [addResourceFeedback, enemies, player]);

  useEffect(() => {
    let raf = 0;
    let lastPeriodic = gameClock.now();
    let lastConditional = lastPeriodic;
    let previousFrame = lastPeriodic;
    const loop = (now: number) => {
      const finishAchievements = beginSpellAchievementBatch();
      try {
        if (
          endingRef.current ||
          !player.isAlive() ||
          rewardWindowOpen ||
          document.hidden
        ) {
          previousFrame = now;
          raf = gameClock.requestAnimationFrame(loop);
          return;
        }
        const frameDelta = Math.max(0, now - previousFrame);
        previousFrame = now;
        if (combatStarted && !document.hidden && !endingRef.current) {
          for (const owner of [player, ...enemies])
            advanceStackingTime(owner, frameDelta / 1000);
        }
        if (now - lastConditional >= CONDITIONAL_STAT_INTERVAL_MS) {
          lastConditional = now;
          if (combatStarted && !document.hidden) {
            const combat = {
              creatures: [player, ...enemies],
              unitsPerMeter: ACTOR_RADIUS * 2,
              position: (creature: Creature) =>
                positionsRef.current[creature.id],
            };
            for (const owner of combat.creatures.filter(
              c => c.isAlive() && !deadCreatureIds.current.has(c.id)
            )) {
              const owned = getOwnedRelics(owner);
              const casts = updateRelicSpells(owner, owned, combat, key => {
                lastUsedSkillKey.current[owner.id] = key;
              });
              for (const projectile of casts) {
                const to =
                    projectile.aimPoint ?? combat.position(projectile.target),
                  from = combat.position(owner);
                if (from && to) addProjectile(projectile, from, to, now);
              }
            }
          }
          let changed = updateConditionalRelicEffects(
            player,
            activePlayerRelics
          );
          if (updateTimedPeriodicRelicEffects(player, activePlayerRelics, now)) changed = true;
          for (const enemy of enemies.filter(
            item => item.isAlive() && !deadCreatureIds.current.has(item.id)
          )) {
            const owned = getOwnedRelics(enemy);
            if (updateConditionalRelicEffects(enemy, owned)) changed = true;
            if (updateTimedPeriodicRelicEffects(enemy, owned, now)) changed = true;
          }
          if (changed) refreshRoom(n => n + 1);
        }
        if (now - lastPeriodic >= 1000) {
          lastPeriodic = now;
          updatePeriodicRelicEffects(player, activePlayerRelics, 1);
          updatePeriodicResourceActions(player);
          enemies
            .filter(
              enemy => enemy.isAlive() && !deadCreatureIds.current.has(enemy.id)
            )
            .forEach(enemy => {
              updatePeriodicRelicEffects(enemy, getOwnedRelics(enemy), 1);
              updatePeriodicResourceActions(enemy);
            });
        }

        if (combatStarted) {
          const combat = {
            creatures: [player, ...enemies],
            unitsPerMeter: ACTOR_RADIUS * 2,
            position: (c: Creature) => positionsRef.current[c.id],
            isBlocked: (from: ActorPosition, to: ActorPosition) =>
              segmentHitsObstacle(from, to, environmentRef.current),
          };
          for (const owner of combat.creatures)
            for (const hit of advanceSpellPrograms(owner, combat, now))
              addProjectile(hit.packet, hit.from ?? hit.point, hit.point, now);
        }
        projectileStore.step(current => {
          // No projectile presentation needs a fresh empty array each frame.
          if (!current.length) return current;
          // DOM geometry is reused only in this scan, never across frames.
          const portraitBounds = new Map<
            string,
            {
              node: HTMLButtonElement | null | undefined;
              x: number;
              y: number;
              bounds: ReturnType<typeof getPortraitWorldBounds>;
            }
          >();
          const hostileSnapshots = [
            enemies.filter(
              c => c.team !== player.team && c.isAlive() && !deadCreatureIds.current.has(c.id)
            ),
            [player, ...enemies.filter(c => c.team === player.team)].filter(c => c.isAlive() && !deadCreatureIds.current.has(c.id)),
          ];
          const candidateSnapshots = hostileSnapshots.map(roster =>
            roster.flatMap(creature => {
              const point = positionsRef.current[creature.id];
              return point ? [{ creature, point }] : [];
            })
          );
          const next = current.filter(item => {
            if (endingRef.current) return false;
            if (projectileTargets.current.has(item.id)) return false;
            const elapsed = now - item.createdAt;
            if (item.projectile.spellLifetime?.cancelled) return false;
            if (elapsed < 0) return true;
            if (
              !item.projectile.returnBehavior &&
              elapsed >
                PROJECTILE_LIFETIME_MS /
                  monsterProjectileSpeedMultiplier(item.projectile.attacker)
            )
              return false;
            const progress = Math.min(1, elapsed / item.duration);
            const liveTarget =
              positionsRef.current[item.projectile.target.id] ?? item.to;
            if (
              item.projectile.delivery?.retargetOriginOnLaunch &&
              !item.casterOriginTargeted
            ) {
              item.casterOriginTargeted = true;
              const liveCaster = positionsRef.current[item.projectile.attacker.id];
              if (liveCaster) {
                item.from = { ...liveCaster };
                const aim = rotateSpellAim(liveCaster, liveTarget, item.projectile.scatterOffsetDegrees);
                const dx = aim.x - liveCaster.x, dy = aim.y - liveCaster.y;
                const length = Math.max(1, Math.hypot(dx, dy));
                const travel = item.projectile.speed * 1.2 * (PROJECTILE_LIFETIME_MS / 1000);
                item.to = { x: liveCaster.x + dx / length * travel, y: liveCaster.y + dy / length * travel };
                item.projectile.aimPoint = aim;
              }
            }
            // A delayed skyfall wave must not use the position from the original
            // cast. Lock each spear to where its target is at that spear's release.
            if (
              item.projectile.delivery?.origin === "aboveTarget" &&
              item.projectile.delivery.retargetOnLaunch &&
              !item.skyfallTargeted
            ) {
              item.skyfallTargeted = true;
              item.to = { ...liveTarget };
              item.from = {
                x: liveTarget.x,
                y: liveTarget.y - (item.projectile.delivery.height ?? 280),
              };
            }
            const to =
              item.projectile.delivery?.origin === "aboveTarget" && item.projectile.delivery.trackTarget !== false
                ? liveTarget
                : item.to;
            const side = item.projectile.attackerTeam === player.team ? 0 : 1;
            const hostiles = hostileSnapshots[side],
              candidates = candidateSnapshots[side];
            const previousProgress = Math.max(
              0,
              Math.min(1, (elapsed - frameDelta) / item.duration)
            );
            const legacyPrevious = {
              x: item.from.x + (item.to.x - item.from.x) * previousProgress,
              y: item.from.y + (item.to.y - item.from.y) * previousProgress,
            };
            if (item.projectile.returnBehavior) {
              item.journey ??= createProjectileJourney(
                item.projectile,
                item.from,
                item.to,
                item.createdAt,
                item.duration
              );
              stepProjectileJourney(
                item.projectile,
                item.journey,
                now,
                positionsRef.current[item.projectile.attacker.id],
                candidates
              );
              const viewportPadding = item.projectile.returnBehavior.returnAfterViewportPadding;
              if (
                item.journey.phase === "outward" &&
                viewportPadding !== undefined
              ) {
                const padding = Math.max(0, viewportPadding);
                const viewWidth = viewportSize.current.width / CAMERA_ZOOM;
                const viewHeight = viewportSize.current.height / CAMERA_ZOOM;
                const camera = cameraRef.current;
                const point = item.journey.point;
                if (
                  point.x < camera.x - padding ||
                  point.x > camera.x + viewWidth + padding ||
                  point.y < camera.y - padding ||
                  point.y > camera.y + viewHeight + padding
                )
                  item.journey.turnDue = true;
              }
            } else if (
              !item.projectile.delivery?.direct &&
              (item.motion || projectileTargetTrackingEnabled(item.projectile) || item.projectile.acceleration !== undefined || item.projectile.directionChangeDegreesPerSecond !== undefined)
            ) {
              item.motion ??= createProjectileMotion(
                legacyPrevious,
                {
                  x: legacyPrevious.x + item.to.x - item.from.x,
                  y: legacyPrevious.y + item.to.y - item.from.y,
                },
                Math.max(item.createdAt, now - frameDelta)
              );
              const speed =
                (Math.hypot(item.to.x - item.from.x, item.to.y - item.from.y) /
                  Math.max(1, item.duration)) *
                1000;
              stepProjectileMotion(
                item.projectile,
                item.motion,
                now,
                speed,
                candidates
              );
            }
            const x =
              item.journey?.point.x ??
              item.motion?.point.x ??
              (item.projectile.delivery?.direct
                ? liveTarget.x
                : item.from.x + (to.x - item.from.x) * progress);
            const y =
              item.journey?.point.y ??
              item.motion?.point.y ??
              (item.projectile.delivery?.direct
                ? liveTarget.y
                : item.from.y + (to.y - item.from.y) * progress);
            // Skyfall-style packets are visual descent markers. Their payload is
            // the authored impact area at the selected ground point, never a
            // direct projectile collision with the target on the way down.
            if (item.projectile.delivery?.impactOnArrival && progress >= 1) {
              notifySpellTerrainImpact(item.projectile, item.to);
              return false;
            }
            const possibleTargets = (
              !item.journey &&
              !item.motion &&
              item.projectile.delivery &&
              item.projectile.delivery.flight !== "directional"
                ? [item.projectile.target]
                : hostiles
            ).filter(
              creature =>
                creature.isAlive() && !deadCreatureIds.current.has(creature.id)
            );
            const previousPoint = item.motion?.previous ?? legacyPrevious;
            if (
              !item.projectile.delivery?.direct &&
              item.projectile.delivery?.origin !== "aboveTarget" &&
              !(item.journey?.phase === "returning" && item.projectile.returnBehavior?.returnOnWall) &&
              segmentHitsObstacle(
                item.journey?.previous ?? previousPoint,
                { x, y },
                environmentRef.current
              )
            ) {
              const contact = clipSpellLine(
                item.journey?.previous ?? previousPoint,
                { x, y },
                (from, to) =>
                  segmentHitsObstacle(from, to, environmentRef.current)
              );
              if (
                item.journey?.phase === "outward" &&
                item.projectile.returnBehavior?.returnOnWall
              ) {
                item.journey.point = { ...contact };
                turnProjectileJourney(item.projectile, item.journey, now);
                return !item.journey.done;
              }
              notifySpellTerrainImpact(item.projectile, contact);
              return false;
            }
            for (const target of possibleTargets) {
              const pos = positionsRef.current[target.id];
              if (
                !pos ||
                !canProjectileHit(item.projectile, target) ||
                (!item.journey && item.attemptedTargets?.has(target.id))
              )
                continue;
              const direct = item.projectile.delivery?.direct;
              if (direct && elapsed < item.duration) continue;
              const node = direct ? undefined : actorNodes.current[target.id];
              let cachedBounds = direct
                ? undefined
                : portraitBounds.get(target.id);
              if (
                !direct &&
                (!cachedBounds ||
                  cachedBounds.node !== node ||
                  cachedBounds.x !== pos.x ||
                  cachedBounds.y !== pos.y)
              ) {
                cachedBounds = {
                  node,
                  x: pos.x,
                  y: pos.y,
                  bounds: getPortraitWorldBounds(node, pos, CAMERA_ZOOM),
                };
                portraitBounds.set(target.id, cachedBounds);
              }
              const bounds = cachedBounds?.bounds;
              const sweepFrom = item.journey?.previous ?? previousPoint;
              const exactContact = bounds
                ? segmentPortraitHit(sweepFrom, { x, y }, bounds, 0)
                : undefined;
              const contact =
                exactContact ??
                (bounds
                  ? segmentPortraitHit(sweepFrom, { x, y }, bounds)
                  : undefined);
              // The forgiving margin must not reach around cover into another actor.
              if (
                !exactContact &&
                contact &&
                segmentHitsObstacle(contact, pos, environmentRef.current)
              )
                continue;
              if (
                (item.projectile.delivery?.direct &&
                  elapsed >= item.duration) ||
                (!item.projectile.delivery?.direct && contact)
              ) {
                const x = contact?.x ?? pos.x,
                  y = contact?.y ?? pos.y;
                const phaseHit = item.journey
                  ? projectilePhaseHit(item.projectile, item.journey, target.id)
                  : item.projectile;
                if (!phaseHit) continue;
                if (!item.journey) {
                  (item.attemptedTargets ??= new Set()).add(target.id);
                  projectileTargets.current.add(item.id);
                }
                const hitProjectile = { ...phaseHit, target };
                const result = resolveCreatureHit(hitProjectile, target, {
                  activeRelics: getOwnedRelics(target),
                  hitPosition: { x, y },
                  movementSpeedMultiplier:
                    target === player
                      ? 82
                      : target.stats.moveSpeed > 0
                        ? enemyMovementSpeed(target.stats.moveSpeed) /
                          target.stats.moveSpeed
                        : 0,
                  projectileSpeedMultiplier:
                    1.2 *
                    monsterProjectileSpeedMultiplier(hitProjectile.attacker),
                });
                if (result) {
                  if (
                    hitProjectile.attacker === player &&
                    hitProjectile.target !== player &&
                    result.status === "hit" &&
                    result.damages.length
                  ) {
                    for (const damage of result.damages) {
                      if (damage.damageType === "true") continue; // No elemental achievement misattribution.
                      if (damage.element === "fire") {
                        recordSpellAchievement(
                          "fireDamageDealtThisRun",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "fireDamageDealtThisRoom",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "fireDamageDealtTotal",
                          damage.amount
                        );
                      }
                      if (damage.element === "cold") {
                        recordSpellAchievement(
                          "coldDamageDealtThisRun",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "coldDamageDealtThisRoom",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "coldDamageDealtTotal",
                          damage.amount
                        );
                      }
                      if (damage.element === "light") {
                        recordSpellAchievement(
                          "lightDamageDealtThisRun",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "lightDamageDealtThisRoom",
                          damage.amount
                        );
                        recordSpellAchievement(
                          "lightDamageDealtTotal",
                          damage.amount
                        );
                      }
                      if (damage.element === "physical")
                        recordSpellAchievement(
                          "physicalDamageDealtThisRoom",
                          damage.amount
                        );
                    }
                  }
                  if (target === player) {
                    if (result.hpDamage > 0) {
                      recordSpellAchievement(
                        "damageTakenThisRun",
                        result.hpDamage
                      );
                      recordSpellAchievement(
                        "healthLostThisRun",
                        result.hpDamage
                      );
                    }
                    if (result.shieldDamage > 0)
                      recordSpellAchievement(
                        "shieldDamageTakenThisRoom",
                        result.shieldDamage
                      );
                  }
                  if (result.status === "dodged") {
                    processDodgeRelics(target, hitProjectile.id);
                  }
                  const impact = createCombatImpact(
                    hitProjectile,
                    result,
                    (x - cameraRef.current.x) * CAMERA_ZOOM,
                    (y - cameraRef.current.y) * CAMERA_ZOOM,
                    getDamageNumberScale(
                      run.worldNumber,
                      room.layer,
                      run.layers.length
                    )
                  );
                  setImpacts(current => appendCombatImpact(current, impact));
                  gameClock.setTimeout(
                    () =>
                      setImpacts(current =>
                        current.filter(item => item.id !== impact.id)
                      ),
                    DAMAGE_FEEDBACK_LIFETIME_MS
                  );
                  if (
                    hitProjectile.damageClass !== "secondary" &&
                    result?.totalDamage &&
                    hitProjectile.kind === "auto-attack"
                  ) {
                    const healed = applyAutoAttackLifesteal(
                      hitProjectile.attacker,
                      result.totalDamage,
                      hitProjectile.lineage
                    );
                    if (healed > 0 && hitProjectile.attacker === player) {
                      recordSpellAchievement(
                        "healingRegeneratedThisRun",
                        healed
                      );
                      recordSpellAchievement("healingGainedThisRoom", healed);
                    }
                  }
                  const relicMap = getOwnedRelics(target);
                  const death = processCreatureDeath({
                    creature: target,
                    killer: hitProjectile.attacker,
                    lineage: hitProjectile.lineage,
                    relics: relicMap,
                  });
                  if (death.died) settleDeath(target, hitProjectile.attacker);
                }

                if (item.projectile.spellLifetime?.cancelled) return false;
                if (!item.journey && result?.status === "dodged") {
                  projectileTargets.current.delete(item.id);
                  continue;
                }
                if (
                  !item.journey &&
                  result?.status === "hit" &&
                  consumeProjectilePierce(item.projectile)
                )
                  continue;
                if (item.journey) {
                  const continueThroughPierce =
                    item.journey.phase === "outward" &&
                    item.projectile.returnBehavior?.returnOnPierceExhausted === true &&
                    result?.status === "hit" &&
                    consumeProjectilePierce(item.projectile);
                  if (continueThroughPierce) return !item.journey.done;
                  if (
                    ((result &&
                      !["dodged", "blocked"].includes(result.status)) ||
                      item.journey.turnDue) &&
                    item.journey.phase === "outward"
                  ) {
                    item.journey.point = { x, y };
                    turnProjectileJourney(item.projectile, item.journey, now);
                  }
                  return !item.journey.done;
                }
                return false;
              }
            }
            if (item.journey?.turnDue)
              turnProjectileJourney(item.projectile, item.journey, now);
            return item.journey
              ? !item.journey.done
              : item.motion
                ? elapsed <
                  PROJECTILE_LIFETIME_MS /
                    monsterProjectileSpeedMultiplier(item.projectile.attacker)
                : progress < 1;
          });
          const kept = new Set(next.map(item => item.id));
          for (const item of current)
            if (!kept.has(item.id)) projectileTargets.current.delete(item.id);
          return next;
        });
        raf = gameClock.requestAnimationFrame(loop);
      } finally {
        finishAchievements();
      }
    };
    raf = gameClock.requestAnimationFrame(loop);
    return () => gameClock.cancelAnimationFrame(raf);
  }, [
    ACTOR_RADIUS,
    combatStarted,
    addProjectile,
    getOwnedRelics,
    activePlayerRelics,
    enemies,
    player,
    processDodgeRelics,
    rewardWindowOpen,
  ]);

  function spellManaCost(spellId: string | null) {
    if (!spellId) return 0;
    return getManaCost(
      player,
      ((spellDefinitions as Record<string, any>)[spellId]?.costs ?? [])
        .filter((cost: any) => cost.resource === "mana")
        .reduce(
          (sum: number, cost: any) =>
            sum +
            resolveSpellAmount(
              player,
              cost.amount,
              getCreatureSpellRank(player, spellId)
            ),
          0
        ),
      "spell"
    );
  }

  function cooldownRatio(slotIndex: number) {
    const spellId =
      spellLoadout[slotIndex] ?? (slotIndex === 0 ? DEFAULT_SPELL_ID : null);
    if (!spellId) return 0;
    const readyAt = spellCooldownsRef.current[slotIndex] ?? 0;
    const remaining = Math.max(0, readyAt - gameClock.now());
    const total = getSpellCooldown(player, spellId as any) * 1000;
    return total > 0 ? Math.min(1, remaining / total) : 0;
  }

  useEffect(() => {
    if (!combatStarted) return;
    if (room.type === "boss") setPortalOpen(false);
    else if (room.type === "cache") setPortalOpen(livingEnemies.length === 0);
    else if (room.type === "altar")
      setPortalOpen(
        allSpawnsReleased &&
          enemies.filter(enemy => !isMinion(enemy)).every(
            enemy => !enemy.isAlive() || deadCreatureIds.current.has(enemy.id)
          )
      );
    else if (shrineStateRef.current)
      setPortalOpen(
        allSpawnsReleased &&
          enemies.filter(enemy => !isMinion(enemy)).every(
            enemy => !enemy.isAlive() || deadCreatureIds.current.has(enemy.id)
          ) &&
          !!(shrineStateRef.current.claimed || shrineStateRef.current.declined)
      );
    else setPortalOpen(allEnemiesDefeated);
  }, [
    allEnemiesDefeated,
    allSpawnsReleased,
    combatStarted,
    deadRevision,
    enemies,
    room.type,
    shrineState?.claimed,
    shrineState?.declined,
  ]);

  function publishAltarState(next: AltarRoomState) {
    altarStateRef.current = next;
    setAltarState(next);
  }

  function awardRunXp(spec: MonsterEncounterSpec) {
    const previous = masterRef.current;
    const amount = masterKillXp(spec);
    const eligible =
      previous.xp + amount >= masterRequirement(previous.level)
        ? ALL_RELICS.filter(
            r =>
              r.type === "normal" &&
              (activePlayerRelicsRef.current[r.id]?.level ?? 0) <
                getRelicMaxLevel(r)
          ).map(r => r.id)
        : [];
    const next = earnMasterXp(previous, amount, run.id, eligible);
    setMaster(next);
    if (next.level > previous.level) {
      setMasterLevelBurst(next.level);
      playMasterLevelUpSound();
      if (masterLevelBurstTimer.current !== null)
        window.clearTimeout(masterLevelBurstTimer.current);
      masterLevelBurstTimer.current = window.setTimeout(() => {
        masterLevelBurstTimer.current = null;
        setMasterLevelBurst(0);
      }, 900);
    }
    // Pause immediately; finishing the current atomic impact may still queue more rewards.
    if (next.pending.length) {
      if (!masterPauseRelease.current)
        masterPauseRelease.current =
          gameClock.holdInteractionPause("master-reward");
      mouseAttackHeld.current = false;
      keys.current.clear();
    }
  }
  function chooseMasterReward(rewardId: string, relicId: string | null) {
    const current = masterRef.current.pending[0];
    if (
      !current ||
      current.id !== rewardId ||
      endingRef.current ||
      !player.isAlive() ||
      relicChoiceRef.current
    )
      return;
    const relic = relicId
      ? ALL_RELICS.find(r => r.id === relicId && current.options.includes(r.id))
      : undefined;
    if (
      relicId &&
      (!relic ||
        (activePlayerRelicsRef.current[relicId]?.level ?? 0) >=
          getRelicMaxLevel(relic))
    )
      return;
    // Reserve the displayed reward before relic callbacks can re-enter.
    setMaster({
      ...masterRef.current,
      pending: masterRef.current.pending.slice(1),
    });
    if (relic) {
      equipPickedRelic(relic.id);
      playRelicPickupSound();
      addMetric(statisticsRef.current, room.id, "masterRelicsChosen");
    }
    mouseAttackHeld.current = false;
    keys.current.clear();
    try {
      savePlayerSnapshot();
    } catch {
      setRoomMessage(
        "Reward applied in memory; checkpoint save failed. Keep this tab open and retry saving."
      );
    }
  }
  useEffect(() => {
    if (master.pending.length && !endingRef.current && player.isAlive()) {
      if (!masterPauseRelease.current)
        masterPauseRelease.current =
          gameClock.holdInteractionPause("master-reward");
      mouseAttackHeld.current = false;
      keys.current.clear();
    } else {
      masterPauseRelease.current?.();
      masterPauseRelease.current = null;
    }
  }, [master.pending.length, deathActive, player]);
  function settleDeath(target: Creature, killer?: Creature) {
    if (deadCreatureIds.current.has(target.id)) return;
    if (target === player) {
      requestDefeat();
      return;
    }
    const entry = getEnemyEntry(target.id);
    if (!entry) return;
    deadCreatureIds.current.add(target.id);
    enemyIntents.current.delete(target.id);
    clearSpatialSkill(target);
    // Recovery orbs come from finalized hostile deaths, irrespective of attribution.
    const dropPoint =
        positionsRef.current[target.id] ?? environmentRef.current.plan.start,
      dropAt = gameClock.now();
    releaseDamageBloodAtDefeatedMonster(dropPoint);
    if (Math.random() < PICKUP_RULES.healthChance)
      pickupField.spawn(
        "health",
        Math.max(
          PICKUP_RULES.minimumHealth,
          player.stats.maxHp * PICKUP_RULES.healthMaxFraction
        ),
        safeEnvironmentPoint(
          { x: dropPoint.x - 24, y: dropPoint.y + 30 },
          environmentRef.current,
          12
        ),
        dropAt
      );
    if (Math.random() < PICKUP_RULES.manaChance)
      pickupField.spawn(
        "mana",
        Math.max(
          PICKUP_RULES.minimumMana,
          player.stats.maxMana * PICKUP_RULES.manaMaxFraction
        ),
        safeEnvironmentPoint(
          { x: dropPoint.x + 24, y: dropPoint.y + 30 },
          environmentRef.current,
          12
        ),
        dropAt
      );
    if (killer === player) {
      if (entry.spec.role === "elite")
        notifyStackingEvent(player, "onEliteKill", {
          target,
          lineage: lastCommittedHpHit(target)?.projectile.lineage,
          facts: { targetMaxHp: target.stats.maxHp },
        });
      recordCreatureKillAllRuns(entry.creatureId, 1);
      awardRunXp(entry.spec);
      const reward = rewardForMonster(
        entry.spec,
        player,
        target,
        [player, ...enemyEntriesRef.current.map(e => e.creature)],
        soulsAllowed
      );
      // XP is immediate in the room ledger; currency belongs to pickups, never both.
      rewardLedgerRef.current = addReward(rewardLedgerRef.current, {
        ...reward,
        bloodShards: 0,
        soulShards: 0,
        relicDrops: [],
      });
      setRewardLedger(rewardLedgerRef.current);
      const pos =
        positionsRef.current[target.id] ?? environmentRef.current.plan.start;
      const now = gameClock.now();
      pickupField.spawn(
        "soulShards",
        reward.soulShards,
        { x: pos.x + 20, y: pos.y + 12 },
        now
      );
      if (reward.relicDrops.length)
        setRelicDrops(current => [
          ...current,
          ...reward.relicDrops.map((relicId, index) => ({
            id: `${entry.spawnId}:${relicId}:${index}`,
            relicId,
            x: pos.x + index * 26,
            y: pos.y + 28,
            picked: false,
            flying: false,
          })),
        ]);
      if (
        player.stats.maxHp > 0 &&
        player.stats.currentHp / player.stats.maxHp < 0.5
      )
        recordSpellAchievement("lowHealthKillsThisRun", 1);
    }
    setDeadRevision(v => v + 1);
    if (
      room.type !== "boss" &&
      (!wavePlan || nextWaveBatch.current >= wavePlan.batches.length) &&
      spawnPortals.current.length === 0 &&
      enemyEntriesRef.current.filter(e => !isMinion(e.creature)).every(
        e => deadCreatureIds.current.has(e.creature.id) || !e.creature.isAlive()
      ) &&
      (!shrineStateRef.current ||
        shrineStateRef.current.claimed ||
        shrineStateRef.current.declined)
    )
      setPortalOpen(true);
    if (!deathCheckpointQueued.current) {
      deathCheckpointQueued.current = true;
      queueMicrotask(() => {
        deathCheckpointQueued.current = false;
        if (!endingRef.current) altarRuntimeRef.current.save();
      });
    }
  }
  function commitDefeat() {
    if (outcomeBusy.current) return;
    outcomeBusy.current = true;
    try {
      pickupField.flushBlood();
      const latest = getRuns().find(x => x.id === run.id) ?? run;
      const saved = latest.outcome ? latest : savePlayerSnapshot();
      const settledRun = finishRun(
        saved,
        "defeat",
        statisticsRef.current,
        structuredClone(player.stats),
        rewardsAppliedRef.current
          ? emptyRoomRewardLedger()
          : rewardLedgerRef.current
      );
      // Do not leave combat until the durable outcome and reward settlement succeed.
      setOutcomeError("");
      setDefeatSaved(settledRun);
    } catch (error) {
      setOutcomeError(
        `Results could not be saved: ${error instanceof Error ? error.message : "storage unavailable"}. Keep this tab open and retry.`
      );
    } finally {
      outcomeBusy.current = false;
    }
  }
  function requestDefeat() {
    if (endingRef.current || player.isAlive()) return;
    processCreatureDeath({
      creature: player,
      relics: activePlayerRelicsRef.current,
    });
    if (player.isAlive()) return; // Death-prevention relics still get their normal chance.
    endingRef.current = true;
    mouseAttackHeld.current = false;
    keys.current.clear();
    defeatPauseRelease.current =
      gameClock.holdInteractionPause("player-defeat");
    enemyIntents.current.clear();
    for (const c of programOwners) clearSpatialSkill(c);
    closeRelicChoice();
    setDeathActive(true);
    setDeadRevision(v => v + 1);
    queueMicrotask(commitDefeat);
  }
  useEffect(() => {
    const timer = gameClock.setInterval(() => {
      if (endingRef.current) return;
      if (!player.isAlive()) {
        const death = processCreatureDeath({
          creature: player,
          relics: activePlayerRelicsRef.current,
        });
        if (death.died || !player.isAlive()) requestDefeat();
        return;
      }
      for (const entry of enemyEntriesRef.current) {
        if (
          entry.creature.isAlive() ||
          deadCreatureIds.current.has(entry.creature.id)
        )
          continue;
        const committed = lastCommittedHpHit(entry.creature),
          last = committed?.hpAfter === 0 ? committed : undefined;
        const death = processCreatureDeath({
          creature: entry.creature,
          killer: last?.projectile.attacker,
          lineage: last?.projectile.lineage,
          relics: entry.activeRelics,
        });
        if (death.died) settleDeath(entry.creature, last?.projectile.attacker);
      }
    }, 120);
    return () => gameClock.clearInterval(timer);
  }, [player, room.id]);
  function nearPlayer(x: number, y: number, range = 130) {
    const p = positionsRef.current[player.id];
    return !!p && Math.hypot(p.x - x, p.y - y) <= range;
  }
  function savePlayerSnapshot(commitDeparture = false) {
    const relics = activePlayerRelicsRef.current;
    const latest = getRuns().find(item => item.id === run.id);
    if (!commitDeparture && latest?.roomEntry?.initialized) {
      try {
        const saved = saveRunPlayerSnapshot(
          run,
          undefined,
          undefined,
          undefined,
          undefined,
          {
            roomId: room.id,
            statistics: statisticsRef.current,
            masterProgress: masterRef.current,
            pendingRewards: rewardLedgerRef.current,
            bloodShardsAccumulated: pendingDamageBlood.current,
          }
        );
        roomStorageFault.current = false;
        return saved;
      } catch (error) {
        roomStorageFault.current = true;
        throw error;
      }
    }
    const snapshot = {
      ...cleanCreatureSnapshot(player, relics),
      relicLevels: Object.fromEntries(
        Object.entries(relics).map(([id, active]) => [id, active.level])
      ),
    };
    let state = altarStateRef.current;
    if (state) {
      state = {
        ...state,
        ledger: rewardLedgerRef.current,
        drops: relicDropsRef.current,
        playerPosition:
          nativeSpellOrigin(player) ?? positionsRef.current[player.id],
        enemies: enemyEntriesRef.current
          .filter(
            entry =>
              entry.creature.isAlive() &&
              !deadCreatureIds.current.has(entry.creature.id)
          )
          .map(entry => ({
            spawnId: entry.spawnId,
            spec: {
              ...entry.spec,
              count: 1,
              hpBalanceVersion: 203,
              combatBalanceVersion: MONSTER_BALANCE.version,
            },
            snapshot: cleanCreatureSnapshot(entry.creature, entry.activeRelics),
            position: nativeSpellOrigin(entry.creature) ??
              positionsRef.current[entry.creature.id] ??
              entry.savedPosition ?? { x: 560, y: 600 },
          })),
      };
      altarStateRef.current = state;
    }
    let shrine = shrineStateRef.current;
    if (shrine) {
      shrine = {
        ...shrine,
        initialized: true,
        ledger: rewardLedgerRef.current,
        drops: relicDropsRef.current,
        playerPosition:
          nativeSpellOrigin(player) ?? positionsRef.current[player.id],
        enemies: enemyEntriesRef.current
          .filter(
            entry =>
              entry.creature.isAlive() &&
              !deadCreatureIds.current.has(entry.creature.id)
          )
          .map(entry => ({
            spawnId: entry.spawnId,
            spec: {
              ...entry.spec,
              count: 1,
              hpBalanceVersion: 203,
              combatBalanceVersion: MONSTER_BALANCE.version,
            },
            snapshot: cleanCreatureSnapshot(entry.creature, entry.activeRelics),
            position:
              nativeSpellOrigin(entry.creature) ??
              positionsRef.current[entry.creature.id] ??
              entry.savedPosition ??
              SHRINE_POSITION,
          })),
      };
      shrineStateRef.current = shrine;
    }
    let boss = bossStateRef.current;
    if (boss) {
      boss = {
        ...boss,
        initialized: true,
        ledger: rewardLedgerRef.current,
        drops: relicDropsRef.current,
        playerPosition:
          nativeSpellOrigin(player) ?? positionsRef.current[player.id],
        enemies: enemyEntriesRef.current
          .filter(
            entry =>
              entry.creature.isAlive() &&
              !deadCreatureIds.current.has(entry.creature.id)
          )
          .map(entry => ({
            spawnId: entry.spawnId,
            spec: {
              ...entry.spec,
              count: 1,
              hpBalanceVersion: 203,
              combatBalanceVersion: MONSTER_BALANCE.version,
            },
            snapshot: cleanCreatureSnapshot(entry.creature, entry.activeRelics),
            position: nativeSpellOrigin(entry.creature) ??
              positionsRef.current[entry.creature.id] ??
              entry.savedPosition ?? { x: 560, y: 600 },
          })),
      };
      bossStateRef.current = boss;
    }
    if (combatStateRef.current) {
      combatStateRef.current = {
        ...combatStateRef.current,
        initialized: true,
        rewardsClaimed: rewardsAppliedRef.current,
        ledger: rewardLedgerRef.current,
        drops: relicDropsRef.current,
        playerPosition:
          nativeSpellOrigin(player) ?? positionsRef.current[player.id],
        enemies: enemyEntriesRef.current
          .filter(
            e =>
              e.creature.isAlive() &&
              !deadCreatureIds.current.has(e.creature.id)
          )
          .map(e => ({
            spawnId: e.spawnId,
            spec: {
              ...e.spec,
              count: 1,
              hpBalanceVersion: 203,
              combatBalanceVersion: MONSTER_BALANCE.version,
            },
            snapshot: cleanCreatureSnapshot(e.creature, e.activeRelics),
            position:
              nativeSpellOrigin(e.creature) ??
              positionsRef.current[e.creature.id] ??
              e.savedPosition ??
              environmentRef.current.plan.start,
          })),
      };
    }
    // Freeze the original setup before attempting storage: a failed initial
    // write must not let a later retry redefine the room as its survivors.
    initialRoomSetupRef.current ??= structuredClone({
      ...room,
      ...(state ? { altarState: state } : {}),
      ...(shrine ? { shrineState: shrine } : {}),
      ...(boss ? { bossState: boss } : {}),
      ...(combatStateRef.current
        ? { combatState: combatStateRef.current }
        : {}),
      environmentState: environmentRef.current,
    });
    try {
      const saved = saveRunPlayerSnapshot(
        run,
        snapshot,
        state ? { roomId: room.id, state } : undefined,
        shrine ? { roomId: room.id, state: shrine } : undefined,
        boss ? { roomId: room.id, state: boss } : undefined,
        {
          roomId: room.id,
          statistics: statisticsRef.current,
          masterProgress: masterRef.current,
          lastLiveStats: structuredClone(player.stats),
          combatState: combatStateRef.current ?? undefined,
          environmentState: environmentRef.current,
          pendingRewards: rewardLedgerRef.current,
          bloodShardsAccumulated: pendingDamageBlood.current,
          commitDeparture,
          initialRoom: initialRoomSetupRef.current,
        }
      );
      roomStorageFault.current = false;
      return saved;
    } catch (error) {
      roomStorageFault.current = true;
      throw error;
    }
  }
  function equipPickedRelic(relicId: string) {
    const relic = ALL_RELICS.find(item => item.id === relicId);
    if (!relic) return;
    const current = activePlayerRelicsRef.current,
      existing = current[relicId];
    const level = Math.min(getRelicMaxLevel(relic), (existing?.level ?? 0) + 1);
    const next = {
      ...current,
      [relicId]: existing
        ? upgradeRelic(player, existing, level)
        : equipRelic(player, relic, level),
    };
    activePlayerRelicsRef.current = next;
    setActivePlayerRelics(next);
  }
  function closeRelicChoice() {
    relicChoiceRef.current = null;
    setRelicChoiceId(null);
    const release = relicPauseRelease.current;
    relicPauseRelease.current = null;
    release?.();
    mouseAttackHeld.current = false;
    keys.current.clear();
  }
  function pickupRelicDrop(id: string) {
    if (
      gameClock.isPaused() ||
      !combatStarted ||
      endingRef.current ||
      relicChoiceRef.current ||
      masterRef.current.pending.length ||
      rewardWindowOpen
    )
      return;
    const drop = relicDropsRef.current.find(item => item.id === id);
    if (
      roomStorageFault.current ||
      !drop ||
      drop.picked ||
      !player.isAlive() ||
      !nearPlayer(drop.x, drop.y, roomCombatConfig.relicPickup.range) ||
      !ALL_RELICS.some(relic => relic.id === drop.relicId)
    )
      return;
    relicDecisionReadyAt.current =
      performance.now() + roomCombatConfig.relicPickup.inputBufferMs;
    if (!seenRelicIds.current.has(drop.relicId)) {
      markRelicSeen(run.characterId, drop.relicId);
      seenRelicIds.current.add(drop.relicId);
      flagArchiveAlert(relic.type === "curse" ? "curses" : "relics");
    }
    relicChoiceRef.current = id;
    mouseAttackHeld.current = false;
    keys.current.clear();
    relicPauseRelease.current = gameClock.holdInteractionPause("relic-pickup");
    setRelicChoiceId(id);
  }
  function pickupNearestRelicDrop() {
    let nearest: RelicDropObject | undefined;
    let nearestDistance = Infinity;
    for (const drop of relicDropsRef.current) {
      if (drop.picked || !ALL_RELICS.some(relic => relic.id === drop.relicId)) continue;
      const distance = Math.hypot(
        (positionsRef.current[player.id]?.x ?? Infinity) - drop.x,
        (positionsRef.current[player.id]?.y ?? Infinity) - drop.y
      );
      if (distance <= roomCombatConfig.relicPickup.range && distance < nearestDistance) {
        nearest = drop;
        nearestDistance = distance;
      }
    }
    if (!nearest) return false;
    pickupRelicDrop(nearest.id);
    return true;
  }
  function chooseRelicDrop(action: "equip" | "destroy" | "skip") {
    if (performance.now() < relicDecisionReadyAt.current) return;
    const id = relicChoiceRef.current,
      drop = relicDropsRef.current.find(item => item.id === id);
    const relic = drop && ALL_RELICS.find(item => item.id === drop.relicId);
    if (
      !id ||
      !drop ||
      drop.picked ||
      !relic ||
      endingRef.current ||
      !player.isAlive()
    ) {
      closeRelicChoice();
      return;
    }
    if (action === "skip") {
      skippedRelicDrops.current.add(id);
      closeRelicChoice();
      return;
    }
    if (action === "destroy" && !canDestroyRelics) return;
    if (
      action === "equip" &&
      (activePlayerRelicsRef.current[relic.id]?.level ?? 0) >=
        getRelicMaxLevel(relic)
    )
      return;
    // Reserve before equip/resource callbacks or repeated input; exactly one choice per drop.
    setRelicDrops(current =>
      current.map(item => (item.id === id ? { ...item, picked: true } : item))
    );
    if (action === "equip") {
      equipPickedRelic(drop.relicId);
      playRelicPickupSound();
      addMetric(statisticsRef.current, room.id, "relicsPicked");
      rewardLedgerRef.current = addReward(rewardLedgerRef.current, {
        exp: 0,
        bloodShards: 0,
        soulShards: 0,
        relicDrops: [drop.relicId],
      });
      setRewardLedger(rewardLedgerRef.current);
    } else {
      const amount =
        roomCombatConfig.relicPickup.destroySoulShardsByTier[relic.tier];
      pickupField.spawn(
        "soulShards",
        amount,
        { x: drop.x, y: drop.y },
        gameClock.now()
      );
      setPickupRevision(n => n + 1);
    }
    try {
      savePlayerSnapshot();
    } catch {
      setRoomMessage(
        "Relic choice applied in memory, but the checkpoint could not be saved. Free browser storage and retry saving."
      );
    }
    closeRelicChoice();
  }
  // Wait for all death/reward callbacks, not merely HP=0. No cleanse/refill
  // touches the in-room player: rest is applied only by durable departure.
  useEffect(() => {
    if (
      room.type !== "boss" ||
      !combatStarted ||
      endingRef.current ||
      !player.isAlive() ||
      masterRef.current.pending.length ||
      relicChoiceRef.current ||
      (!bossRelicsDeferred.current &&
        relicDropsRef.current.some(d => !d.picked)) ||
      !enemyEntriesRef.current.length ||
      pickupField.hasGroundSoul() ||
      !enemyEntriesRef.current.every(entry =>
        deadCreatureIds.current.has(entry.creature.id)
      )
    )
      return;
    pickupField.flushBlood();
    endingRef.current = true;
    mouseAttackHeld.current = false;
    keys.current.clear();
    setPortalOpen(false);
    setRewardWindowOpen(false);
    setBossLeaving(true);
  }, [
    room.type,
    combatStarted,
    deadRevision,
    pickupRevision,
    relicDrops,
    relicChoiceId,
    master,
    player,
    pickupField,
  ]);
  useEffect(() => {
    if (!bossLeaving) return;
    const timer = gameClock.setTimeout(() => claimRoomRewards(), 1200);
    return () => gameClock.clearTimeout(timer);
  }, [bossLeaving]);

  function claimRoomRewards() {
    if (gameClock.isPaused() || masterRef.current.pending.length) return;
    if (outcomeBusy.current) return;
    if (
      shrineStateRef.current &&
      !shrineStateRef.current.claimed &&
      !shrineStateRef.current.declined
    )
      return;
    if (
      !player.isAlive() ||
      (wavePlan && nextWaveBatch.current < wavePlan.batches.length) ||
      spawnPortals.current.length ||
      enemyEntriesRef.current.some(
        entry =>
          entry.creature.isAlive() &&
          !deadCreatureIds.current.has(entry.creature.id)
      )
    )
      return;
    outcomeBusy.current = true;
    try {
      pickupField.flushBlood();
      if (altarStateRef.current)
        publishAltarState({ ...altarStateRef.current, closed: true });
      completeStackingRoom(player, room.id);
      const staged = savePlayerSnapshot(true);
      departurePending.current = true;
      endingRef.current = true;
      const saved = settleRoomDeparture(staged);
      rewardsAppliedRef.current = true;
      endingRef.current = true;
      onComplete(saved);
    } catch (error) {
      // The run-key stage can succeed before the active-ID write fails.
      // Treat any durable departure as frozen even if staging threw.
      const pending = getRuns().find(item => item.id === run.id)?.departure;
      if (pending?.roomId === room.id) {
        departurePending.current = true;
        endingRef.current = true;
      }
      const message = `Could not finish saving rewards: ${error instanceof Error ? error.message : "storage unavailable"}. Retry without leaving this room.`;
      setRoomMessage(message);
      if (departurePending.current || bossLeaving) setOutcomeError(message);
    } finally {
      outcomeBusy.current = false;
    }
  }
  function claimShrineBlessing() {
    if (gameClock.isPaused()) return;
    const state = shrineStateRef.current;
    if (
      !state ||
      state.claimed ||
      state.declined ||
      roomStorageFault.current ||
      shrineCommitBusy.current ||
      !combatStarted ||
      !player.isAlive() ||
      rewardWindowOpen
    )
      return;
    if (
      state.definition.claim.requiresAllGuardiansDefeated &&
      (!allSpawnsReleased ||
        spawnPortals.current.length > 0 ||
        enemyEntriesRef.current.some(
          entry =>
            entry.creature.isAlive() &&
            !deadCreatureIds.current.has(entry.creature.id)
        ))
    ) {
      setRoomMessage("Defeat the shrine guardians first.");
      return;
    }
    if (
      !nearPlayer(
        SHRINE_POSITION.x,
        SHRINE_POSITION.y,
        state.definition.claim.range
      )
    ) {
      setRoomMessage("Approach the shrine to take its blessing.");
      return;
    }
    const warning = getShrineClaimWarning(player, state.blessings);
    if (warning) {
      setRoomMessage(warning);
      return;
    }
    shrineCommitBusy.current = true;
    try {
      // Reserve before applying; a failed save keeps the accepted grant in memory, never repeats it.
      const next = { ...state, claimed: true };
      shrineStateRef.current = next;
      setShrineState(next);
      applyShrineBlessings(player, state.blessings);
      addMetric(statisticsRef.current, room.id, "shrineBlessings");
      refreshRoom(n => n + 1);
      setRoomMessage("");
      savePlayerSnapshot();
      setPortalOpen(
        spawnPortals.current.length === 0 &&
          enemyEntriesRef.current.filter(entry => !isMinion(entry.creature)).every(
            entry =>
              !entry.creature.isAlive() ||
              deadCreatureIds.current.has(entry.creature.id)
          )
      );
    } catch (error) {
      setRoomMessage(
        `Blessing held in memory but checkpoint failed: ${error instanceof Error ? error.message : "storage unavailable"}. Retry saving before leaving.`
      );
    } finally {
      shrineCommitBusy.current = false;
    }
  }
  function declineShrineBlessing() {
    if (gameClock.isPaused()) return;
    const state = shrineStateRef.current;
    if (
      !state ||
      state.claimed ||
      state.declined ||
      !state.definition.tradeoffs?.length ||
      shrineCommitBusy.current ||
      roomStorageFault.current ||
      !combatStarted ||
      !player.isAlive() ||
      rewardWindowOpen
    )
      return;
    if (
      !allSpawnsReleased ||
      spawnPortals.current.length ||
      enemyEntriesRef.current.some(
        entry =>
          entry.creature.isAlive() &&
          !deadCreatureIds.current.has(entry.creature.id)
      ) ||
      !nearPlayer(
        SHRINE_POSITION.x,
        SHRINE_POSITION.y,
        state.definition.claim.range
      )
    )
      return;
    shrineCommitBusy.current = true;
    try {
      const next = { ...state, declined: true };
      shrineStateRef.current = next;
      setShrineState(next);
      savePlayerSnapshot();
      setRoomMessage("");
      setPortalOpen(true);
    } catch (error) {
      setRoomMessage(
        `Choice held in memory; retry checkpoint before leaving: ${error instanceof Error ? error.message : "storage unavailable"}`
      );
    } finally {
      shrineCommitBusy.current = false;
    }
  }
  function toggleHealthOffering() {
    if (healthOfferingActiveRef.current) {
      setOfferingActive(false);
      return;
    }
    if (
      gameClock.isPaused() ||
      roomStorageFault.current ||
      altarCommitBusy.current ||
      rewardWindowOpen ||
      !combatStarted ||
      !player.isAlive()
    )
      return;
    const state = altarStateRef.current;
    if (
      !state ||
      state.closed ||
      !nearPlayer(ALTAR_POSITION.x, ALTAR_POSITION.y, 220)
    )
      return;
    const offer = quoteAltarOffer(
      state,
      player,
      room.layer,
      run.worldNumber,
      ALL_RELICS
    );
    if (offer?.canContribute) setOfferingActive(true);
  }
  // Reuse the existing 250ms room pulse, never a new animation/resource timer.
  function advanceHealthOffering(dt: number) {
    if (!healthOfferingActiveRef.current) return;
    const state = altarStateRef.current;
    if (
      !state ||
      state.closed ||
      roomStorageFault.current ||
      altarCommitBusy.current ||
      !nearPlayer(ALTAR_POSITION.x, ALTAR_POSITION.y, 220)
    ) {
      setOfferingActive(false);
      return;
    }
    const offer = quoteAltarOffer(
      state,
      player,
      room.layer,
      run.worldNumber,
      ALL_RELICS
    );
    if (!offer?.canContribute) {
      setOfferingActive(false);
      return;
    }
    const rules = state.definition.healthOffering ?? altarConfig.healthOffering;
    const floor = Math.max(
      1,
      (player.stats.maxHp * rules.minimumHpPercent) / 100
    );
    const amount = Math.min(
      offer.remaining,
      Math.max(0, player.stats.currentHp - floor),
      (((player.stats.currentHp * rules.currentHpPerSecondPercent) / 100) *
        Math.min(250, Math.max(0, dt))) /
        1000
    );
    if (!(amount > 0)) return;
    const progress = state.offering ?? {
      phase: offer.phase,
      required: offer.quote.amount,
      paid: 0,
      maximumAtStart: offer.quote.maximum,
      rewards: offer.rewards,
    };
    const paid = Math.min(progress.required, progress.paid + amount);
    // Reserve before synchronous HP-cost listeners. Costs are not damage and
    // cannot double-award via the damage listener. No rewards until explicit claim.
    altarCommitBusy.current = true;
    publishAltarState({
      ...state,
      activated: true,
      offering: { ...progress, paid },
    });
    try {
      const lost = player.loseHealth(amount, {
        reason: "cost",
        sourceId: "sacrifice",
      });
      if (lost > 0) {
        // Presentation follows an accepted cost; it cannot affect the payment or save state.
        setAltarSacrificePulse(current => current + 1);
        playAltarSacrificeSound();
      }
      if (lost !== amount) {
        const current = altarStateRef.current;
        if (current?.offering?.phase === offer.phase)
          publishAltarState({
            ...current,
            offering: {
              ...current.offering,
              paid: Math.max(0, paid - amount + lost),
            },
          });
      }
      if (paid >= progress.required || player.stats.currentHp <= floor)
        setOfferingActive(false);
    } catch (error) {
      setOfferingActive(false);
      setRoomMessage(
        `Offering stopped: ${error instanceof Error ? error.message : "resource listener failed"}`
      );
    } finally {
      altarCommitBusy.current = false;
    }
  }
  function commitAltarOffering() {
    if (gameClock.isPaused()) return;
    const state = altarStateRef.current;
    if (
      !state ||
      state.closed ||
      roomStorageFault.current ||
      altarCommitBusy.current ||
      rewardWindowOpen ||
      !combatStarted ||
      !player.isAlive()
    )
      return;
    if (!nearPlayer(ALTAR_POSITION.x, ALTAR_POSITION.y, 220)) {
      setRoomMessage("Move closer to the altar to sacrifice.");
      return;
    }
    altarCommitBusy.current = true;
    try {
      const offer = quoteAltarOffer(
        state,
        player,
        room.layer,
        run.worldNumber,
        ALL_RELICS
      );
      if (!offer?.ready) {
        setRoomMessage(
          offer?.waitSeconds
            ? "Wait for the next offering."
            : "Recover enough of the required resource first."
        );
        return;
      }
      setOfferingActive(false);
      publishAltarState(reserveAltarPhase(state, offer));
      if (
        offer.quote.resource !== "health" &&
        !paySacrifice(player, offer.quote)
      ) {
        publishAltarState(state);
        setRoomMessage("The resource pool changed; nothing was paid.");
        return;
      }
      addMetric(statisticsRef.current, room.id, "altarOfferings");
      const newDrops: RelicDropObject[] = [];
      for (const reward of offer.rewards) {
        if (reward.kind === "stat")
          player.changeStat(reward.stat, reward.amount);
        else if (
          reward.kind === "currency" &&
          (reward.currency !== "soulShards" || soulsAllowed)
        )
          rewardLedgerRef.current = addReward(rewardLedgerRef.current, {
            exp: reward.currency === "exp" ? reward.amount : 0,
            bloodShards: reward.currency === "bloodShards" ? reward.amount : 0,
            soulShards: reward.currency === "soulShards" ? reward.amount : 0,
            relicDrops: [],
          });
        else
          newDrops.push({
            id: `${state.seed}:phase:${offer.phase}:drop:${newDrops.length}`,
            relicId: reward.relicId,
            x: ALTAR_POSITION.x + 95 + newDrops.length * 48,
            y: ALTAR_POSITION.y + 100,
            picked: false,
            flying: false,
          });
      }
      if (newDrops.length) setRelicDrops(current => [...current, ...newDrops]);
      setRewardLedger(rewardLedgerRef.current);
      refreshRoom(n => n + 1);
      setRoomMessage("");
      savePlayerSnapshot();
    } catch (error) {
      setRoomMessage(
        `Altar transaction stopped: ${error instanceof Error ? error.message : "unknown error"}. Any accepted offering stays in memory; retry saving before leaving.`
      );
    } finally {
      altarCommitBusy.current = false;
    }
  }
  function applyPressureEvent(wave: number, specs: MonsterEncounterSpec[]) {
    // Keep a raw HP-zero actor until the shared death pipeline credits its kill.
    const pendingDeaths = enemyEntriesRef.current.filter(
      entry =>
        !entry.creature.isAlive() &&
        !deadCreatureIds.current.has(entry.creature.id)
    );
    const live = enemyEntriesRef.current.filter(
      entry =>
        entry.creature.isAlive() &&
        !deadCreatureIds.current.has(entry.creature.id)
    );
    // Summoned minions are combat participants, but they never consume the
    // altar punishment-wave capacity. The cap applies only to native altar
    // creatures, so player summons cannot suppress a scheduled punishment wave.
    const capLive = live.filter(entry => !isMinion(entry.creature));
    const enforceLivingCap = room.type === "altar";
    if (enforceLivingCap && capLive.length + spawnPortals.current.length >= ROOM_PRESSURE.livingCap) {
      for (const entry of capLive) {
        const assignments = growPressureRelics(
          entry.creatureId,
          Object.values(entry.activeRelics).map(active => ({
            relicId: active.relic.id,
            level: active.level,
          })),
          pressureGrantCount()
        );
        for (const assignment of assignments) {
          const relic = ALL_RELICS.find(item => item.id === assignment.relicId);
          if (!relic) continue;
          const old = entry.activeRelics[relic.id];
          if (old?.level === assignment.level) continue;
          entry.activeRelics[relic.id] = old
            ? upgradeRelic(entry.creature, old, assignment.level)
            : equipRelic(entry.creature, relic, assignment.level);
          ownedRelicViews.current.delete(entry); // Record is mutated in place by pressure.
        }
        entry.spec = { ...entry.spec, relics: assignments };
        const restored = refillPressureHealth(entry.creature);
        if (restored > 0) addHealingBurst(entry.creature, restored);
      }
      enemyEntriesRef.current = [...live, ...pendingDeaths];
      setEnemyEntries(enemyEntriesRef.current);
      setPortalOpen(false);
      setRewardWindowOpen(false);
      return;
    }
    let queued = 0;
    let available = enforceLivingCap
      ? Math.max(0, ROOM_PRESSURE.livingCap - capLive.length - spawnPortals.current.length)
      : Number.POSITIVE_INFINITY;
    for (const source of specs) {
      const count = Math.min(available, source.count);
      available -= count;
      for (let index = 0; index < count; index += 1) {
        // Later arrivals inherit accumulated relic pressure without raising rank caps.
        const spec = {
          ...source,
          count: 1,
          relics: growPressureRelics(
            source.monsterId,
            source.relics,
            pressureGrantCount() * Math.max(0, wave - 1)
          ),
        };
        const angle = (queued / Math.max(1, count)) * Math.PI * 2 + wave * 0.7;
        const pos = safeEnvironmentPoint(
          {
            x: Math.max(
              100,
              Math.min(
                WORLD_WIDTH - 100,
                ALTAR_POSITION.x + Math.cos(angle) * 650
              )
            ),
            y: Math.max(
              100,
              Math.min(
                WORLD_HEIGHT - 100,
                ALTAR_POSITION.y + Math.sin(angle) * 480
              )
            ),
          },
          environmentRef.current,
          ACTOR_RADIUS
        );
        spawnPortals.current.push({
          id: `pressure:${wave}:${queued++}`,
          spec,
          x: pos.x,
          y: pos.y,
          readyAt: gameClock.now() + ROOM_WAVES.portalWarningMs,
        });
      }
    }
    if (!queued) return;
    setWaveClock(n => n + 1);
    setPortalOpen(false);
    setRewardWindowOpen(false);
  }
  function releaseSpawnPortals() {
    const now = gameClock.now(),
      due = spawnPortals.current.filter(p => p.readyAt <= now);
    if (!due.length) return;
    spawnPortals.current = spawnPortals.current.filter(p => p.readyAt > now);
    const arrivals: RoomEnemyEntry[] = [];
    for (const portal of due) {
      const spec = {
          ...portal.spec,
          count: 1,
          hpBalanceVersion: 203,
          combatBalanceVersion: MONSTER_BALANCE.version,
        },
        spawn = createMonsterFromEncounter(spec)[0];
      if (!spawn) continue;
      beginStackingRoom(spawn.creature, room.id);
      const shrine = shrineStateRef.current;
      if (shrine?.definition.guardians.receiveBlessing) {
        applyShrineBlessings(spawn.creature, shrine.blessings);
        fortifyShrineGuardian(spawn.creature, shrine.definition, shrine.level);
        spawn.creature.stats.currentHp = spawn.creature.stats.maxHp;
        spawn.creature.stats.currentMana = spawn.creature.stats.maxMana;
      }
      const pos = { x: portal.x, y: portal.y };
      positionsRef.current[spawn.creature.id] = pos;
      nextEnemyAttack.current[spawn.creature.id] = now + 650;
      nextEnemySpell.current[spawn.creature.id] = now + 650;
      arrivals.push({
        ...spawn,
        creatureId: spec.monsterId,
        level: spec.level,
        spec,
        spawnId: portal.id,
        savedPosition: pos,
      });
    }
    // Finalized dead actors can leave the roster; pending HP-zero actors cannot.
    enemyEntriesRef.current = [
      ...enemyEntriesRef.current.filter(
        e => !deadCreatureIds.current.has(e.creature.id)
      ),
      ...arrivals,
    ];
    setEnemyEntries(enemyEntriesRef.current);
    refreshRoom(n => n + 1);
    setWaveClock(n => n + 1);
  }
  function advanceFiniteWaves(dt: number) {
    if (!wavePlan) return;
    waveElapsed.current += Math.max(0, dt);
    const batch = wavePlan.batches[nextWaveBatch.current];
    const adaptive = ROOM_WAVES.adaptive;
    const activeCleared =
      !spawnPortals.current.length &&
      enemyEntriesRef.current.every(entry =>
        (room.type !== "altar" && isMinion(entry.creature)) ||
        deadCreatureIds.current.has(entry.creature.id)
      );
    // A group can earn pressure exactly once. The strength stacks and the spawn
    // advance are both capped in config, so a fast build cannot run away forever.
    if (
      batch &&
      nextWaveBatch.current > 0 &&
      lastEarlyClearBatch.current !== nextWaveBatch.current &&
      activeCleared &&
      adaptiveRoom.current.activeBatchStartedAt !== undefined
    ) {
      lastEarlyClearBatch.current = nextWaveBatch.current;
      adaptiveRoom.current = recordAdaptiveClear(
        adaptiveRoom.current,
        waveElapsed.current - adaptiveRoom.current.activeBatchStartedAt,
        adaptive
      );
      earlyClearLevelBonus.current = adaptiveRoom.current.stacks;
    }
    if (batch) {
      const living = enemyEntriesRef.current.filter(
        entry =>
          !isMinion(entry.creature) &&
          entry.creature.isAlive() &&
          !deadCreatureIds.current.has(entry.creature.id)
      ).length;
      const baseDueAt = Math.max(
        0,
        batch.atMs - adaptiveRoom.current.spawnAdvanceMs
      );
      if (
        living <= adaptive.lowLivingThreshold &&
        adaptiveDueAt.current === undefined
      )
        adaptiveDueAt.current = Math.min(
          baseDueAt,
          waveElapsed.current + adaptive.lowLivingMaxWaitMs
        );
      const dueAt = adaptiveDueAt.current ?? baseDueAt;
      if (waveElapsed.current < dueAt) {
        setWaveClock(n => n + 1);
        return;
      }
      const batchIndex = nextWaveBatch.current++;
      adaptiveDueAt.current = undefined;
      adaptiveRoom.current = {
        ...adaptiveRoom.current,
        activeBatchStartedAt: waveElapsed.current,
      };
      const element = Object.entries(
        statisticsRef.current.packetDamageByElement
      )
        .filter(
          ([key]) =>
            key !== "true" &&
            ["physical", "fire", "cold", "light"].includes(key)
        )
        .sort(([, left], [, right]) => right - left)[0]?.[0] as
        | AdaptiveElement
        | undefined;
      for (let i = 0; i < batch.specs.length; i++) {
        // Safe arena locations, at least260px from the player where available.
        const p = positionsRef.current[player.id] ?? environment.plan.start;
        let pos = environment.plan.start;
        for (let attempt = 0; attempt < 16; attempt++) {
          pos = safeEnvironmentPoint(
            {
              x: 120 + Math.random() * (WORLD_WIDTH - 240),
              y: 140 + Math.random() * (WORLD_HEIGHT - 280),
            },
            environmentRef.current,
            ACTOR_RADIUS
          );
          if (
            Math.hypot(pos.x - p.x, pos.y - p.y) >= 260 &&
            !spawnPortals.current.some(
              other => Math.hypot(other.x - pos.x, other.y - pos.y) < 70
            )
          )
            break;
        }
        const scaled = reinforceAdaptiveSpawn(
          batch.specs[i],
          adaptiveRoom.current.stacks,
          adaptive.maxExtraRelics,
          element
        );
        spawnPortals.current.push({
          id: `wave:${batchIndex}:${i}`,
          spec: scaled,
          x: pos.x,
          y: pos.y,
          readyAt: gameClock.now() + ROOM_WAVES.portalWarningMs,
          wave: batch.wave,
        });
      }
      setPortalOpen(false);
      setRewardWindowOpen(false);
    }
    setWaveClock(n => n + 1);
  }
  function advanceComebackPickups(dt: number) {
    const alive = enemyEntriesRef.current.some(
      e => e.creature.isAlive() && !deadCreatureIds.current.has(e.creature.id)
    );
    const pending =
      spawnPortals.current.length > 0 ||
      !!(wavePlan && nextWaveBatch.current < wavePlan.batches.length);
    if (!alive && !pending) {
      comebackElapsed.current = 0;
      return;
    }
    const rules = roomCombatConfig.comeback;
    comebackElapsed.current += dt;
    while (comebackElapsed.current >= rules.rollIntervalMs) {
      comebackElapsed.current -= rules.rollIntervalMs;
      comebackTimeBonus.current += rules.rollIntervalMs / 1000;
      const h = Math.max(
        0,
        Math.min(
          1,
          1 - player.stats.currentHp / Math.max(1, player.stats.maxHp)
        )
      );
      const m = Math.max(
        0,
        Math.min(
          1,
          1 - player.stats.currentMana / Math.max(1, player.stats.maxMana)
        )
      );
      const chance = Math.min(
        rules.chanceCapPercent,
        rules.baseChancePercent +
          rules.missingHealthWeight * h * h +
          rules.missingManaWeight * m * m +
          Math.min(
            rules.timeBonusCap,
            comebackTimeBonus.current / rules.timeBonusDivisor
          )
      );
      if (Math.random() * 100 >= chance) continue;
      const healthWeight = 1 + 4 * h * h,
        manaWeight = 1 + 4 * m * m,
        shieldWeight = 1 + 2 * h * h;
      const roll = Math.random() * (healthWeight + manaWeight + shieldWeight);
      const kind: PickupKind =
        roll < healthWeight
          ? "health"
          : roll < healthWeight + manaWeight
            ? "mana"
            : "temporaryShield";
      const amount =
        kind === "health"
          ? player.stats.maxHp * rules.healthFraction
          : kind === "mana"
            ? player.stats.maxMana * rules.manaFraction
            : player.stats.maxHp * rules.shieldMaxHpFraction;
      const pos = positionsRef.current[player.id];
      if (!pos) continue;
      const angle = Math.random() * Math.PI * 2,
        distance =
          rules.spawnDistanceMin +
          Math.random() * (rules.spawnDistanceMax - rules.spawnDistanceMin);
      const point = safeEnvironmentPoint(
        {
          x: pos.x + Math.cos(angle) * distance,
          y: pos.y + Math.sin(angle) * distance,
        },
        environmentRef.current,
        12
      );
      pickupField.spawn(kind, amount, point, gameClock.now(), true);
      comebackTimeBonus.current = Math.max(
        0,
        comebackTimeBonus.current - rules.timeReductionOnSpawnSeconds
      );
      setPickupRevision(n => n + 1);
    }
  }
  function advanceAltarTime(dt: number) {
    if (
      endingRef.current ||
      !player.isAlive() ||
      !combatStarted ||
      rewardWindowOpen
    )
      return;
    advanceComebackPickups(dt);
    releaseSpawnPortals();
    if (wavePlan) {
      advanceFiniteWaves(dt);
      return;
    }
    advanceHealthOffering(dt);
    const state = altarStateRef.current;
    if (state) {
      if (!state.activated || state.closed || !combatStarted) return;
      const next = { ...state, elapsedMs: state.elapsedMs + dt };
      if (next.elapsedMs >= next.nextWaveAtMs) {
        const live = enemyEntriesRef.current.filter(
          entry =>
            entry.creature.isAlive() &&
            !deadCreatureIds.current.has(entry.creature.id)
        );
        const specs = generateAltarWave(
          next,
          run.worldId,
          room.layer,
          run.layers.length - 1,
          live.length,
          run.worldNumber
        );
        const wave = next.waveCount + 1;
        applyPressureEvent(wave, specs);
        if (specs.length)
          next.waveBaseLevel ??=
            specs[0].level -
            (wave - 1) * next.definition.waves.levelIncreasePerWave;
        next.waveCount = wave;
        next.nextWaveAtMs =
          next.elapsedMs + next.definition.waves.intervalSeconds * 1000;
        if (specs.length)
          addMetric(statisticsRef.current, room.id, "altarWavesSpawned");
      }
      publishAltarState(next);
      if (next.waveCount !== state.waveCount) altarRuntimeRef.current.save();
      return;
    }
    if (!pressureEnabled) return;
    const initialClear =
      combatStarted &&
      enemyEntriesRef.current.every(
        entry =>
          !initialEnemyIds.current.has(entry.creature.id) ||
          !entry.creature.isAlive() ||
          deadCreatureIds.current.has(entry.creature.id)
      );
    const advanced = advanceRoomPressure(
      pressureStateRef.current,
      dt,
      initialClear
    );
    pressureStateRef.current = advanced.state;
    setPressureState(advanced.state);
    if (!advanced.due || !combatStarted) return;
    const live = enemyEntriesRef.current.filter(
      entry =>
        entry.creature.isAlive() &&
        !deadCreatureIds.current.has(entry.creature.id)
    );
    const count = pressureSpawnCount(advanced.state.waveCount, live.length);
    const encounter =
      count > 0
        ? generateEncounterForLayer(
            run.worldId,
            room.layer,
            run.layers.length - 1,
            room.type === "elite" ? "elite" : "normal",
            run.worldNumber
          )
        : undefined;
    applyPressureEvent(
      advanced.state.waveCount,
      encounter?.monsters[0] ? [{ ...encounter.monsters[0], count }] : []
    );
    altarRuntimeRef.current.save();
  }
  altarRuntimeRef.current = {
    pulse: advanceAltarTime,
    save: () => {
      if (endingRef.current) return;
      try {
        savePlayerSnapshot();
        setRoomMessage("");
      } catch {
        setRoomMessage(
          "Room checkpoint could not be saved. Keep this tab open and free browser storage before leaving."
        );
      }
    },
  };
  useEffect(() => {
    let previous = gameClock.now(),
      checkpointAt = previous;
    altarRuntimeRef.current.save();
    const timer = gameClock.setInterval(() => {
      const now = gameClock.now(),
        elapsed = Math.max(0, now - previous);
      previous = now;
      altarRuntimeRef.current.pulse(elapsed);
      if (now - checkpointAt >= outcomeConfig.checkpointIntervalMs) {
        checkpointAt = now;
        altarRuntimeRef.current.save();
      }
    }, 250);
    const pagehide = () => altarRuntimeRef.current.save();
    window.addEventListener("pagehide", pagehide);
    return () => {
      gameClock.clearInterval(timer);
      window.removeEventListener("pagehide", pagehide);
      altarRuntimeRef.current.save();
    };
  }, [room.id, room.type]);

  const choiceDrop = relicDrops.find(d => d.id === relicChoiceId && !d.picked);
  const choiceRelic = choiceDrop
    ? ALL_RELICS.find(r => r.id === choiceDrop.relicId)
    : undefined;
  const currentChoiceRank = choiceRelic
    ? (activePlayerRelics[choiceRelic.id]?.level ?? 0)
    : 0;
  const nextChoiceRank = choiceRelic
    ? Math.min(getRelicMaxLevel(choiceRelic), currentChoiceRank + 1)
    : 1;
  let altarOffer: AltarOffer | undefined,
    altarOfferError = "";
  try {
    if (altarState)
      altarOffer = quoteAltarOffer(
        altarState,
        player,
        room.layer,
        run.worldNumber,
        ALL_RELICS
      );
  } catch (error) {
    altarOfferError =
      error instanceof Error ? error.message : "Altar reward data is invalid";
  }

  const shrineGuardianDescription = useMemo(
    () =>
      shrineState
        ? [
            ...describeShrineBlessings(shrineState.blessings),
            ...describeShrineChallenge(
              shrineState.definition,
              shrineState.level
            ),
          ].join(" · ")
        : undefined,
    [shrineState]
  );
  let shrineClaimWarning = "";
  if (
    shrineState &&
    !shrineState.claimed &&
    !shrineState.declined &&
    !livingEnemies.length &&
    shrineState.blessings.some(blessing => blessing.amount < 0)
  ) {
    try {
      shrineClaimWarning = getShrineClaimWarning(player, shrineState.blessings);
    } catch {
      shrineClaimWarning =
        "This shrine modifier is invalid. Decline the blessing instead.";
    }
  }
  if (
    !room.encounter &&
    room.type !== "altar" &&
    room.type !== "shrine" &&
    room.type !== "boss" &&
    room.type !== "anomaly" &&
    room.type !== "cache"
  )
    return null;
  return (
    <>
      {!deathActive && master.pending[0] && !choiceRelic && (
        <MasterRewardDialog
          key={master.pending[0].id}
          reward={master.pending[0]}
          queued={master.pending.length}
          rank={id => activePlayerRelicsRef.current[id]?.level ?? 0}
          choose={id => chooseMasterReward(master.pending[0].id, id)}
        />
      )}
      {choiceRelic && (
        <CombatDecisionDialog
          key={choiceDrop!.id}
          bufferMs={roomCombatConfig.relicPickup.inputBufferMs}
          titleId="relic-pickup-title"
          onEscape={() => chooseRelicDrop("skip")}
        >
          <span className="combat-decision-eyebrow">
            Game paused · {choiceRelic.tier} relic
          </span>
          {choiceRelic.image && (
            <img className="relic-choice-icon" src={choiceRelic.image} alt="" />
          )}
          <h1 id="relic-pickup-title">{choiceRelic.name}</h1>
          <p>{choiceRelic.description}</p>
          <p>
            {currentChoiceRank
              ? `Owned rank ${currentChoiceRank} → ${nextChoiceRank}`
              : "Equip at rank 1"}
          </p>
          <div className="relic-choice-effects">
            <RelicStackingDisplay
              relic={choiceRelic}
              level={nextChoiceRank}
              inline
            />
            {choiceRelic.effects.map((effect, index) => (
              <div key={index}>
                <RelicEffectDisplay
                  effect={effect}
                  level={nextChoiceRank}
                  maxLevel={getRelicMaxLevel(choiceRelic)}
                  rankMode="inline"
                  compact
                />
              </div>
            ))}
          </div>
          <div className="combat-decision-actions">
            <button
              type="button"
              className="combat-decision-primary"
              disabled={currentChoiceRank >= getRelicMaxLevel(choiceRelic)}
              onClick={() => chooseRelicDrop("equip")}
            >
              {currentChoiceRank >= getRelicMaxLevel(choiceRelic)
                ? "Maximum rank"
                : currentChoiceRank
                  ? "Equip / Upgrade"
                  : "Equip"}
            </button>
            {canDestroyRelics && (
              <button type="button" onClick={() => chooseRelicDrop("destroy")}>
                Destroy
                {soulsAllowed ? (
                  <>
                    {" "}
                    ·{" "}
                    <ShardAmount
                      kind="soul"
                      amount={
                        roomCombatConfig.relicPickup.destroySoulShardsByTier[
                          choiceRelic.tier
                        ]
                      }
                    />
                  </>
                ) : (
                  " · Souls unavailable"
                )}
              </button>
            )}
            <button type="button" onClick={() => chooseRelicDrop("skip")}>
              Skip · leave on ground
            </button>
          </div>
          <small>
            Skip re-arms after leaving pickup range. Destroyed relics grant no
            equip effects.
          </small>
        </CombatDecisionDialog>
      )}
      {deathActive && (
        <PlayerDefeatDialog
          saved={!!defeatSaved}
          error={outcomeError}
          onRetry={commitDefeat}
          onContinue={() => {
            if (defeatSaved) onDefeat(defeatSaved);
          }}
        />
      )}
      <CombatOptions />
      <GamePauseControls
        paused={pause.paused}
        hidden={pause.hidden}
        toggle={pause.toggle}
        showToolbar={false}
      />
      <main
        ref={pause.rootRef}
        data-game-paused={pause.paused}
        className={`room-combat-shell ${room.type === "cache" ? "room-cache-shell" : altarState ? "room-altar-shell" : shrineState ? "room-shrine-shell" : room.type === "boss" ? "room-boss-shell" : ""}`}
      >
        <CombatHudPulse>
          {() => <SpellActionHud creature={player} />}
        </CombatHudPulse>
        <PlayerCurseHud creature={player} equipment={activePlayerRelics} />
        <section ref={viewportRef} className="room-combat-canvas">
          <AbsorbedPowerBars creature={player} />
          <aside className="room-pickup-hud" aria-label="Room shards">
            <ShardAmount kind="blood" amount={rewardLedger.bloodShards} />
            <ShardAmount kind="soul" amount={rewardLedger.soulShards} />
          </aside>
          {wavePlan && (
            <small
              className="room-wave-counter"
              title={`Early-clear pressure: +${earlyClearLevelBonus.current} levels for remaining groups`}
              aria-label="Current wave"
            >
              Wave{" "}
              {Math.min(
                3,
                wavePlan.batches[Math.max(0, nextWaveBatch.current - 1)]
                  ?.wave ?? 1
              )}
              /3
            </small>
          )}
          {room.type === "boss" &&
            allEnemiesDefeated &&
            !bossLeaving &&
            (pickupField.hasGroundSoul() ||
              relicDrops.some(d => !d.picked)) && (
              <div className="room-boss-pickup-hint">
                Boss defeated — collect nearby Soul Shards and choose your
                relics.
                {!pickupField.hasGroundSoul() && (
                  <button
                    type="button"
                    onClick={() => {
                      bossRelicsDeferred.current = true;
                      setDeadRevision(n => n + 1);
                    }}
                  >
                    Continue to rest / outside loot
                  </button>
                )}
              </div>
            )}
          {roomStorageFault.current &&
            roomMessage &&
            !altarState &&
            !shrineState && (
              <aside className="room-checkpoint-alert" role="alert">
                <span>{roomMessage}</span>
                <button
                  type="button"
                  onClick={() => altarRuntimeRef.current.save()}
                >
                  Retry checkpoint
                </button>
              </aside>
            )}

          {room.type === "boss" && (
            <CombatHudPulse>
              {() => (
                <section className="room-boss-hud" aria-label="Boss health">
                  {enemyEntries
                    .filter(
                      entry =>
                        entry.spec.role === "boss" ||
                        getCreatureTemplate(entry.creatureId)?.rarityRole ===
                          "Boss"
                    )
                    .map(entry => (
                      <div key={entry.creature.id}>
                        <div className="boss-health-title">
                          <strong>
                            {getCreatureTemplate(entry.creatureId)?.name ??
                              entry.creatureId}
                          </strong>
                          <span>
                            Lv. {entry.level} ·{" "}
                            {Math.ceil(entry.creature.stats.currentHp)} /{" "}
                            {Math.ceil(entry.creature.stats.maxHp)} HP
                          </span>
                        </div>
                        <meter
                          min={0}
                          max={Math.max(1, entry.creature.stats.maxHp)}
                          value={Math.max(0, entry.creature.stats.currentHp)}
                          aria-label={`${getCreatureTemplate(entry.creatureId)?.name ?? entry.creatureId} health`}
                        />
                      </div>
                    ))}
                  {!enemyEntries.length && <strong>Boss defeated</strong>}
                </section>
              )}
            </CombatHudPulse>
          )}

          {pressureEnabled && player.isAlive() && !endingRef.current && (
            <div
              className="altar-room-status"
              role="timer"
              aria-label="Room pressure"
            >
              <span className={pressureState.waveCount > 0 ? "danger" : ""}>
                {pressureState.waveCount === 0 ? "Pressure" : "Next wave"} in{" "}
                {Math.max(
                  0,
                  Math.ceil(
                    (pressureState.nextWaveAtMs - pressureState.elapsedMs) /
                      1000
                  )
                )}
                s · {livingEnemies.length}/{ROOM_PRESSURE.livingCap}
              </span>
            </div>
          )}
          {altarState && altarState.activated && !altarState.closed && (
            <div
              className="altar-room-status"
              role="timer"
              aria-label="Next monster wave"
            >
              <span className={altarState.waveCount > 0 ? "danger" : ""}>
                {altarState.waveCount === 0 ? "First wave" : "Next wave"} in{" "}
                {Math.max(
                  0,
                  Math.ceil(
                    (altarState.nextWaveAtMs - altarState.elapsedMs) / 1000
                  )
                )}
                s
              </span>
            </div>
          )}
          {altarState && (
            <AltarPanel
              state={altarState}
              offer={altarOffer}
              catalog={ALL_RELICS}
              inRange={nearPlayer(ALTAR_POSITION.x, ALTAR_POSITION.y, 220)}
              busy={
                altarCommitBusy.current ||
                roomStorageFault.current ||
                !!altarOfferError ||
                !combatStarted ||
                !player.isAlive()
              }
              message={altarOfferError || roomMessage}
              saveNeeded={roomStorageFault.current}
              onSave={() => altarRuntimeRef.current.save()}
              onSacrifice={commitAltarOffering}
              offeringActive={healthOfferingActive}
              onToggleOffering={toggleHealthOffering}
            />
          )}
          {shrineState &&
            nearPlayer(
              SHRINE_POSITION.x,
              SHRINE_POSITION.y,
              shrineState.definition.claim.range
            ) && (
              <ShrinePanel
                state={shrineState}
                guardians={livingEnemies.length + spawnPortals.current.length}
                wavesPending={!allSpawnsReleased}
                inRange={nearPlayer(
                  SHRINE_POSITION.x,
                  SHRINE_POSITION.y,
                  shrineState.definition.claim.range
                )}
                busy={
                  shrineCommitBusy.current ||
                  roomStorageFault.current ||
                  !combatStarted ||
                  !player.isAlive()
                }
                message={roomMessage}
                saveNeeded={roomStorageFault.current}
                onClaim={claimShrineBlessing}
                onDecline={declineShrineBlessing}
                claimWarning={shrineClaimWarning}
                onSave={() => altarRuntimeRef.current.save()}
              />
            )}
          <div
            ref={projectWorldRef}
            className="room-combat-world"
            style={{
              width: WORLD_WIDTH,
              height: WORLD_HEIGHT,
              transformOrigin: "top left",
            }}
          >
            <CombatParticleLayer
              creatures={combatCreatures}
              position={worldPosition}
            />
            <CombatPickupLayer field={pickupField} />
            {room.type === "cache" && (
              <div
                className={`room-cache-chests ${nearPlayer(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 170) ? "in-range" : ""}`}
                aria-label="Cache chests"
              >
                <button
                  type="button"
                  className={`room-cache-chest free ${cacheChestOpened ? "opened" : ""}`}
                  aria-label="Free cache chest"
                  title="Press E near the chest"
                >
                  {cacheChestOpened && (
                    <>
                      <img src="/images/caches/cache-chest-open.png" alt="" />
                      <span className="cache-open-burst">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    </>
                  )}{" "}
                  {!cacheChestOpened && <kbd>Press E</kbd>}
                </button>
              </div>
            )}
            {spawnPortals.current.map(p => (
              <div
                key={p.id}
                className="room-spawn-portal"
                style={{ left: p.x, top: p.y }}
                role="img"
                aria-label="One enemy spawning"
              >
                <i />
                <b>1</b>
              </div>
            ))}
            {!combatStarted &&
              enemyEntries.map(e => {
                const p = positionsRef.current[e.creature.id];
                return p ? (
                  <div
                    key={e.creature.id}
                    className="room-spawn-portal"
                    style={{ left: p.x, top: p.y }}
                    role="img"
                    aria-label="One enemy spawning"
                  >
                    <i />
                    <b>1</b>
                  </div>
                ) : null;
              })}
            <SpatialSkillLayer
              creatures={combatCreatures}
              position={worldPosition}
              portrait={worldPortrait}
            />
            <PeriodicAuraLayer
              creatures={combatCreatures}
              position={worldPosition}
            />
            <SpellEffectLayer creatures={combatCreatures} />
            <CombatStatusLayer
              creatures={combatCreatures}
              position={worldPosition}
            />
            <div className="room-combat-distance-glow" />
            <div className="room-combat-grid" aria-hidden="true" />
            {activeObstacles(environment).map(wall => (
              <div
                key={wall.id}
                className="room-cover-wall"
                style={{
                  left: wall.x,
                  top: wall.y,
                  width: wall.width,
                  height: wall.height,
                }}
                aria-label="Solid wall: projectile cover"
              />
            ))}
            {altarState && (
              <>
                <div
                  className="altar-floor-ring"
                  aria-hidden="true"
                  style={{ left: ALTAR_POSITION.x, top: ALTAR_POSITION.y + 70 }}
                />
                  {altarSacrificePulse > 0 && (
                    <div
                      key={altarSacrificePulse}
                      className="altar-sacrifice-effect"
                      aria-hidden="true"
                      style={{ left: ALTAR_POSITION.x, top: ALTAR_POSITION.y }}
                    >
                      <i className="altar-sacrifice-beam" />
                      <i className="altar-sacrifice-ring" />
                      {Array.from({ length: 8 }, (_, index) => <i className="altar-sacrifice-mote" key={index} />)}
                    </div>
                  )}
                <div
                  className={`room-altar-object ${altarState.activated ? "active" : ""} ${altarState.closed ? "sealed" : ""} ${altarState.variant.resource === "mana" ? "mana" : ""}`}
                  style={{ left: ALTAR_POSITION.x, top: ALTAR_POSITION.y }}
                >
                  <img
                     src="/images/altars/blood-altar-sacrifice.png"
                     alt="Obsidian altar with a glowing blood basin and ritual bones"
                  />
                </div>
              </>
            )}
            {shrineState && (
              <>
                <div
                  className="shrine-floor-ring"
                  aria-hidden="true"
                  style={{
                    left: SHRINE_POSITION.x,
                    top: SHRINE_POSITION.y + 125,
                  }}
                />
                <button
                  type="button"
                  className={`room-shrine-object ${shrineState.definition.tier === "ascendant" ? "ascendant" : ""} ${!allSpawnsReleased || livingEnemies.length + spawnPortals.current.length ? "guarded" : "unlocked"} ${shrineState.claimed || shrineState.declined ? "claimed" : ""}`}
                  style={{ left: SHRINE_POSITION.x, top: SHRINE_POSITION.y }}
                  onClick={claimShrineBlessing}
                  disabled={
                    shrineState.claimed ||
                    !!shrineState.declined ||
                    !!shrineClaimWarning ||
                    !allSpawnsReleased ||
                    livingEnemies.length + spawnPortals.current.length > 0 ||
                    !combatStarted ||
                    !player.isAlive() ||
                    roomStorageFault.current
                  }
                  aria-label={
                    shrineState.declined
                      ? "Blessing declined"
                      : shrineState.claimed
                        ? "Blessing taken"
                        : !allSpawnsReleased ||
                            livingEnemies.length + spawnPortals.current.length
                          ? "Guarded shrine"
                          : "Take shrine blessing"
                  }
                >
                  <img
                    src="/shrines/crystal-shrine.svg"
                    alt="Ancient stone arch, hanging rune banners and a luminous blue crystal above a stepped pedestal"
                  />
                  <span>
                    {shrineState.declined
                      ? "Blessing declined"
                      : shrineState.claimed
                        ? "Blessing taken"
                        : !allSpawnsReleased ||
                            livingEnemies.length + spawnPortals.current.length
                          ? "Guarded"
                          : "Take blessing"}
                  </span>
                </button>
              </>
            )}
            {enemyEntries
              .filter(
                entry =>
                  combatStarted &&
                  !deadCreatureIds.current.has(entry.creature.id)
              )
              .map(entry => {
                const enemy = entry.creature;
                const template = getCreatureTemplate(entry.creatureId);
                return (
                  <button
                    key={enemy.id}
                    ref={actorRef(enemy.id)}
                    className={`room-combat-actor room-enemy ${isMinion(enemy) ? "room-minion-actor" : ""} ${enemy.isAlive() ? "" : "dead"}`}
                    style={{ left: 0, top: 0 }}
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      if (getDeveloperMode()) setSelectedRelicOwner(enemy);
                    }}
                  >
                    <RelicProcVisual creature={enemy} />
                    <span className="room-actor-glyph creature-portrait-frame combat-hit-frame">
                      <CombatCreaturePortrait
                        creature={enemy}
                        position={worldPosition}
                        creatureId={entry.creatureId}
                        picture={template?.picture}
                        name={template?.name ?? entry.creatureId}
                        curseIntensity={Object.values(getOwnedRelics(enemy))
                          .filter(active => active.relic.type === "curse")
                          .reduce((total, active) => total + active.level, 0)}
                      />
                    </span>
                    <strong>
                      {template?.name ?? entry.creatureId} Lv. {entry.level}
                    </strong>
                    <small title={shrineGuardianDescription}>
                      {enemy.isAlive()
                        ? shrineState
                          ? "Blessed guardian"
                          : room.type === "boss"
                            ? "World boss"
                            : "Hostile"
                        : "Defeated"}
                    </small>
                    <CreatureResourceBars
                      creature={enemy}
                      minion={isMinion(enemy)}
                      presentation={
                        entry.spec.role === "boss" ||
                        template?.rarityRole === "Boss"
                          ? "boss"
                          : "monster"
                      }
                    />
                  </button>
                );
              })}

            <button
              ref={actorRef(player.id)}
              className={`room-combat-actor room-player ${player.isAlive() ? "" : "dead"}`}
              style={{ left: 0, top: 0 }}
              type="button"
              onClick={event => {
                event.stopPropagation();
                setSelectedRelicOwner(player);
              }}
            >
              <RelicProcVisual creature={player} />
              <span className="room-actor-glyph creature-portrait-frame combat-hit-frame">
                <CombatCreaturePortrait
                  creature={player}
                  position={worldPosition}
                  creatureId="player"
                  name="Adventurer"
                  curseIntensity={Object.values(getOwnedRelics(player))
                    .filter(active => active.relic.type === "curse")
                    .reduce((total, active) => total + active.level, 0)}
                />
              </span>
              <small>WASD movement • manual attacks</small>
              <CreatureResourceBars creature={player} />
            </button>

            <CampaignProjectileLayer
              store={projectileStore}
              position={worldPosition}
            />
            {relicDrops
              .filter(drop => !drop.picked)
              .map(drop => {
                const relic = ALL_RELICS.find(item => item.id === drop.relicId);
                return (
                  <button
                    key={drop.id}
                    type="button"
                    className={`room-relic-drop ${drop.flying ? "flying" : ""} ${drop.id.startsWith("cache-chest-") ? "cache-launch" : ""}`}
                    style={{ left: drop.x, top: drop.y }}
                    title={`Pick up ${relic?.name ?? drop.relicId}`}
                    onClick={() => pickupRelicDrop(drop.id)}
                  >
                    {relic?.image ? (
                      <img src={relic.image} alt="" />
                    ) : (
                      <Gem size={22} />
                    )}
                  </button>
                );
              })}
            {portalOpen && (
              <button
                type="button"
                className="room-exit-portal"
                style={{ left: WORLD_WIDTH / 2, top: 110 }}
                title="Exit room"
                onClick={() => {
                  if (
                    player.isAlive() &&
                    nearPlayer(WORLD_WIDTH / 2, 110, 180) &&
                    enemyEntriesRef.current.filter(entry => !isMinion(entry.creature)).every(
                      entry =>
                        !entry.creature.isAlive() ||
                        deadCreatureIds.current.has(entry.creature.id)
                    )
                  ) {
                    setRewardWindowOpen(true);
                  }
                }}
              >
                <span className="portal-aura" aria-hidden="true" />
                <span className="portal-rings" aria-hidden="true"><i /><i /><i /></span>
                <span className="portal-vortex" aria-hidden="true" />
                <span className="portal-motes" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
                <Sparkles className="portal-sigil" size={32} aria-hidden="true" />
                <span className="portal-label">EXIT</span>
              </button>
            )}
          </div>

          {!combatStarted && (
            <div className="room-combat-countdown">
              <span>COMBAT BEGINS IN</span>
              <strong>{countdown}</strong>
              <small>Enemies are visible. Combat has not started.</small>
            </div>
          )}
          {selectedRelicOwner && (
            <div
              className="test-creature-relics test-creature-relics-enemy room-owned-relics"
              onMouseDown={event => event.stopPropagation()}
            >
              <button
                type="button"
                className="room-relic-list-close"
                aria-label="Close relic list"
                onClick={() => {
                  setSelectedRelicOwner(null);
                  setHoveredEquippedRelic(null);
                  setHoveredRelicLevel(undefined);
                }}
              >
                <X size={18} />
              </button>
              {(["relics", "curses", "soul"] as const).map(kind => (
                <div key={kind} className={`owned-effect-group owned-${kind}`}>
                  <small>{kind}</small>
                  {Object.values(getOwnedRelics(selectedRelicOwner))
                    .filter(
                      active =>
                        (active.relic.type === "curse"
                          ? "curses"
                          : active.relic.type === "soul"
                            ? "soul"
                            : "relics") === kind
                    )
                    .map(active => (
                      <button
                        key={active.relic.id}
                        className={`test-equipped-relic ${active.relic.type === "curse" ? "curse-icon" : ""}`}
                        onMouseEnter={() => {
                          setHoveredEquippedRelic(active.relic);
                          setHoveredRelicLevel(active.level);
                        }}
                        onMouseLeave={() =>
                          gameClock.setTimeout(
                            () =>
                              setHoveredEquippedRelic(current =>
                                current?.id === active.relic.id ? null : current
                              ),
                            120
                          )
                        }
                        title={`${active.relic.name} · Lv. ${active.level}`}
                      >
                        {active.relic.image ? (
                          <img src={active.relic.image} alt="" />
                        ) : (
                          <Gem size={14} />
                        )}
                        <span className="room-relic-level-badge">
                          {active.level}
                        </span>
                      </button>
                    ))}
                </div>
              ))}
              {shrineState &&
                (selectedRelicOwner !== player || shrineState.claimed) && (
                  <div className="owned-shrine-bonus">
                    <small>Shrine blessing</small>
                    {describeShrineBlessings(shrineState.blessings).map(
                      label => (
                        <span key={label}>{label}</span>
                      )
                    )}
                    {selectedRelicOwner !== player &&
                      shrineState.definition.tier === "ascendant" &&
                      describeShrineChallenge(
                        shrineState.definition,
                        shrineState.level
                      ).map(label => <span key={label}>{label}</span>)}
                  </div>
                )}
              {hoveredEquippedRelic && (
                <article className="test-creature-relic-hover-card test-creature-relic-hover-card-enemy room-relic-hover">
                  <div className="test-relic-hover-image">
                    {hoveredEquippedRelic.image ? (
                      <img src={hoveredEquippedRelic.image} alt="" />
                    ) : (
                      <Gem size={24} />
                    )}
                  </div>
                  <div>
                    <strong>{hoveredEquippedRelic.name}</strong>
                    <span className="test-relic-hover-rarity">
                      {hoveredEquippedRelic.type === "curse"
                        ? "Curse · Permanent"
                        : hoveredEquippedRelic.type === "soul"
                          ? "Soul · Permanent"
                          : hoveredEquippedRelic.tier}
                    </span>
                  </div>
                  <p>{hoveredEquippedRelic.description}</p>
                  <div className="test-relic-hover-effects">
                    <RelicStackingDisplay
                      relic={hoveredEquippedRelic}
                      level={hoveredRelicLevel}
                      creature={selectedRelicOwner ?? undefined}
                      inline
                    />
                    {hoveredEquippedRelic.effects.map((effect, index) => (
                      <div key={index} className="test-relic-hover-effect-item">
                        <RelicEffectDisplay
                          effect={effect}
                          level={hoveredRelicLevel}
                          maxLevel={getRelicMaxLevel(hoveredEquippedRelic)}
                          rankMode="inline"
                          compact
                        />
                      </div>
                    ))}
                  </div>
                  <div className="test-relic-hover-tags">
                    {hoveredEquippedRelic.tags.map(tag => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </article>
              )}
            </div>
          )}
          {impacts.map(impact => (
            <CombatImpactVisual key={impact.id} impact={impact} />
          ))}
          {resourceFeedback.map(feedback => (
            <ResourceFeedbackVisual key={feedback.id} feedback={feedback} />
          ))}

          {!deathActive && (!player.isAlive() || endingRef.current) && (
            <div className="room-combat-overlay" role="status">
              <h2>
                {bossLeaving
                  ? "Boss defeated"
                  : departurePending.current
                    ? "Leaving room"
                    : "Run ended"}
              </h2>
              <p className={bossLeaving ? "boss-departure-glow" : undefined}>
                {bossLeaving
                  ? "Leaving the chamber…"
                  : "Saving your earned rewards…"}
              </p>
              {outcomeError && (
                <>
                  <p role="alert">{outcomeError}</p>
                  <button
                    onClick={
                      departurePending.current || bossLeaving
                        ? claimRoomRewards
                        : commitDefeat
                    }
                  >
                    Retry saving
                  </button>
                </>
              )}
            </div>
          )}
          {player.isAlive() && rewardWindowOpen && (
            <div className="room-combat-overlay">
              <h2>Claim room rewards</h2>
              <p>
                {rewardLedger.exp} Blood / Body XP,{" "}
                {rewardAmounts(rewardLedger, soulsAllowed).soulExp} Soul XP,{" "}
                <ShardAmount kind="blood" amount={rewardLedger.bloodShards} />{" "}
                <ShardAmount kind="soul" amount={rewardLedger.soulShards} />
                {rewardLedger.relicDrops.length
                  ? `, relics: ${rewardLedger.relicDrops.map(id => ALL_RELICS.find(relic => relic.id === id)?.name ?? id).join(", ")}`
                  : ""}
                .
              </p>
              <button onClick={claimRoomRewards}>
                Claim rewards / Leave room
              </button>
              {altarState && !altarState.closed && (
                <button onClick={() => setRewardWindowOpen(false)}>
                  Keep making offerings
                </button>
              )}
              {roomMessage && <p role="status">{roomMessage}</p>}
            </div>
          )}
        </section>
        <aside className={`run-master-progress ${masterLevelBurst ? "level-up" : ""}`} aria-label="Run experience">
          {masterLevelBurst > 0 && (
            <span className="master-level-particles" key={masterLevelBurst} aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => <i key={index} />)}
            </span>
          )}
          <div
            role="progressbar"
            aria-label="Next Master relic reward"
            aria-valuemin={0}
            aria-valuemax={masterRequirement(master.level)}
            aria-valuenow={master.xp}
          >
            <i
              style={{
                width: `${Math.min(100, (master.xp / masterRequirement(master.level)) * 100)}%`,
              }}
            />
          </div>
        </aside>
        <CombatHudPulse>
          {() => (
            <aside className="room-spell-bar" aria-label="Player spell loadout">
              <DashHud
                creature={player}
                onDash={playerDash}
                disabled={
                  !combatStarted || rewardWindowOpen || endingRef.current
                }
              />
              {Array.from({ length: 5 }, (_, index) => {
                const spellId =
                  spellLoadout[index] ??
                  (index === 0 ? DEFAULT_SPELL_ID : null);
                const spell = spellId
                  ? (spellDefinitions as Record<string, any>)[spellId]
                  : null;
                const ratio = cooldownRatio(index);
                const ready = ratio <= 0;
                const cooldownReduced =
                  (cooldownReductionPulses[index] ?? -Infinity) + 700 >
                  gameClock.now();
                const summonStatus = spell?.spatialProgram?.type === "summon"
                  ? getSummonSkillStatus(player, spell.spatialProgram.skill, getCreatureSpellRank(player, spellId!))
                  : undefined;
                return (
                  <button
                    key={index}
                    className={`room-spell-slot ${ready ? "ready" : "cooldown"}${cooldownReduced ? " cooldown-reduced" : ""}`}
                    onClick={() => playerSpell(gameClock.now(), index)}
                    title={
                      index >= unlockedSpellSlotCount
                        ? getSpellSlotUnlockText(index)
                        : spell
                          ? `${spell.name} · Lv. ${getCreatureSpellRank(player, spellId!)}${canPlayerEquipSpell(spellId!) ? "" : " · Requires developer mode or an earned unlock"}`
                          : "Empty spell slot"
                    }
                    disabled={
                      index >= unlockedSpellSlotCount ||
                      !spell ||
                      !canPlayerEquipSpell(spellId!)
                    }
                    style={{ "--cooldown-ratio": ratio } as CSSProperties}
                  >
                    <span className="room-spell-key">{SLOT_KEYS[index]}</span>
                    {spell ? (
                      <img src={`/spells/${spellId}.svg`} alt="" />
                    ) : (
                      <Sparkles size={18} />
                    )}
                    {summonStatus && <b className="room-spell-minion-count" aria-label={`${summonStatus.living} of ${summonStatus.maximum} minions alive`}>{summonStatus.living}/{summonStatus.maximum}</b>}
                    <small className="room-spell-mana">
                      {spellManaCost(spellId)} mana
                    </small>
                    {ratio > 0 && (
                      <b className="room-spell-cooldown-text">
                        {Math.ceil(
                          ((spellCooldownsRef.current[index] ?? 0) -
                            gameClock.now()) /
                            1000
                        )}
                        s
                      </b>
                    )}
                    <span className="room-spell-cooldown-ring" />
                    {cooldownReduced && (
                      <span
                        className="room-spell-cooldown-particles"
                        aria-hidden="true"
                      >
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </button>
                );
              })}
            </aside>
          )}
        </CombatHudPulse>
      </main>
    </>
  );
}

function StaticSpellBar() {
  const slots = getSpellLoadout();
  const keys = ["RMB", "1 / &", "2 / é", "3 / ”", "4 / ’"];
  const manaCost = (spellId: string | null) => {
    if (!spellId) return 0;
    const amount =
      ((spellDefinitions as Record<string, any>)[spellId]?.costs ?? []).find(
        (cost: any) => cost.resource === "mana"
      )?.amount ?? 0;
    return Array.isArray(amount)
      ? (amount[Math.min(amount.length - 1, getPlayerSpellRank(spellId) - 1)] ??
          0)
      : typeof amount === "number"
        ? amount
        : "—";
  };
  return (
    <aside
      className="room-spell-bar room-spell-bar-static"
      aria-label="Player spell loadout"
    >
      {slots.map((spellId, index) => {
        const spell = spellId
          ? (spellDefinitions as Record<string, any>)[spellId]
          : null;
        return (
          <button
            key={index}
            className="room-spell-slot ready"
            title={
              spell
                ? `${spell.name} · Lv. ${getPlayerSpellRank(spellId!)}`
                : "Empty spell slot"
            }
            disabled={!spell}
          >
            <span className="room-spell-key">{keys[index]}</span>
            {spell ? (
              <img src={`/spells/${spellId}.svg`} alt="" />
            ) : (
              <Sparkles size={18} />
            )}
            <small className="room-spell-mana">{manaCost(spellId)} mana</small>
          </button>
        );
      })}
    </aside>
  );
}

export default function RoomPage() {
  const [, params] = useRoute("/room/:runId/:roomId");
  const [, navigate] = useLocation();
  const [run, setRun] = useState<Run | null>(null);
  const [room, setRoom] = useState<RunRoom | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    try {
      const runId = params?.runId || getActiveRunId();
      let next = getRuns().find(r => r.id === runId) ?? null;
      if (next && next.status !== "active") {
        navigate(getTerminalRunDestination(next));
        return;
      }
      if (next?.departure) {
        next = settleRoomDeparture(next);
        if (next.status === "complete") finishRun(next, "victory");
        navigate(
          next.status === "complete"
            ? `/run-results/${next.id}`
            : getActiveRunDestination(next)
        );
        return;
      }
      if (next?.bossTransition) {
        navigate(getActiveRunDestination(next));
        return;
      }
      if (next && params?.roomId !== next.currentRoomId) {
        navigate(`/world-map/${next.id}`);
        return;
      }
      if (next) next = beginRoomAttempt(next);
      setRun(next);
      setRoom(next && params?.roomId ? getRoom(next, params.roomId) : null);
      setLoadError("");
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Could not load room. Retry without starting another attempt."
      );
    }
  }, [params?.runId, params?.roomId]);
  useEffect(() => {
    const sync = () => {
      const saved = getRuns().find(r => r.id === params?.runId);
      if (saved && saved.status !== "active")
        navigate(getTerminalRunDestination(saved));
      else if (saved?.bossTransition) navigate(getActiveRunDestination(saved));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [params?.runId, navigate]);
  const finish = useCallback(
    (savedRun?: Run) => {
      const validSavedRun =
        savedRun && typeof savedRun === "object" && "currentRoomId" in savedRun
          ? savedRun
          : undefined;
      const sourceRun =
        validSavedRun ??
        (run ? (getRuns().find(item => item.id === run.id) ?? run) : null);
      if (!sourceRun || !room) {
        navigate("/main");
        return;
      }
      const next = sourceRun.completedRoomIds.includes(room.id)
        ? sourceRun
        : completeCurrentRoom(sourceRun);
      if (next?.bossTransition) {
        navigate(getActiveRunDestination(next));
      } else if (next?.status === "complete") {
        try {
          finishRun(next, "victory");
        } catch {
          /* Results route offers settlement retry. */
        }
        navigate(`/run-results/${next.id}`);
      } else if (next) navigate(`/world-map/${next.id}`);
      else navigate(`/world-map/${sourceRun.id}`);
    },
    [navigate, room, run]
  );
  if (!run || !room)
    return (
      <main className="empty-room-shell biome-ember">
        <div className="empty-room-center">
          <Circle size={18} />
          <p className="eyebrow">ROOM UNAVAILABLE</p>
          <h1>The room is uninscribed.</h1>
          {loadError && (
            <>
              <p role="alert">{loadError}</p>
              <button onClick={() => window.location.reload()}>
                Retry loading / settlement
              </button>
            </>
          )}
          <button
            className="room-exit-button"
            onClick={() => navigate("/main")}
          >
            <ArrowLeft size={16} /> Return to chamber
          </button>
        </div>
        <StaticSpellBar />
      </main>
    );
  if (
    room.type === "cache" ||
    room.type === "anomaly" ||
    room.type === "altar" ||
    room.type === "shrine" ||
    room.type === "boss" ||
    ((room.type === "encounter" || room.type === "elite") && room.encounter)
  )
    return (
      <RoomCombat
        key={room.id}
        run={run}
        room={room}
        onComplete={finish}
        onDefeat={savedRun => navigate(getTerminalRunDestination(savedRun))}
      />
    );
  return (
    <main className="empty-room-shell biome-ember">
      <header className="empty-room-header">
        <button className="room-map-link" onClick={() => finish()}>
          <ArrowLeft size={15} /> World map
        </button>
        <div className="room-brand">
          <span>RELICS / ROOM</span>
        </div>
      </header>
      <section className={`empty-room-canvas room-type-${room.type}`}>
        <div className="empty-room-mark">
          <Sparkles size={22} />
        </div>
        <p className="eyebrow">{ROOM_TYPE_LABELS[room.type]}</p>
        <h1>{room.title}</h1>
        <p className="empty-room-copy">This room is not a combat room yet.</p>
        <button className="room-complete-button" onClick={() => finish()}>
          Complete room
        </button>
      </section>
      <StaticSpellBar />
    </main>
  );
}
