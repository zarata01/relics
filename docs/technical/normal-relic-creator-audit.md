# Normal relic effects: one-by-one creator audit

Scope: the normalized registered source catalog contains **100 normal relics and 116 effects**. Soul relics and unregistered drafts are excluded. Every effect below is a separate single-effect template candidate, including effects from multi-effect relics. Stillwinter Beacon contains no effect and is listed after the table. Stack tracks are not effects and are not copied into templates.

**Assessment is static source inspection, not execution or a validation result.** “Form candidate” means the shown structures have matching controls; it is not a promise of equal runtime behavior or standalone validation. “Advanced” means copy the existing effect or construct/edit its complex shapes in Advanced JSON; copying preserves fields but does not prove they save or run. “Blocked” means a known creator restriction. No gameplay data, values, or source relics were changed by this inventory.

| Normal relic | Effect | Trigger → action | Effect structure | Creator assessment |
| --- | --- | --- | --- | --- |
| Arcane Current (`arcane-current`) | 1 | `onEquipe` → `addFlatStat` | destination manaRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Ashen Bulwark (`ashen-bulwark`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.reducePercentDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Ashen Covenant (`ashen-covenant`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.fire.bonusSpellDamage per completed confluence stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Ashen Heart (`ashen-heart`) | 1 | `onEquipe` → `addFlatStat` | destination increasedMaxHp | **Form candidate** — trigger, action, destination and rank values in form |
| Ashen Heart (`ashen-heart`) | 2 | `onEquipe` → `addFlatStat` | destination elements.fire.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Basalt Vessel (`basalt-vessel`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.absorbFlat | **Form candidate** — trigger, action, destination and rank values in form |
| Blood Pulse (`blood-pulse`) | 1 | `onAutoAttack` → `gainFlatAmountStat` | destination hp | **Form candidate** — trigger, action, destination and rank values in form |
| Bloodthorn Quiver (`bloodthorn-quiver`) | 1 | `periodically` → `castSpell` | spell bloodthorn-volley | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Broken Bastion (`broken-bastion`) | 1 | `onShieldPointsLost` → `structured` | mechanic consumeStacksAndCast; effect rule | **Blocked** — Standalone template validation requires an enabled completed bank on the same relic; this effect cannot save alone as currently modeled. |
| Cinder Chalice (`cinder-chalice`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.absorbPercent | **Form candidate** — trigger, action, destination and rank values in form |
| Cinder Ward (`cinder-ward`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Coalguard Plate (`coalguard-plate`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.reduceFlatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Cold Front (`cold-cold-front`) | 1 | `onDamageTaken` → `structured` | mechanic grantTimedBuff; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule |
| Counterweight Tempo (`counterweight-tempo`) | 1 | `onBlock` → `structured` | mechanic grantTimedBuff | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Crimson Notebook (`crimson-notebook`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | maxMana per completed crimson-notebook stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Crystal Sentence (`cold-crystal-sentence`) | 1 | `onSpellHit` → `structured` | mechanic castFormulaSpell; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Dawn Conductor (`dawn-conductor`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.control | **Form candidate** — trigger, action, destination and rank values in form |
| Dawn Conductor (`dawn-conductor`) | 2 | `onEquipe` → `addFlatStat` | destination elements.light.frozenConductorReturn | **Form candidate** — trigger, action, destination and rank values in form |
| Dawn Prism (`dawn-prism`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.absorbPercent | **Form candidate** — trigger, action, destination and rank values in form |
| Dawnstep Aegis (`dawnstep-aegis`) | 1 | `onDodge` → `structured` | mechanic gainResource | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Desperate Winter (`cold-desperate-winter`) | 1 | `periodically` → `addFlatStat` | destination freezeChance; effect rule | **Form candidate** — effect rule editable; simple rule |
| Double Strike (`double-strike`) | 1 | `onAutoAttack` → `extraAutoAttack` | condition counterModulo | **Form candidate** — trigger, action, destination and rank values in form |
| Echo Lantern (`echo-lantern`) | 1 | `onSpellCast` → `structured` | mechanic echoSpell; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Echo of Evasion (`echo-of-evasion`) | 1 | `onDodge` → `gainFlatAmountStat` | destination currentMana | **Form candidate** — trigger, action, destination and rank values in form |
| Echo of Evasion (`echo-of-evasion`) | 2 | `onDodge` → `reduceCooldown` | lastSpellUsed; milliseconds | **Form candidate** — trigger, action, destination and rank values in form |
| Ember Crucible (`ember-crucible`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.absorbFlat | **Form candidate** — trigger, action, destination and rank values in form |
| Ember Fang (`ember-fang`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Eternal Berserking Hunger (`eternal-berserking-hunger`) | 1 | `onEquipe` → `addFlatStat` | destination lifesteal | **Form candidate** — trigger, action, destination and rank values in form |
| Eternal Berserking Hunger (`eternal-berserking-hunger`) | 2 | `periodically` → `addFlatStat` | destination lifesteal; condition statIsLessThanNumber | **Form candidate** — trigger, action, destination and rank values in form |
| Eternal Berserking Hunger (`eternal-berserking-hunger`) | 3 | `periodically` → `addFlatStat` | destination lifesteal; condition statIsLessThanNumber | **Form candidate** — trigger, action, destination and rank values in form |
| Frost Ward (`frost-ward`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Frostbite Shard (`frost-bite`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Frostbound Seal (`frostbound-seal`) | 1 | `onSpellHit` → `structured` | mechanic addStatus; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Frostplate Seal (`frostplate-seal`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.reduceFlatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Frostscript Ledger (`cold-winter-ledger`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.cold.bonusSpellDamage per completed cold-winter-ledger stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Frostseed (`cold-frostseed`) | 1 | `onEquipe` → `addFlatStat` | destination freezeChance | **Form candidate** — trigger, action, destination and rank values in form |
| Frostseed (`cold-frostseed`) | 2 | `onEquipe` → `addFlatStat` | destination increasedFrozenShatterDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Gale-Step Sigil (`gale-step-sigil`) | 1 | `onDodge` → `structured` | mechanic grantTimedBuff | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Glacial Spring (`cold-glacial-spring`) | 1 | `periodically` → `structured` | mechanic maintainStatFormula | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Glacier Urn (`glacier-urn`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.absorbFlat | **Form candidate** — trigger, action, destination and rank values in form |
| Glass Requiem (`glass-requiem`) | 1 | `onShieldBroken` → `structured` | mechanic grantTimedBuff; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Glass Requiem (`glass-requiem`) | 2 | `onShieldBroken` → `structured` | mechanic castFormulaSpell; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Gleaming Buckler (`gleaming-buckler`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.reduceFlatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Granite Aegis (`granite-aegis`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.reducePercentDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Guardian’s Pendulum (`guardians-pendulum`) | 1 | `onHpDamageTaken` → `structured` | mechanic grantTemporaryShield; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule |
| Halo Bastion (`halo-bastion`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.reducePercentDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Highwinter Charm (`cold-highwinter-charm`) | 1 | `onSpellCast` → `addHitDamageMark` | mark highwinter-bonus; effect rule | **Advanced** — mark form/copy; constructing nested damage formula may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Hoarfrost Lens (`cold-hoarfrost-lens`) | 1 | `onEquipe` → `addFlatStat` | destination additionalChillEffect | **Form candidate** — trigger, action, destination and rank values in form |
| Hoarfrost Lens (`cold-hoarfrost-lens`) | 2 | `onEquipe` → `addFlatStat` | destination increasedChillDuration | **Form candidate** — trigger, action, destination and rank values in form |
| Hollow Storm (`hollow-storm`) | 1 | `periodically` → `giveStatsBasedOnStat` | elements.light.control from missingMana; perMissingStatStep × 10; step 100 | **Form candidate** — trigger, action, destination and rank values in form |
| Hourglass Fang (`hourglass-fang`) | 1 | `onAutoAttack` → `reduceCooldown` | allSpells; baseCooldownPercent | **Form candidate** — trigger, action, destination and rank values in form |
| Iron Lamella (`iron-lamella`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.reduceFlatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Iron Ward (`iron-ward`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Jade Sap Amulet (`jade-sap-amulet`) | 1 | `onEquipe` → `addFlatStat` | destination hpRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Lair’s Fading Pulse (`lair-missing-health-haste`) | 1 | `periodically` → `giveStatsBasedOnStat` | haste from missingHpPercentage; multiply × 1 | **Form candidate** — trigger, action, destination and rank values in form |
| Last Stitch (`last-stitch`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | hpRegen per completed last-stitch stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Last-Breath Edge (`last-breath-edge`) | 1 | `periodically` → `giveStatsBasedOnStat` | elements.physical.flatDamage from elements.physical.flatDamage; multiply × 1; condition statIsLessThanNumber | **Form candidate** — trigger, action, destination and rank values in form |
| Mana Thread (`mana-thread`) | 1 | `onEquipe` → `addFlatStat` | destination manaRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Mind over Matter (`mind-over-matter`) | 1 | `onEquipe` → `addFlatStat` | destination damage_taken_from_mana_before_life | **Form candidate** — trigger, action, destination and rank values in form |
| Mirror Archive (`mirror-archive`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | increasedHealingSpellEffect per completed mirror-archive stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Moonlit Keystone (`moonlit-keystone`) | 1 | `onEquipe` → `addFlatStat` | destination increasedMaxMana | **Form candidate** — trigger, action, destination and rank values in form |
| Moonlit Keystone (`moonlit-keystone`) | 2 | `onAutoAttack` → `gainFlatAmountStat` | destination mana; condition counterModulo | **Form candidate** — trigger, action, destination and rank values in form |
| Moonwell Censer (`moonwell-censer`) | 1 | `onEquipe` → `addFlatStat` | destination maxMana | **Form candidate** — trigger, action, destination and rank values in form |
| Mossheart Core (`mossheart-core`) | 1 | `onEquipe` → `addFlatStat` | destination maxHp | **Form candidate** — trigger, action, destination and rank values in form |
| Mossheart Core (`mossheart-core`) | 2 | `onEquipe` → `addFlatStat` | destination hpRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Mossheart Core (`mossheart-core`) | 3 | `onEquipe` → `addFlatStat` | destination elements.physical.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Orbitspool (`orbitspool`) | 1 | `onEquipe` → `addFlatStat` | destination additionalSpellProjectiles | **Form candidate** — trigger, action, destination and rank values in form |
| Overdraft Lantern (`overdraft-lantern`) | 1 | `onManaOffered` → `structured` | mechanic gainResourceByFormula; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule; formula requires matching completed stack |
| Pilgrim's Counter (`pilgrims-counter`) | 1 | `onDodge` → `structured` | mechanic armAutoChain; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule |
| Pilgrim's Counter (`pilgrims-counter`) | 2 | `onEquipe` → `giveStatsBasedOnStack` | elements.physical.flatDamage per completed pilgrims-counter stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Prism Capacitor (`prism-capacitor`) | 1 | `periodically` → `castSpell` | spell prism-discharge | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Pyre Diadem (`pyre-diadem`) | 1 | `onEquipe` → `addFlatStat` | destination elements.fire.control | **Form candidate** — trigger, action, destination and rank values in form |
| Radiant Edge (`radiant-edge`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Radiant Ward (`radiant-ward`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Returning Comet (`returning-comet`) | 1 | `onSpellCast` → `structured` | mechanic modifyProjectiles; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule |
| Rime Counter (`cold-rime-counter`) | 1 | `onDodge` → `castSpell` | spell rime-counter-spike | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Rime Crown (`rime-crown`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.control | **Form candidate** — trigger, action, destination and rank values in form |
| Rime Vortex (`rime-vortex`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.absorbPercent | **Form candidate** — trigger, action, destination and rank values in form |
| Rimefang (`cold-rimefang`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Rimefang (`cold-rimefang`) | 2 | `onEquipe` → `addFlatStat` | destination chillChance | **Form candidate** — trigger, action, destination and rank values in form |
| Rimeheart Censer (`rimeheart-censer`) | 1 | `periodically` → `castSpell` | spell rimeheart-nova | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Rising Encore (`rising-encore`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | increasedMoveSpeed per completed rising-encore stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Shatterbell (`cold-shatterbell`) | 1 | `onShieldBroken` → `castSpell` | spell shatterbell-nova; effect rule | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct |
| Silver Bolts (`silver-bolts`) | 1 | `onAutoAttack` → `addHitDamageMark` | mark silver-bolts-max-health | **Advanced** — mark form/copy; constructing nested damage formula may need Advanced JSON |
| Skitter Coil (`skitter-coil`) | 1 | `onSuccessfulSpellCast` → `structured` | mechanic grantTimedBuff | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Skyfall Spire (`skyfall-spire`) | 1 | `periodically` → `castSpell` | spell skyfall-lightning-spear | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Slipstream Veil (`slipstream-veil`) | 1 | `onIncomingHit` → `dodgeHit` | condition spellProjectileSpeedBelowMoveSpeedFormula | **Blocked** — Action intentionally absent from new templates; keep legacy relic working. |
| Snowbound Clock (`cold-snowbound-clock`) | 1 | `periodically` → `structured` | mechanic maintainStatFormula | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Sparkglass Talon (`sparkglass-talon`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Static Glands (`static-glands`) | 1 | `onEquipe` → `addFlatStat` | destination shockChance | **Form candidate** — trigger, action, destination and rank values in form |
| Static Glands (`static-glands`) | 2 | `onEquipe` → `addFlatStat` | destination elements.light.conductivity | **Form candidate** — trigger, action, destination and rank values in form |
| Stillwater Breath (`stillwater-breath`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.cold.control per completed stillwater-breath stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Stone Maw (`stone-maw`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.absorbPercent | **Form candidate** — trigger, action, destination and rank values in form |
| Stonebound Edge (`physical-force`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.flatDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Stonebound Edge (`physical-force`) | 2 | `onEquipe` → `addFlatStat` | destination bleedChance | **Form candidate** — trigger, action, destination and rank values in form |
| Stonechime Reserve (`stonechime-reserve`) | 1 | `onBlock` → `structured` | mechanic gainResource | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Stormrail Conductor (`stormrail-conductor`) | 1 | `periodically` → `castSpell` | spell stormrail-volley | **Advanced** — spell form/copy; optional payload shapes may need Advanced JSON |
| Sunwell Lens (`sunwell-lens`) | 1 | `onEquipe` → `addFlatStat` | destination elements.light.absorbFlat | **Form candidate** — trigger, action, destination and rank values in form |
| Swift Mana Stride (`swift-mana-stride`) | 1 | `onDash` → `gainFlatAmountStat` | destination currentMana | **Form candidate** — trigger, action, destination and rank values in form |
| Tectonic Scepter (`tectonic-scepter`) | 1 | `onEquipe` → `addFlatStat` | destination elements.physical.control | **Form candidate** — trigger, action, destination and rank values in form |
| The Relentless Storm (`the-relentless-storm`) | 1 | `periodically` → `giveStatsBasedOnStat` | elements.light.flatDamage from autoAttacksPerformedNumber.last4Seconds; multiply × 3 | **Form candidate** — trigger, action, destination and rank values in form |
| Thunder Clause (`thunder-clause`) | 1 | `onAilmentApplied` → `structured` | mechanic castFormulaSpell; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; nested rule: copy or Advanced JSON to construct; formula requires matching completed stack |
| Tidal Covenant (`tidal-covenant`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.cold.bonusSpellDamage per completed confluence stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Unbroken Thread (`unbroken-thread`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | increasedAttackSpeed per completed unbroken-thread stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Velocity Edge (`velocity-edge`) | 1 | `periodically` → `giveStatsBasedOnStat` | elements.physical.flatDamage from attackSpeed; multiply × 10 | **Form candidate** — trigger, action, destination and rank values in form |
| Verdant Last Ward (`verdant-last-ward`) | 1 | `onDeath` → `structured` | mechanic grantAlliesResource | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON |
| Verdant Rhythm (`verdant-rhythm`) | 1 | `onEquipe` → `addFlatStat` | destination hpRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Vital Core (`vital-core`) | 1 | `onEquipe` → `addFlatStat` | destination increasedMaxHp | **Form candidate** — trigger, action, destination and rank values in form |
| Vital Pulse (`vital-pulse`) | 1 | `onEquipe` → `addFlatStat` | destination hpRegen | **Form candidate** — trigger, action, destination and rank values in form |
| Whiteglass Mantle (`cold-whiteglass-mantle`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.resistance | **Form candidate** — trigger, action, destination and rank values in form |
| Whiteglass Mantle (`cold-whiteglass-mantle`) | 2 | `onEquipe` → `addFlatStat` | destination avoidFreezeChance | **Form candidate** — trigger, action, destination and rank values in form |
| Whiteout Hunt (`cold-whiteout-hunt`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.cold.control per completed cold-whiteout-hunt stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Winter Mantle (`winter-mantle`) | 1 | `onEquipe` → `addFlatStat` | destination elements.cold.reducePercentDamage | **Form candidate** — trigger, action, destination and rank values in form |
| Winter Tribunal (`cold-winter-tribunal`) | 1 | `onEquipe` → `giveStatsBasedOnStack` | elements.cold.control per completed cold-winter-tribunal stack | **Form candidate** — completed stack ID must exist on an equipped source |
| Winter Tribunal (`cold-winter-tribunal`) | 2 | `onAilmentApplied` → `structured` | mechanic castFormulaSpell; effect rule | **Advanced** — mechanic form/copy; nested formulas or optional fields may need Advanced JSON; effect rule editable; simple rule; formula requires matching completed stack |
| Zephyr Buckle (`zephyr-buckle`) | 1 | `onEquipe` → `addFlatStat` | destination increasedMoveSpeed | **Form candidate** — trigger, action, destination and rank values in form |

## Stack-only relic

- **Stillwinter Beacon** (`cold-stillwinter-beacon`) has no entries in `effects`; its behavior is in a stack track, so it has no effect to recreate in this single-effect creator.

## Findings and decisions

- Static classifications: 85 form candidates, 29 requiring advanced-shape review, and 2 blocked effects. These are not test-pass counts.
- Broken Bastion’s `consumeStacksAndCast` consumes the bank owned by the same active relic. The complete-relic schema enforces that bank, while the template save path currently validates the single effect as a standalone relic. Supporting a reusable dependency without fabricating a bank or weakening final relic validation needs a dedicated template-dependency design.
- Slipstream Veil’s `dodgeHit` was deliberately excluded from new-template action choices; the existing runtime relic remains unchanged. Do not expose it again without confirming the earlier design choice.
- Root effect rules can now be edited in their existing shape, and a simple HP-percent rule can be added on supported runtime paths. Building arbitrary nested rule trees and structured amount expressions from scratch is not yet form-first.
- Spell damage can now select flat, stat/stack percentage, or available spell-context percentage. Other optional spell fields and nested spells can still require a copied example or Advanced JSON.
- Template examples copy one effect and the original level count, not sibling effects or stack tracks. After copying, review references and validation; changing a relic-specific ID may be necessary for independent reuse.
- The descriptions and fields in this inventory come from registered defaults, not local balance overrides. Run user-owned checks and compare runtime effects, ranks, rules, stacks and persistence before declaring parity.
