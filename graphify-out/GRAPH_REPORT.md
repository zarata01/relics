# Graph Report - lib  (2026-10-29)

## Corpus Check
- 183 files · ~75,476 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2155 nodes · 5874 edges · 93 communities (85 shown, 8 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 158 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Get Relic Value()
- Soul Tree Definition
- Ailment System
- Spell Action Runtime
- Relic Stacking
- Structured Relics
- Get Creature Templates()
- Relic Transient Effects
- Damage Feedback
- Run Storage
- Counters
- Effect Animation Definition
- Relic Spell System
- Types
- Printer
- Spell Loadout
- Game Storage
- Runtime
- Creature
- Sacrifice Rewards
- Relic Types
- Spell Programs
- Spell System
- Game Clock
- Damage Status System
- Auto Attack Projectile
- Run Outcome
- Cache System
- Spell Ranks
- Body Ascension
- Types 2
- Relic Spell Types
- Rooms
- Shrine System
- Projectile Homing
- Resource Events
- Room Environment
- Combat Particle Requests
- Creature Death
- Spell Stat Buffs
- Worlds
- Periodic Auras
- Combat Rules
- Combat Pickups
- Spell Printer
- Relic Spell Printer
- Acts
- Facts
- Creature Hitbox
- Formatters
- Monster Spell Catalog
- Absorbed Power System
- Hit Damage Marks
- Creature Regen System
- Structured Relics 2
- Boss System
- Resource Bar Scheduler
- Shield Events
- Monster Balance
- Spell Loadout 2
- Run Player Snapshot
- Enemy Movement
- Worlds 2
- Formatters 2
- Healing Events
- Relic Stacking Printer
- Spell Volley
- Mana Spending
- Resource Bar Motion
- Bestiary Progress
- Give Stats Based On Stat
- Combat Telemetry
- Types 3
- Deferred Persistence
- Spell Modifiers
- Load Server Relic Data()
- Test Combat Actors
- Progression Notices
- Registry
- Reduce Cooldown
- Room Pressure
- Room Waves
- Server Persistence
- Creatures
- Progression Tree
- Relic Room Rewards
- Campaign Projectiles
- Combat Frame Presentation
- Mechanics
- Projectile Presentation
- Lifecycle
- Lifecycle 2

## God Nodes (most connected - your core abstractions)
1. `Creature` - 140 edges
2. `evaluateCombatRule()` - 43 edges
3. `conditionIsMet()` - 37 edges
4. `castSpell()` - 36 edges
5. `resolveCreatureHitCore()` - 35 edges
6. `getSpellScalingProfile()` - 34 edges
7. `getSpellLevelValue()` - 33 edges
8. `gameClock` - 31 edges
9. `updateRelicSpells()` - 31 edges
10. `resolveSpellAmount()` - 31 edges

## Surprising Connections (you probably didn't know these)
- `updatePeriodicResourceActions()` --calls--> `notifyFormulaResourcePulse()`  [EXTRACTED]
  relicEffects/runtime.ts → structuredRelics.ts
- `createRoomWavePlan()` --calls--> `generateEncounterForLayer()`  [EXTRACTED]
  roomWaves.ts → worlds/index.ts
- `generateAltarWave()` --calls--> `generateEncounterForLayer()`  [EXTRACTED]
  altarSystem.ts → worlds/index.ts
- `applyDamageLayer()` --calls--> `isInvulnerable()`  [EXTRACTED]
  damage/applyDamage.ts → battleProtection.ts
- `bossPassiveDefenseLines()` --calls--> `formatStatLabel()`  [EXTRACTED]
  bossPrinter.ts → descriptions/formatters.ts

## Import Cycles
- 3-file cycle: `combatRules.ts -> relicStacking.ts -> relicEffects/conditions.ts -> combatRules.ts`
- 3-file cycle: `combatRules.ts -> relicStacking.ts -> spellSystem.ts -> combatRules.ts`
- 4-file cycle: `combatRules.ts -> relicStacking.ts -> spellScaling.ts -> spellSystem.ts -> combatRules.ts`

## Communities (93 total, 8 thin omitted)

### Community 1 - "Soul Tree Definition"
Cohesion: 0.01
Nodes (6): NODES, SOUL_RELIC_BY_ID, SOUL_TREE_RESET_FEE, SOUL_TREES, SoulTreeDefinition, SoulTreeNode

### Community 2 - "Ailment System"
Cohesion: 0.05
Nodes (77): ActionDefense, actionImmuneTo(), ActionInterruption, defenses, interrupts, ownActionDefense(), ownActionInterruption(), requestActionInterruption() (+69 more)

### Community 3 - "Spell Action Runtime"
Cohesion: 0.07
Nodes (76): createSpellProjectile(), castSpell(), CastSpellResult, getBaseSpellCooldown(), getSpellCooldown(), playableElements, randomElement(), SpellId (+68 more)

### Community 4 - "Relic Stacking"
Cohesion: 0.08
Nodes (65): advanceLocalObjectives(), advanceStackingTime(), calculateStackBasedValue(), cap(), changeGrant(), cleanObjectiveState(), clearGrants(), consumeCompletedStackBank() (+57 more)

### Community 5 - "Structured Relics"
Cohesion: 0.06
Nodes (44): clearOutgoingAilments(), getAilmentFacts(), getAilmentIndicators(), AutoChain, autoChainIndicators(), Charge, charges, clearAutoChain() (+36 more)

### Community 6 - "Get Creature Templates()"
Cohesion: 0.04
Nodes (6): CREATURE_ELEMENTS, DEFAULT_ELEMENTS, RELICS_BY_ID, TEMPLATE_BY_ID, TEMPLATES, WORLD_SCALING

### Community 7 - "Relic Transient Effects"
Cohesion: 0.11
Nodes (45): launchAutoAttack(), evaluateCombatRule(), readRuleValue(), emitCombatTelemetry(), canEnterEffectNode(), EFFECT_NODE_ACTIVATION_LIMIT, effectNodeId(), enterEffectNode() (+37 more)

### Community 8 - "Damage Feedback"
Cohesion: 0.10
Nodes (31): CombatImpact, createCombatImpact(), DAMAGE_FEEDBACK_LIFETIME_MS, DamageFeedbackMotion, getDamageFeedbackMotion(), hashText(), getHitElementStyle(), getHitParticle() (+23 more)

### Community 9 - "Run Storage"
Cohesion: 0.08
Nodes (41): CacheRoomState, choices(), earnMasterXp(), MASTER_RULES, masterRequirement(), MasterReward, normalizeMasterProgress(), RunMasterProgress (+33 more)

### Community 10 - "Counters"
Cohesion: 0.10
Nodes (29): COUNTER_IMPLEMENTATION_STATUS, CounterKey, CounterState, createCounterState(), getCounter(), prune(), recordAutoAttack(), resetRoomCounters() (+21 more)

### Community 11 - "Effect Animation Definition"
Cohesion: 0.06
Nodes (7): definitions, EffectAnimationDefinition, getEffectAnimation(), AnimatedSpell, listeners, resolveSpellAnimation(), SpellAnimationEvent

### Community 12 - "Relic Spell System"
Cohesion: 0.14
Nodes (31): collectAilmentTicks(), withManaSpendLineage(), cooldownReductionAmount(), areaTargets(), AuraState, castRelicSpell(), distance(), elements (+23 more)

### Community 13 - "Types"
Cohesion: 0.18
Nodes (20): AutoAttackProjectile, absorbLayer(), alignmentLayer(), blockLayer(), dodgeLayer(), durabilityLayer(), applyAutoAttackLifesteal(), applyOmnivamp() (+12 more)

### Community 14 - "Printer"
Cohesion: 0.08
Nodes (27): plainDescriptionText(), statInfoFor(), ACT_DESCRIPTION_FORMATTERS, actionParameterFields, basicCondition(), conditionParameterFields, conditions, cooldownDetails() (+19 more)

### Community 15 - "Spell Loadout"
Cohesion: 0.12
Nodes (28): getMonsterSpellEntries(), getMonsterSpellKillRequirements(), isUniqueMonsterSpell(), AchievementBatch, beginSpellAchievementBatch(), DEFAULT_SPELL_ID, DEFAULT_UNLOCKED_SPELL_SLOTS, defaultAchievementState() (+20 more)

### Community 16 - "Game Storage"
Cohesion: 0.14
Nodes (22): getDeathDamageStatusFacts(), addCurrency(), addExperience(), canCollectSouls(), Character, ExperienceTrack, expNeededForNextLevel(), getCharacters() (+14 more)

### Community 17 - "Runtime"
Cohesion: 0.13
Nodes (26): executeAct(), applyPeriodicRelicValue(), calculatePeriodicRelicValue(), CONDITIONAL_STAT_INTERVAL_MS, DEFAULT_PERIODIC_INTERVAL_MS, periodicModifierStat(), removePeriodicRelicEffect(), updatePeriodicRelicEffect() (+18 more)

### Community 18 - "Creature"
Cohesion: 0.09
Nodes (6): ConsumableResource, consumeMana(), consumeResource(), ConsumptionResult, Creature, spendManaDetailed()

### Community 19 - "Sacrifice Rewards"
Cohesion: 0.10
Nodes (20): AltarDefinition, AltarOffer, AltarReceipt, AltarRoomState, createAltarRoomState(), generateAltarWave(), RelicTier, pressureSpawnCount() (+12 more)

### Community 20 - "Relic Types"
Cohesion: 0.10
Nodes (20): RuleContext, IncomingHitDetails, CounterCondition, counterConditionIsMet(), triggerCanRun(), TriggerContext, ACTS, CONDITIONS (+12 more)

### Community 21 - "Spell Programs"
Cohesion: 0.10
Nodes (21): getCreatureBodyScale(), scales, arcNearMissPadding(), subscribeSpellImpacts(), advanceSpellPrograms(), Animation, Area, Beam (+13 more)

### Community 22 - "Spell System"
Cohesion: 0.13
Nodes (21): removeDamageStatus(), addElementalShield(), getManaCost(), consumeSpellCosts(), ResourceAdapter, resources, DEFAULT_COMBAT_UNITS_PER_METER, checkSpellCondition() (+13 more)

### Community 23 - "Game Clock"
Cohesion: 0.13
Nodes (20): clearInvulnerability(), protections, removeInvulnerabilitySource(), acquire(), arm(), clear(), gameClock, interactionPauses (+12 more)

### Community 24 - "Damage Status System"
Cohesion: 0.12
Nodes (22): damageAmplificationLayer(), applyDamageStatus(), applyHitDamageStatuses(), captureDeathDamageStatusFacts(), DamageStatusAppliedEvent, DamageStatusDefinition, DamageStatusFact, DamageStatusSnapshot (+14 more)

### Community 25 - "Auto Attack Projectile"
Cohesion: 0.12
Nodes (19): canAutoAttack(), getNextAutoAttackTime(), AutoAttackPresentation, buildAutoAttackDamage(), createAutoAttackProjectile(), getAutoAttackCooldownMs(), makeId(), projectileElementAsset() (+11 more)

### Community 26 - "Run Outcome"
Cohesion: 0.24
Nodes (19): settleRoomDeparture(), cancelRun(), emptyCharacterRunTotals(), finishRun(), RunOutcome, settleRunOutcome(), DeathCause, normalizeRunStatistics() (+11 more)

### Community 27 - "Cache System"
Cohesion: 0.20
Nodes (20): quoteAltarOffer(), claimCache(), currentRun(), prepareCache(), requireCache(), writeCache(), restoreRelic(), beginStackingRoom() (+12 more)

### Community 28 - "Spell Ranks"
Cohesion: 0.19
Nodes (20): activeTimePending, character(), characters, definition(), getPlayerSpellRank(), getSpellProgress(), key(), ranks (+12 more)

### Community 29 - "Body Ascension"
Cohesion: 0.15
Nodes (18): BODY_ASCENSION_BY_ID, BODY_ASCENSION_COSTS, BODY_ASCENSION_MAX_LEVEL, BODY_ASCENSION_RELICS, BodyAscensionDefinition, getBodyAscensionLevels(), getBodyAscensionLevelsForCharacter(), isBodyAscensionUnlocked() (+10 more)

### Community 30 - "Types 2"
Cohesion: 0.14
Nodes (17): Relic, CONFIG, RELICS, UNIQUE_ROOM_CONFIG, WORLD_BY_ID, GeneratedEncounter, MonsterEncounterSpec, MonsterRelicAssignment (+9 more)

### Community 31 - "Relic Spell Types"
Cohesion: 0.10
Nodes (12): Visual, SpellAmount, SpellLaunchPattern, SpellProjectileSpread, SpellResourceCost, SpellSpeedScaling, SpellCondition, SpellConditionalBonus (+4 more)

### Community 32 - "Rooms"
Cohesion: 0.11
Nodes (12): createCommonAltar(), getAltarDefinition(), getUniqueAltars(), AltarRuntime, RoomReward, ShrineRuntime, AltarChoice, AltarDefinition (+4 more)

### Community 33 - "Shrine System"
Cohesion: 0.20
Nodes (18): createCommonShrine(), getShrineDefinition(), getUniqueShrines(), legacyView(), applyShrineBlessings(), createShrineRoomState(), describeGuardianOnlyModifiers(), describeShrineBlessings() (+10 more)

### Community 34 - "Projectile Homing"
Cohesion: 0.19
Nodes (16): canProjectileHit(), CampaignProjectile, monsterProjectileSpeedMultiplier(), createProjectileMotion(), HomingCandidate, projectileAutoAimEnabled(), ProjectileMotion, ProjectilePoint (+8 more)

### Community 35 - "Resource Events"
Cohesion: 0.11
Nodes (16): emitHpLoss(), emitManaGain(), emitShieldPointsLost(), hpListeners, HpLossContext, HpLossEvent, ManaGainContext, ManaGainEvent (+8 more)

### Community 36 - "Room Environment"
Cohesion: 0.15
Nodes (16): activeObstacles(), ENVIRONMENT_ACTOR_RADIUS, EnvironmentControl, EnvironmentPlan, EnvironmentState, environmentWaypoint(), Hazard, intersects() (+8 more)

### Community 37 - "Combat Particle Requests"
Cohesion: 0.16
Nodes (14): EmberRequest, listeners, requestAuraEmbers(), requestResourceParticles(), resourceListeners, ResourceParticleRequest, enabled, getCombatParticlesEnabled() (+6 more)

### Community 38 - "Creature Death"
Cohesion: 0.24
Nodes (14): lastCommittedHpHit(), CreatureDeathContext, CreatureDeathResult, finalizedDeaths, processCreatureDeath(), createCreatureRegenState(), stopDash(), clearElementalShields() (+6 more)

### Community 39 - "Spell Stat Buffs"
Cohesion: 0.21
Nodes (11): getPathValue(), setPathValue(), stripTransientRelicContributions(), cleanCreatureSnapshot(), buffs, grantSpellStatBuff(), removeSpellStatBuff(), SpellStatBuff (+3 more)

### Community 40 - "Worlds"
Cohesion: 0.17
Nodes (18): getCreatureTemplate(), upgradeLegacyWildlifeMana(), growPressureRelics(), planShrineGuardians(), assignMonsterRelics(), assignMonsterRelicsForCount(), buildMonsterSpec(), createMonsterFromEncounter() (+10 more)

### Community 41 - "Periodic Auras"
Cohesion: 0.24
Nodes (17): account(), Aura, clearPeriodicAuras(), collectPeriodicAuraTicks(), Combat, deadlines(), getPeriodicAuraVisuals(), group() (+9 more)

### Community 42 - "Combat Rules"
Cohesion: 0.20
Nodes (9): Budget, comparable(), enter(), evaluate(), finite(), pathValue(), read(), resourceValue() (+1 more)

### Community 43 - "Combat Pickups"
Cohesion: 0.16
Nodes (6): CombatPickup, CombatPickupField, kinds, PICKUP_RULES, PickupKind, PickupPoint

### Community 44 - "Spell Printer"
Cohesion: 0.26
Nodes (13): DescriptionContext, elementLabel(), formatAmount(), formatLevels(), formatStatLabel(), humanize(), resourceLabel(), printSpellCondition() (+5 more)

### Community 45 - "Relic Spell Printer"
Cohesion: 0.18
Nodes (16): normalizeDescriptionContext(), RankValueToken, unknownFields(), attachSpell(), amountDescriptionWarnings(), describeRelicSpell(), describeSpellEffect(), EffectFormatter (+8 more)

### Community 46 - "Acts"
Cohesion: 0.21
Nodes (11): ActContext, ActResult, DodgeHitResult, executeExtraAutoAttack(), ExtraAutoAttackResult, addFlatStatOnDelete(), addFlatStatOnEquipe(), AddFlatStatPayload (+3 more)

### Community 47 - "Facts"
Cohesion: 0.29
Nodes (9): applyDamageLayer(), damagePart(), withDamageDifference(), withDamageMetric(), withDamageMetrics(), withDamageSnapshot(), redirectLifeDamageToMana(), reduceLayer() (+1 more)

### Community 48 - "Creature Hitbox"
Cohesion: 0.17
Nodes (12): bodySignatures, CachedPortrait, colliderFor(), getPortraitWorldBounds(), invalidateLayout(), measureRelative(), observePortraitHitbox(), Point (+4 more)

### Community 49 - "Formatters"
Cohesion: 0.16
Nodes (10): creatureUnits, damageMetricLabels, elementLabels, elementUnits, fieldLabels, formatDamageAmount(), formatDamagePredicate(), formatDamageSelection() (+2 more)

### Community 50 - "Monster Spell Catalog"
Cohesion: 0.14
Nodes (10): catalog, files, getMonsterSpellPlan(), MonsterSpellEntry, MonsterSpellPlanEntry, profiles, readyMonsterSkills(), SpellDefinition (+2 more)

### Community 51 - "Absorbed Power System"
Cohesion: 0.29
Nodes (7): decayElementAbsorbedPower(), DEFAULT_ABSORBED_POWER_SETTINGS, getAbsorbedPowerDecayAmount(), nonNegative(), resetElementAbsorptionDecay(), startCreatureAbsorptionDecay(), storeAbsorbedPower()

### Community 52 - "Hit Damage Marks"
Cohesion: 0.22
Nodes (12): counterMatchesModulo(), calculateMarkedHitDamage(), clearCounters(), commitMarkedHitDamage(), counterKey(), CounterPlan, MarkedHitCalculation, registerHitDamageRelic() (+4 more)

### Community 53 - "Creature Regen System"
Cohesion: 0.16
Nodes (12): advanceCreatureRegen(), CreatureRegenOptions, CreatureRegenState, DEFAULT_HP_REGEN_INTERVAL_MS, DEFAULT_MANA_REGEN_INTERVAL_MS, getCreatureRegenIntervalMs(), MIN_REGEN_INTERVAL_MS, REGEN_POLL_INTERVAL_MS (+4 more)

### Community 54 - "Structured Relics 2"
Cohesion: 0.21
Nodes (12): effectiveActionDefense(), isInvulnerable(), cancelOpposingColdFire(), resetFinalizedDeathIfAlive(), resolveCreatureHitCore(), counterIncomingSpell(), cloneDamages(), notifyAvoidedHit() (+4 more)

### Community 55 - "Boss System"
Cohesion: 0.17
Nodes (11): AltarDrop, AltarEnemySave, BOSS_SPELL_GLOBAL_COOLDOWN_MS, BossPassiveDefense, BossProfile, BossRoomState, BossSkill, BossSkillRole (+3 more)

### Community 56 - "Resource Bar Scheduler"
Cohesion: 0.23
Nodes (11): subscribeCombatTelemetry(), subscribeHealing(), subscribeManaSpent(), RESOURCE_BAR_MOTION, byCreature, Observer, observeResourceBars(), observers (+3 more)

### Community 57 - "Shield Events"
Cohesion: 0.23
Nodes (11): consumeElementalShields(), ElementalShield, expireElementalShields(), pools, sync(), listeners, pending, recordShieldEnd() (+3 more)

### Community 58 - "Monster Balance"
Cohesion: 0.18
Nodes (11): bindAutoAttackPresentation(), CreatureInit, bindCreatureBody(), createCreatureFromTemplate(), mergeElementDefaults(), scaleMonsterInit(), bindDashDefinition(), balanceNativeMonsterStats() (+3 more)

### Community 59 - "Spell Loadout 2"
Cohesion: 0.24
Nodes (12): isBossExclusiveSpell(), getDeveloperSpellIds(), isDeveloperSpell(), isMonsterSpell(), canPlayerEquipSpell(), getAvailablePlayerSpellIds(), getSpellLoadout(), getUnlockedSpellIds() (+4 more)

### Community 60 - "Run Player Snapshot"
Cohesion: 0.35
Nodes (9): takeBossLoot(), ALL_RELICS, originalRoomSetup(), prepareEntrySnapshot(), prepareBossRestSnapshot(), restoreRunPlayer(), snapshotRunPlayer(), Run (+1 more)

### Community 61 - "Enemy Movement"
Cohesion: 0.24
Nodes (8): ENEMY_MOVEMENT_CONFIG, EnemyMovementProfile, enemyMovementSpeed(), EnemyPoint, getEnemyCombatRanges(), pairDirection(), stepEnemyMovement(), Neighbor

### Community 62 - "Worlds 2"
Cohesion: 0.30
Nodes (12): regenerateRunEncounters(), clamp(), findSpawnArea(), generateEncounterForLayer(), generateRunEncounters(), generateShrineEncounter(), generateUniqueRoomEncounter(), getLevelForLayer() (+4 more)

### Community 63 - "Formatters 2"
Cohesion: 0.25
Nodes (10): BOSS_SKILL_ROLE_LABELS, bossPassiveDefenseLines(), formatPrimary(), numberText(), STAT_INFO, statUnit(), describeDynamic(), movementSpeedPhrase() (+2 more)

### Community 64 - "Healing Events"
Cohesion: 0.25
Nodes (7): emitHealing(), getHealingContext(), HealingContext, HealingEvent, HealingReason, listeners, origins

### Community 65 - "Relic Stacking Printer"
Cohesion: 0.35
Nodes (10): eventLabel(), formatRule(), formatRuleValue(), resistanceRuleText(), describeRelicCondition(), describeStackTrack(), events, printReset() (+2 more)

### Community 66 - "Spell Volley"
Cohesion: 0.22
Nodes (8): ProjectileDamage, SpellProjectile, SpellScalingProfile, getAlternatingSpreadOffset(), getCircularProjectileOrigin(), getSpellScatterOffset(), resolveSpellLaunchGeometry(), resolveSpellScatterCone()

### Community 67 - "Mana Spending"
Cohesion: 0.22
Nodes (8): getResourceSpendLineage(), isManaSpendingReason(), listeners, ManaSpendReason, ManaSpentEvent, modifiers, origins, spendQuotedMana()

### Community 68 - "Resource Bar Motion"
Cohesion: 0.39
Nodes (8): advanceResourceBar(), clamp(), finite(), initialResourceBar(), percent(), ResourceBarFrame, ResourceBarMotion, ResourceBarSample

### Community 69 - "Bestiary Progress"
Cohesion: 0.29
Nodes (5): BESTIARY_MILESTONES, BestiaryMilestone, BestiaryProgress, getBestiaryProgress(), getDeveloperMode()

### Community 70 - "Give Stats Based On Stat"
Cohesion: 0.29
Nodes (4): calculateGiveStatsBasedOnStat(), GiveStatsBasedOnStatContext, GiveStatsBasedOnStatParameters, readDynamicStatSource()

### Community 71 - "Combat Telemetry"
Cohesion: 0.25
Nodes (6): byCreature, CombatTelemetryEvent, latestHpHits, Listener, listeners, publishHit()

### Community 72 - "Types 3"
Cohesion: 0.25
Nodes (7): CreatureTeam, CreatureRelicSpawnConfig, CreatureTemplate, RoomCreatureSpawnRule, SpawnedCreature, WildlifeProfile, DashDefinition

### Community 73 - "Deferred Persistence"
Cohesion: 0.32
Nodes (7): bestEffortFlush(), flushDeferredPersistence(), pending, producers, queueDeferredPersistence(), registerDeferredPersistenceProducer(), flushSpellAchievements()

### Community 74 - "Spell Modifiers"
Cohesion: 0.46
Nodes (6): getControlSpellDamageIncrease(), monsterSpellBaseMultiplier(), getCategorySpellDamageIncrease(), applySpellModifiers(), modifiers, scaleSpellDps()

### Community 76 - "Test Combat Actors"
Cohesion: 0.38
Nodes (4): getCreaturePortraitRect(), testActorCandidates(), testActorContacts(), TestCombatActor

### Community 77 - "Progression Notices"
Cohesion: 0.43
Nodes (5): enqueueProgressionNotice(), ProgressionNotice, read(), releaseDeferredProgressionNotices(), write()

### Community 78 - "Registry"
Cohesion: 0.29
Nodes (4): actHandlers, acts, triggers, triggerHandlers

### Community 79 - "Reduce Cooldown"
Cohesion: 0.33
Nodes (6): AvailableSkill, reduceCooldown(), ReduceCooldownResult, reduceSkillCooldowns(), SpellCooldownTimer, SpellTarget

### Community 80 - "Room Pressure"
Cohesion: 0.29
Nodes (3): refillPressureHealth(), ROOM_PRESSURE, RoomPressureState

### Community 81 - "Room Waves"
Cohesion: 0.29
Nodes (5): createRoomWavePlan(), ROOM_WAVES, RoomWaveBatch, RoomWavePlan, SpawnPortal

### Community 82 - "Server Persistence"
Cohesion: 0.48
Nodes (6): api(), getLocalUserId(), loadRemoteState(), persistLocalSnapshot(), persistRemoteState(), RemoteState

### Community 83 - "Creatures"
Cohesion: 0.40
Nodes (6): equipTemplateStartingRelics(), pickRelicId(), pickWeightedRule(), randomInt(), spawnCreatureForRoom(), equipRelic()

### Community 84 - "Progression Tree"
Cohesion: 0.53
Nodes (6): canUnlockSoulNode(), getSoulNodeCost(), getSoulTreeLevel(), getSoulTreeResetPreview(), upgradeSoulTreeNode(), getRelicMaxLevel()

### Community 85 - "Relic Room Rewards"
Cohesion: 0.33
Nodes (4): Binding, bindings, gainRelicRoomReward(), RelicRewardCurrency

### Community 88 - "Mechanics"
Cohesion: 0.50
Nodes (3): MECHANIC_GLOSSARY, MECHANIC_TERM_PATTERN, terms

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Creature` connect `Creature` to `Ailment System`, `Spell Action Runtime`, `Relic Stacking`, `Structured Relics`, `Get Creature Templates()`, `Relic Transient Effects`, `Damage Feedback`, `Counters`, `Effect Animation Definition`, `Relic Spell System`, `Types`, `Game Storage`, `Runtime`, `Sacrifice Rewards`, `Relic Types`, `Spell Programs`, `Spell System`, `Game Clock`, `Damage Status System`, `Auto Attack Projectile`, `Run Outcome`, `Cache System`, `Spell Ranks`, `Body Ascension`, `Types 2`, `Shrine System`, `Projectile Homing`, `Resource Events`, `Combat Particle Requests`, `Creature Death`, `Spell Stat Buffs`, `Periodic Auras`, `Combat Rules`, `Acts`, `Facts`, `Monster Spell Catalog`, `Absorbed Power System`, `Hit Damage Marks`, `Creature Regen System`, `Structured Relics 2`, `Boss System`, `Resource Bar Scheduler`, `Shield Events`, `Monster Balance`, `Run Player Snapshot`, `Healing Events`, `Spell Volley`, `Mana Spending`, `Give Stats Based On Stat`, `Combat Telemetry`, `Spell Modifiers`, `Test Combat Actors`, `Room Pressure`, `Relic Room Rewards`?**
  _High betweenness centrality (0.165) - this node is a cross-community bridge._
- **Should `Get Relic Value()` be split into smaller, more focused modules?**
  _Cohesion score 0.00975609756097561 - nodes in this community are weakly interconnected._
- **Why does `Relic` connect `Types 2` to `Get Relic Value()`, `Soul Tree Definition`, `Runtime`, `Sacrifice Rewards`, `Relic Types`, `Game Clock`, `Body Ascension`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Should `Soul Tree Definition` be split into smaller, more focused modules?**
  _Cohesion score 0.013422818791946308 - nodes in this community are weakly interconnected._
- **Why does `equipRelic()` connect `Creatures` to `Spell Action Runtime`, `Structured Relics`, `Get Creature Templates()`, `Relic Transient Effects`, `Worlds`, `Runtime`, `Hit Damage Marks`, `Progression Tree`, `Cache System`, `Run Player Snapshot`, `Body Ascension`, `Types 2`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Should `Ailment System` be split into smaller, more focused modules?**
  _Cohesion score 0.05471956224350205 - nodes in this community are weakly interconnected._
- **Should `Spell Action Runtime` be split into smaller, more focused modules?**
  _Cohesion score 0.06526610644257703 - nodes in this community are weakly interconnected._