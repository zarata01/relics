# Combat and creatures

Summoned creatures carry minion metadata linking them to their summon skill, immediate summoner, and first non-minion root owner. A minion inherits the summoner team and spawn-time level, uses the normal creature/relic generation path, and has its own combat identity for on-kill relic effects. Rewards can separately resolve to the root owner. Wolves’ Lair is a stationary structure with no auto-attack; its only initial combat skill is the reusable wolf summon contract.

## Creature ownership

`Creature` in `client/src/lib/creature.ts` is the shared combat entity. Creature templates under `client/src/config/creatures/` supply defaults, identity, skills, and optional combat profiles. `client/src/lib/creatures/` loads and indexes those templates. Monsters use the Normal, Elite, or Boss roles and the standard/boss movement paths; former wildlife templates are ordinary Normal monsters. Player, ordinary enemy, boss, and test-area actors use shared creature/stat machinery, with their own configuration and adapters.

## Stat changes

Stats are changed through the creature/stat and effect systems rather than by directly editing UI state. Effects may have a source, duration, rank, or reversal; those ownership facts allow an effect to be removed, refreshed, or reconstructed safely. Derived values and current resources must be kept coherent when a base stat or modifier changes. New stat paths should be added to their type/validation/editor vocabularies as well as to any runtime calculations.

Increasing maximum HP or maximum mana changes capacity without restoring the current resource or emitting a healing or mana-gain event. When a maximum decreases, the corresponding current resource is clamped to the new maximum without a damage, HP-loss, or mana-spending event. Explicit healing and mana-restoration actions remain separate.

## Damage and status flow

Combat begins with an action or incoming hit, resolves the relevant targeting and eligibility rules, applies defensive/resource layers, updates creature state, and publishes the result to feedback, statistics, and effect listeners. The implementation is distributed across `client/src/lib/damage/`, `combatRules.ts`, `damageStatusSystem.ts`, `creatureDeath.ts`, and projectile/action modules. Use the returned hit/damage result as the authoritative fact; do not infer a successful hit from a UI animation.

Player and enemy spell casts share `castSpell` and its `consumeSpellCostsDetailed` mana receipt. AI changes only how an enemy selects and aims a legal spell; it does not waive mana costs, mana-cost modifiers, or insufficient-mana failure.

Enemy resource cards show a compact live mana bar as well as health, so normal monsters and bosses visibly reflect the same spell spending and regeneration rules as the player.

Wolf variants use the normal physical auto-attack projectile at a 520 base speed. Their elemental traits still affect their damage components, but their basic attacks are never delivered as a lightning beam or an instant-hit effect.

Ongoing effects such as burn, shock, chill/freeze, shields, healing, secondary damage, and periodic auras have dedicated domain owners. Their clocks and source identity matter: removing or refreshing one source must not erase another source's contribution. Damage, costs, prevented hits, resource loss, and healing are different events and should remain semantically distinct. `Run.bloodShardsAccumulated` stores fractional progress earned only from player HP damage (never shield loss); the next finalized enemy death releases its whole-shard portion at a random nearby point and retains any remainder for a later kill. Altar health payments do not create blood shards.

## Death and cleanup

`creatureDeath.ts` owns finalized death handling. Combat state includes transient data such as active effects, queues, and spatial actions; death, restore, new-run reset, and unmount/disposal need to clear the state they own. Persistent progression and reward receipts must not be cleared as if they were transient combat state.

## Performance and rendering boundary

The combat page is responsible for adapting the simulation to rendered actors and effects. Shared clocks and domain loops determine gameplay time; UI animation or React render frequency must not become an alternate game clock. Any performance change should preserve action order, collision facts, save barriers, pause behavior, and cleanup. Claim a performance improvement only when it is measured in a controlled runtime profile.

The room spell HUD reads the authoritative slot cooldown deadlines. When a relic reduces an active player slot cooldown, the HUD may show a brief white particle burst and flash; these are presentation-only and must never change a timer or grant readiness early. Ready skills retain their visual shine, while the numeric timer and radial ring remain the cooldown source shown to the player.

The live encounter uses the full viewport rather than a room-title header. Its run-reward progress HUD is a compact, centered strip fixed to the bottom edge, alongside the bottom-anchored spell loadout. The progress HUD deliberately exposes only visual progress toward the next Master reward; the room title, run level, and numeric XP values are not shown in combat.

When a Master level is earned, the progress strip emits a brief cosmetic particle burst and one local synthesized level-up cue, then fully returns to its normal appearance within one second. Neither presentation effect changes XP, reward selection, pause behavior, or persistence.

`CombatCreaturePortrait` is the shared cosmetic projection for room and test-arena actors. Active Burn and Shock add restrained colored body treatment and a small fixed set of CSS motes; curse intensity comes from equipped curse levels and increases only the number of fixed purple motes. These effects never create particles in the combat pool or alter status mechanics, and respect reduced-motion settings.

Player dashes emit a cosmetic start event to `SpatialSkillLayer`, which creates timed world-position streak and silhouette segments as the player crosses the dash path. The segments persist briefly after dash motion ends, use the dash visual color, and remain presentation-only. Reduced-motion removes the fade animation but keeps the static trail visible so dash direction remains readable.

A successful player dash also plays the locally synthesized `playDashWhooshSound` cue and fires `onDash` relic effects via `subscribeDashStarted`. Failed dash attempts and cooldown inputs do not play it or trigger effects; the audio cue is rate-limited and must never affect dash commitment or combat timing.

## Change checklist

Before changing combat, locate the mutation owner, all producers of the event, and all consumers (relics, statistics, audio, UI). Add tests for both the direct state result and event/receipt behavior. Verify that pause, death, actor removal, and restore clean transient state without changing permanent saves.
