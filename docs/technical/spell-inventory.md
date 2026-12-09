# Spell inventory: registered skills and relic-embedded spells

This is a static source inventory, not runtime test results. Scope: every ID in `client/src/config/spells/index.ts`, and every spell-shaped object in the registered normalized relic catalog `shared/relicCatalogDefaults.json`, including nested threshold spells and stack rewards. Developer-generated local Soul relics, workshop overrides, historical archives, and unregistered drafts are data-dependent and not inventoried. Values in source files remain authoritative. No source definitions or balance were changed.

**Scope:** 47 registered skills; 64 embedded spell objects in registered relics (by owner type: normal: 14, soul: 44, test: 6). A relic may have multiple effects and each embedded spell is listed independently.

## Registered player, monster, boss and other skills

`Type` describes the authored representation, not player access; actual role and unlocks come from loadout/monster/boss data. A listed mechanic is not necessarily available through the relic spell runtime or creator.

| Spell | Type / targeting | Rank, element and damage | Notable payload |
| --- | --- | --- | --- |
| [Elemental Hit](../../client/src/config/spells/elemental-hit.json) (`elemental-hit`) | projectile / implicit | 5; random; `[14,20,27,35,44]` | elementalHit |
| [Heal](../../client/src/config/spells/heal.json) (`heal`) | instant / self | 5; —; `"—"` | acts=gainHealth |
| [Barrier](../../client/src/config/spells/barrier.json) (`barrier`) | instant / self | 5; —; `"—"` | acts=gainShield |
| [Last Stand](../../client/src/config/spells/last-stand.json) (`last-stand`) | instant / implicit | 5; —; `"—"` | acts=gainHealth |
| [Blood Pact](../../client/src/config/spells/blood-pact.json) (`blood-pact`) | instant / implicit | 5; —; `"—"` | acts=loseHealth,gainMana |
| [Second Wind](../../client/src/config/spells/second-wind.json) (`second-wind`) | instant / self | 5; —; `"—"` | acts=gainHealth,gainShield |
| [Kindling Bolt](../../client/src/config/spells/fire-bolt.json) (`fire-bolt`) | projectile / direction | 5; fire; `[22,28,35,43,52]` | burnModifiers, ailmentChanceBonus |
| [Rime Lance](../../client/src/config/spells/frost-bolt.json) (`frost-bolt`) | projectile / direction | 5; cold; `[6,8,10,12,14]` | returning, pierce, ailmentChanceBonus |
| [Boulder Breaker](../../client/src/config/spells/heavy-strike.json) (`heavy-strike`) | projectile / direction | 5; physical; `[34,43,54,68,84]` | impact=area, ailmentChanceBonus, frozenShatterChance |
| [Living Lightning Bolt](../../client/src/config/spells/lightning-bolt.json) (`lightning-bolt`) | projectile / direction | 5; light; `[7,9,11,13,16]` | delivery=chainBeam, ailmentChanceBonus, ailmentEffectBonus |
| [Arcane Strike](../../client/src/config/spells/arcane-strike.json) (`arcane-strike`) | projectile / implicit | 5; light; `[10,12,14,16,20]` | conditionalBonuses |
| [Inferno Crush](../../client/src/config/spells/inferno-crush.json) (`inferno-crush`) | projectile / direction | 5; fire; `[35,42,49,56,70]` | ailmentChanceBonus |
| [Glacial Lance](../../client/src/config/spells/glacial-lance.json) (`glacial-lance`) | projectile / direction | 5; cold; `[35,42,49,56,70]` | ailmentChanceBonus |
| [Solar Judgment](../../client/src/config/spells/radiant-smite.json) (`radiant-smite`) | instant / auto | 5; light; `[30,38,47,58,72]` | spatial=targetedStrikes, ailmentChanceBonus, ailmentEffectBonus, targetStatusDamageBonus |
| [Seismic Crush](../../client/src/config/spells/seismic-crush.json) (`seismic-crush`) | projectile / direction | 5; physical; `[45,54,63,72,90]` | ailmentChanceBonus |
| [Dragon Breath](../../client/src/config/spells/dragon-breath.json) (`dragon-breath`) | projectile / direction | 5; fire; `[90,108,126,144,180]` | projectileWaves, ailmentChanceBonus |
| [Dragon Scale](../../client/src/config/spells/dragon-scale.json) (`dragon-scale`) | instant / self | 5; fire; `"—"` | acts=gainShield |
| [Ice Hurl](../../client/src/config/spells/yeti-ice-hurl.json) (`yeti-ice-hurl`) | projectile / direction | 5; cold; `[45,54,63,72,90]` | ailmentChanceBonus |
| [Avalanche Volley](../../client/src/config/spells/yeti-avalanche.json) (`yeti-avalanche`) | projectile / direction | 5; cold; `[95,114,133,152,190]` | impact=area, launchPattern, ailmentChanceBonus |
| [Glacial Refuge](../../client/src/config/spells/yeti-glacial-refuge.json) (`yeti-glacial-refuge`) | instant / self | 5; cold; `"—"` | acts=gainTemporaryShield,gainHealth |
| [Frostquake Barrage](../../client/src/config/spells/yeti-frostquake.json) (`yeti-frostquake`) | projectile / direction | 5; cold; `[82,98,116,138,166]` | impact=area, projectileWaves, ailmentChanceBonus |
| [Permafrost Roar](../../client/src/config/spells/yeti-permafrost-roar.json) (`yeti-permafrost-roar`) | aoe / direction | 5; cold; `[48,58,70,84,102]` | delivery=areaWindow, ailmentChanceBonus |
| [Skyfall Ice Spears](../../client/src/config/spells/yeti-skyfall-spears.json) (`yeti-skyfall-spears`) | projectile / direction | 5; cold; `[48,58,70,84,102]` | impact=area, projectileWaves, ailmentChanceBonus, aboveTarget |
| [Volt Sting](../../client/src/config/spells/scorpion-volt-sting.json) (`scorpion-volt-sting`) | projectile / direction | 5; light; `[38,46,54,62,76]` | ailmentChanceBonus |
| [Royal Tempest](../../client/src/config/spells/scorpion-royal-tempest.json) (`scorpion-royal-tempest`) | projectile / direction | 5; light; `[70,84,98,112,140]` | launchPattern, ailmentChanceBonus |
| [Storm Carapace](../../client/src/config/spells/scorpion-storm-carapace.json) (`scorpion-storm-carapace`) | instant / self | 5; light; `"—"` | acts=gainTemporaryShield,gainSpellShields |
| [Tempest Swarm](../../client/src/config/spells/scorpion-tempest-swarm.json) (`scorpion-tempest-swarm`) | projectile / direction | 5; light; `[34,40,47,56,68]` | projectileWaves, randomScatter, ailmentChanceBonus |
| [Stone Spit](../../client/src/config/spells/turtle-stone-spit.json) (`turtle-stone-spit`) | projectile / direction | 5; physical; `[55,66,77,88,110]` | ailmentChanceBonus |
| [Bedrock Rupture](../../client/src/config/spells/turtle-bedrock-rupture.json) (`turtle-bedrock-rupture`) | projectile / direction | 5; physical; `[125,150,175,200,250]` | launchPattern, ailmentChanceBonus |
| [Obsidian Bastion](../../client/src/config/spells/turtle-obsidian-bastion.json) (`turtle-obsidian-bastion`) | instant / self | 5; physical; `"—"` | acts=gainTemporaryShield,gainElementShield |
| [Fireball](../../client/src/config/spells/fireball.json) (`fireball`) | projectile / implicit | 5; fire; `[10,18,26,36,48]` | impact=area, launchPattern, ailmentChanceBonus |
| [Arc of Light](../../client/src/config/spells/arc-of-light.json) (`arc-of-light`) | projectile / implicit | 5; light; `[7,12,17,26,38]` | delivery=chainBeam, ailmentChanceBonus |
| [Ice Storm](../../client/src/config/spells/ice-storm.json) (`ice-storm`) | aoe / implicit | 5; cold; `[14,23,41,58,78]` | delivery=areaWindow, ailmentChanceBonus |
| [Fire Ring](../../client/src/config/spells/fire-ring.json) (`fire-ring`) | aura / self | 5; fire; `"—"` | aura |
| [Stampeding Charge](../../client/src/config/spells/charging-rush.json) (`charging-rush`) | instant / implicit | 5; physical; `{"stat":"maxHp","percentages":[20,28,34,40,50]}` | spatial=charge |
| [Canopy Renewal](../../client/src/config/spells/canopy-renewal.json) (`canopy-renewal`) | instant / allies | 5; physical; `"—"` | spatial=allyHeal |
| [Small Curse](../../client/src/config/spells/small-curse.json) (`small-curse`) | instant / otherCreature | 5; physical; `"—"` | spatial=targetRelic |
| [Multi Curse](../../client/src/config/spells/multi-curse.json) (`multi-curse`) | instant / otherCreature | 5; physical; `"—"` | spatial=targetRelic |
| [Earthen Self Shield](../../client/src/config/spells/earthen-self-shield.json) (`earthen-self-shield`) | instant / self | 5; physical; `"—"` | acts=gainShield |
| [Lightning Spear Fan](../../client/src/config/spells/scorpion-lightning-spears.json) (`scorpion-lightning-spears`) | projectile / direction | 5; light; `[4,5,6,7,8]` | ailmentChanceBonus |
| [Energy Absorption](../../client/src/config/spells/energy-absorption.json) (`energy-absorption`) | instant / self | 5; light; `"—"` | acts=gainMana |
| [Dash](../../client/src/config/spells/dash-step.json) (`dash-step`) | instant / direction | 1; physical; `"—"` | spatial=dash |
| [Alpha Strike](../../client/src/config/spells/alpha-strike.json) (`alpha-strike`) | instant / otherCreature | 5; light; `[12,17,23,30,38]` | spatial=strikeSequence |
| [Wuju Style](../../client/src/config/spells/wuju-style.json) (`wuju-style`) | instant / self | 5; light; `"—"` | spatial=timedStats |
| [Meditate](../../client/src/config/spells/meditate.json) (`meditate`) | instant / self | 5; physical; `"—"` | spatial=healingChannel |
| [Summon Wolves](../../client/src/config/spells/summon-wolves.json) (`summon-wolves`) | instant / point | 5; physical; `"—"` | spatial=summon |
| [Lair Summon Wolves](../../client/src/config/spells/lair-summon-wolves.json) (`lair-summon-wolves`) | instant / point | 5; physical; `"—"` | spatial=summon |

## Embedded relic spells

The source column identifies the owner and exact path in its normalized definition. Multiple owners or threshold spells must not be silently merged by name. Cooldowns, source rank, targeting and event data have their own owner; consult the source definition and `relicSpellSystem.ts`.

| Owner / type | Embedded spell / path | Type / targeting | Notable payload |
| --- | --- | --- | --- |
| [Bloodthorn Quiver](../../client/src/config/relics/bloodthorn-quiver.json) (`bloodthorn-quiver`, normal) | `bloodthorn-volley` — `effects[0].spell` | projectile / nearestEnemy | hits |
| [Broken Bastion](../../client/src/config/relics/broken-bastion.json) (`broken-bastion`, normal) | `broken-bastion-release` — `effects[0].mechanic.spell` | projectile / nearestEnemy | standard delivery |
| [Crystal Sentence](../../client/src/config/relics/cold-crystal-sentence.json) (`cold-crystal-sentence`, normal) | `crystal-sentence-burst` — `effects[0].mechanic.spell` | aoe / eventTarget | standard delivery |
| [Rime Counter](../../client/src/config/relics/cold-rime-counter.json) (`cold-rime-counter`, normal) | `rime-counter-spike` — `effects[0].spell` | projectile / nearestEnemy | standard delivery |
| [Shatterbell](../../client/src/config/relics/cold-shatterbell.json) (`cold-shatterbell`, normal) | `shatterbell-nova` — `effects[0].spell` | aoe / self | standard delivery |
| [Stillwinter Beacon](../../client/src/config/relics/cold-stillwinter-beacon.json) (`cold-stillwinter-beacon`, normal) | `stillwinter-beacon-aura` — `stacking[0].rewardPerObjective[0].spell` | aura / self | aura |
| [Winter Tribunal](../../client/src/config/relics/cold-winter-tribunal.json) (`cold-winter-tribunal`, normal) | `winter-tribunal-burst` — `effects[1].mechanic.spell` | aoe / eventTarget | standard delivery |
| [Fire Lab — Cinder Hourglass](../../client/src/config/relics/fire-lab-cinder-hourglass.json) (`fire-lab-cinder-hourglass`, test) | `fire-lab-cinder-receipt-burst` — `stacking[0].rewardPerObjective[0].spell` | aoe / eventTarget | standard delivery |
| [Frostbound Seal](../../client/src/config/relics/frostbound-seal.json) (`frostbound-seal`, normal) | `frostbound-burst` — `effects[0].mechanic.onThreshold` | aoe / eventTarget | standard delivery |
| [Glass Requiem](../../client/src/config/relics/glass-requiem.json) (`glass-requiem`, normal) | `glass-requiem-burst` — `effects[1].mechanic.spell` | aoe / self | standard delivery |
| [Lightning Lab — Re-Shock Burst](../../client/src/config/relics/lightning-lab-reshock-burst.json) (`lightning-lab-reshock-burst`, test) | `reshock-burst` — `effects[0].mechanic.spell` | aoe / eventTarget | standard delivery |
| [Lightning Lab — Shatter Pulse](../../client/src/config/relics/lightning-lab-shatter-pulse.json) (`lightning-lab-shatter-pulse`, test) | `shatter-pulse` — `effects[0].mechanic.spell` | aoe / self | standard delivery |
| [Prism Capacitor](../../client/src/config/relics/prism-capacitor.json) (`prism-capacitor`, normal) | `prism-discharge` — `effects[0].spell` | projectile / nearestEnemy | resourceSelection, hits |
| [Rimeheart Censer](../../client/src/config/relics/rimeheart-censer.json) (`rimeheart-censer`, normal) | `rimeheart-nova` — `effects[0].spell` | aoe / self | hits |
| [Shatter Lab — Aftershock Relay](../../client/src/config/relics/shatter-lab-aftershock-relay.json) (`shatter-lab-aftershock-relay`, test) | `shatter-lab-relay-bolt` — `effects[0].spell` | projectile / eventTarget | damages |
| [Shock Lab — Secondary Discharge](../../client/src/config/relics/shock-lab-secondary-discharge.json) (`shock-lab-secondary-discharge`, test) | `shock-lab-secondary-burst` — `effects[0].mechanic.spell` | aoe / eventTarget | standard delivery |
| [Skyfall Spire](../../client/src/config/relics/skyfall-spire.json) (`skyfall-spire`, normal) | `skyfall-lightning-spear` — `effects[0].spell` | projectile / randomEnemy | hits, aboveTarget |
| [Blood Bargain](../../client/src/config/relics/soul-chaos-blood-bargain.json) (`soul-chaos-blood-bargain`, soul) | `blood-offering` — `effects[2].spell` | aoe / nearestEnemy | standard delivery |
| [Endless Pursuit](../../client/src/config/relics/soul-chaos-endless-pursuit.json) (`soul-chaos-endless-pursuit`, soul) | `chaos-pursuit-nova` — `effects[2].spell` | aoe / self | standard delivery |
| [Entropy Crown](../../client/src/config/relics/soul-chaos-entropy-crown.json) (`soul-chaos-entropy-crown`, soul) | `chaos-entropy-refill` — `effects[0].spell` | instant / self | acts=gainSpellShields |
| [Execution Surge](../../client/src/config/relics/soul-chaos-execution-surge.json) (`soul-chaos-execution-surge`, soul) | `chaos-execution-surge` — `effects[0].spell` | projectile / nearestEnemy | launchPattern |
| [Fate Rebound](../../client/src/config/relics/soul-chaos-fate-rebound.json) (`soul-chaos-fate-rebound`, soul) | `fate-rebound` — `effects[0].spell` | projectile / eventTarget | launchPattern |
| [Feint Volley](../../client/src/config/relics/soul-chaos-feint-volley.json) (`soul-chaos-feint-volley`, soul) | `chaos-feint-volley` — `effects[0].spell` | projectile / nearestEnemy | launchPattern |
| [Iron Repulse](../../client/src/config/relics/soul-chaos-iron-repulse.json) (`soul-chaos-iron-repulse`, soul) | `chaos-iron-repulse` — `effects[0].spell` | aoe / self | standard delivery |
| [Mana Cleaver](../../client/src/config/relics/soul-chaos-mana-cleaver.json) (`soul-chaos-mana-cleaver`, soul) | `chaos-mana-cleaver` — `effects[0].spell` | projectile / nearestEnemy | launchPattern |
| [Mana Oblivion](../../client/src/config/relics/soul-chaos-mana-oblivion.json) (`soul-chaos-mana-oblivion`, soul) | `mana-oblivion` — `effects[0].spell` | aoe / randomEnemy | standard delivery |
| [Null Vessel](../../client/src/config/relics/soul-chaos-null-vessel.json) (`soul-chaos-null-vessel`, soul) | `chaos-null-charge` — `effects[1].spell` | instant / self | acts=gainSpellShields |
| [Wild Dice](../../client/src/config/relics/soul-chaos-wild-dice.json) (`soul-chaos-wild-dice`, soul) | `wild-dice-volley` — `effects[0].spell` | projectile / randomEnemy | launchPattern |
| [Absolute Zero](../../client/src/config/relics/soul-cold-absolute-zero.json) (`soul-cold-absolute-zero`, soul) | `absolute-zero` — `effects[0].spell` | instant / self | acts=gainElementShield,gainHealth, rules |
| [Frostbrand Sigil](../../client/src/config/relics/soul-cold-frostbrand-sigil.json) (`soul-cold-frostbrand-sigil`, soul) | `frostbrand-shatter` — `effects[0].mechanic.onThreshold` | aoe / eventTarget | standard delivery |
| [Glacial Carapace](../../client/src/config/relics/soul-cold-glacial-carapace.json) (`soul-cold-glacial-carapace`, soul) | `glacial-carapace` — `effects[0].spell` | instant / self | acts=gainElementShield |
| [Hail Spindle](../../client/src/config/relics/soul-cold-hail-spindle.json) (`soul-cold-hail-spindle`, soul) | `hail-spindle` — `effects[0].spell` | projectile / nearestEnemy | standard delivery |
| [Rime Reprisal](../../client/src/config/relics/soul-cold-rime-reprisal.json) (`soul-cold-rime-reprisal`, soul) | `rime-reprisal` — `effects[0].spell` | aoe / self | acts=gainElementShield |
| [Stillwinter Sanctuary](../../client/src/config/relics/soul-cold-stillwinter-sanctuary.json) (`soul-cold-stillwinter-sanctuary`, soul) | `stillwinter-sanctuary` — `effects[0].spell` | aura / self | aura |
| [Thaw Wellspring](../../client/src/config/relics/soul-cold-thaw-wellspring.json) (`soul-cold-thaw-wellspring`, soul) | `thaw-wellspring` — `effects[0].spell` | instant / self | acts=gainMana,gainHealth |
| [Cinder Lance](../../client/src/config/relics/soul-fire-cinder-lance.json) (`soul-fire-cinder-lance`, soul) | `cinder-lance` — `effects[0].spell` | projectile / nearestEnemy | standard delivery |
| [Crucible Lance](../../client/src/config/relics/soul-fire-crucible-lance.json) (`soul-fire-crucible-lance`, soul) | `crucible-lance` — `effects[0].spell` | projectile / nearestEnemy | acts=gainMana, launchPattern, rules |
| [Ember Wellspring](../../client/src/config/relics/soul-fire-ember-wellspring.json) (`soul-fire-ember-wellspring`, soul) | `ember-wellspring` — `effects[0].spell` | instant / self | acts=gainMana,gainHealth |
| [Living Kiln](../../client/src/config/relics/soul-fire-living-kiln.json) (`soul-fire-living-kiln`, soul) | `living-kiln` — `effects[0].spell` | aoe / self | acts=gainHealth |
| [Phoenix Reservoir](../../client/src/config/relics/soul-fire-phoenix-reservoir.json) (`soul-fire-phoenix-reservoir`, soul) | `phoenix-reservoir` — `effects[0].spell` | aura / self | aura |
| [Pyre Carapace](../../client/src/config/relics/soul-fire-pyre-carapace.json) (`soul-fire-pyre-carapace`, soul) | `pyre-carapace` — `effects[0].spell` | instant / self | acts=gainElementShield |
| [Pyromantic Ledger](../../client/src/config/relics/soul-fire-pyromantic-ledger.json) (`soul-fire-pyromantic-ledger`, soul) | `pyromantic-bloom` — `effects[0].mechanic.onThreshold` | aoe / self | acts=gainHealth |
| [Righteous Fire](../../client/src/config/relics/soul-fire-righteous-fire.json) (`soul-fire-righteous-fire`, soul) | `righteous-fire` — `effects[2].spell` | aura / self | aura |
| [Sanguine Foundry](../../client/src/config/relics/soul-fire-sanguine-foundry.json) (`soul-fire-sanguine-foundry`, soul) | `sanguine-foundry` — `effects[0].spell` | instant / self | acts=gainTemporaryShield |
| [Briar Covenant](../../client/src/config/relics/soul-life-briar-covenant.json) (`soul-life-briar-covenant`, soul) | `briar-covenant` — `effects[0].spell` | aura / self | aura |
| [Life Ledger](../../client/src/config/relics/soul-life-life-ledger.json) (`soul-life-life-ledger`, soul) | `life-ledger-burst` — `effects[0].mechanic.onThreshold` | aoe / self | standard delivery |
| [Lifebloom Apotheosis](../../client/src/config/relics/soul-life-lifebloom-apotheosis.json) (`soul-life-lifebloom-apotheosis`, soul) | `lifebloom-apotheosis` — `effects[0].spell` | aoe / self | acts=gainMana,removeDamageStatus |
| [Overgrowth Nova](../../client/src/config/relics/soul-life-overgrowth-nova.json) (`soul-life-overgrowth-nova`, soul) | `overgrowth-nova` — `effects[0].spell` | aoe / self | standard delivery |
| [Renewal Lance](../../client/src/config/relics/soul-life-renewal-lance.json) (`soul-life-renewal-lance`, soul) | `renewal-lance` — `effects[0].spell` | projectile / nearestEnemy | standard delivery |
| [Thorn Volley](../../client/src/config/relics/soul-life-thorn-volley.json) (`soul-life-thorn-volley`, soul) | `thorn-volley` — `effects[0].spell` | projectile / nearestEnemy | launchPattern |
| [Verdant Pulse](../../client/src/config/relics/soul-life-verdant-pulse.json) (`soul-life-verdant-pulse`, soul) | `verdant-pulse` — `effects[0].spell` | aura / self | aura |
| [Worldtree Sanctuary](../../client/src/config/relics/soul-life-worldtree-sanctuary.json) (`soul-life-worldtree-sanctuary`, soul) | `worldtree-sanctuary` — `effects[0].spell` | aura / self | aura |
| [Arc Verdict](../../client/src/config/relics/soul-lightning-arc-verdict.json) (`soul-lightning-arc-verdict`, soul) | `arc-verdict` — `effects[0].spell` | projectile / eventTarget | aboveTarget |
| [Conductive Brand](../../client/src/config/relics/soul-lightning-conductive-brand.json) (`soul-lightning-conductive-brand`, soul) | `conductive-burst` — `effects[0].mechanic.onThreshold` | aoe / eventTarget | standard delivery |
| [Faraday Carapace](../../client/src/config/relics/soul-lightning-faraday-carapace.json) (`soul-lightning-faraday-carapace`, soul) | `faraday-carapace` — `effects[0].spell` | instant / self | acts=gainElementShield |
| [Faraday Refuge](../../client/src/config/relics/soul-lightning-faraday-refuge.json) (`soul-lightning-faraday-refuge`, soul) | `faraday-refuge` — `effects[0].spell` | instant / self | acts=removeDamageStatus,gainElementShield,gainHealth, rules |
| [Grounding Reprisal](../../client/src/config/relics/soul-lightning-grounding-reprisal.json) (`soul-lightning-grounding-reprisal`, soul) | `grounding-reprisal` — `effects[0].spell` | aoe / self | acts=gainElementShield |
| [Storm Cascade](../../client/src/config/relics/soul-lightning-storm-cascade.json) (`soul-lightning-storm-cascade`, soul) | `storm-cascade` — `effects[0].spell` | aoe / nearestEnemy | standard delivery |
| [Storm Reservoir](../../client/src/config/relics/soul-lightning-storm-reservoir.json) (`soul-lightning-storm-reservoir`, soul) | `storm-reservoir` — `effects[0].spell` | instant / self | acts=gainMana,gainElementShield |
| [Storm Sanctuary](../../client/src/config/relics/soul-lightning-storm-sanctuary.json) (`soul-lightning-storm-sanctuary`, soul) | `storm-sanctuary` — `effects[0].spell` | aura / self | aura |
| [Stormneedle](../../client/src/config/relics/soul-lightning-stormneedle.json) (`soul-lightning-stormneedle`, soul) | `stormneedle` — `effects[2].spell` | projectile / nearestEnemy | standard delivery |
| [Stack Lab — Stack Formula Spell](../../client/src/config/relics/stack-lab-stack-formula.json) (`stack-lab-stack-formula`, test) | `stack-lab-formula-heal` — `effects[0].spell` | instant / self | acts=gainHealth |
| [Stormrail Conductor](../../client/src/config/relics/stormrail-conductor.json) (`stormrail-conductor`, normal) | `stormrail-volley` — `effects[0].spell` | projectile / nearestEnemy | launchPattern, hits |
| [Thunder Clause](../../client/src/config/relics/thunder-clause.json) (`thunder-clause`, normal) | `thunder-clause-burst` — `effects[0].mechanic.spell` | aoe / eventTarget | standard delivery |

## How to use this inventory

- Start from the individual JSON and trace its registered execution owner; a JSON field alone does not establish feature support in every cast path.
- Player skills, intrinsic progression skills, and monster/boss skills have different access rules even when they share an executor. Relic spells can be cast from effects, structured actions, threshold spells, or stack rewards.
- `onThreshold` embedded spells are included above; not all live spells are referenced by a key named `spell`.
- Stable spell IDs, rank arrays, source-specific cooldowns, saved progression, summon owners, target semantics, and visuals all need compatibility during migration.
- See [General spell creation system and page plan](spell-creation-system-plan.md) for runtime differences and staged implementation.
