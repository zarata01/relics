# Naming conventions

Status: **Current standard for new and edited code.** The project still contains legacy names; see [naming audit](naming-audit.md). A convention is not a migration: keep existing IDs, serialized keys, compatibility aliases, and behavior until their owners and migrations are deliberately updated.

## Code, data and display

- Use `lowerCamelCase` for variables, functions, methods, object properties, JSON fields, and dotted stat-path segments. Use `UpperCamelCase` for types and components, and `UPPER_SNAKE_CASE` for constants and environment variables. Use kebab-case for CSS classes, routes, and new content IDs. Existing IDs, filenames, routes, asset paths, external protocol fields, and storage keys are compatibility contracts, not cosmetic rename candidates.
- Use complete, domain-specific words. Prefer one term per concept in a given domain. Display labels are for players and need not match keys; translate at the presentation boundary rather than using labels as identifiers.
- For new status-chance fields, follow the existing creature-wide pattern `burnChance`, `shockChance`, `freezeChance`, and `chillChance`. The element that enables an ailment is distinct from where its chance is stored. Keep stable status IDs and incoming legacy aliases; do not equate similarly named mechanics without tracing their semantics.
- Elemental stats that genuinely belong to an element use `elements.<element>.<stat>`, such as `elements.fire.flatDamage`. The existing canonical runtime element ID is `light`; the readable authoring alias `lightning` is normalized at its supported boundaries. Do not rename IDs or assume every occurrence of either word is the same concept.
- Name resources by state: `currentHp`, `maxHp`, `currentMana`, `maxMana`, `currentAbsorbedPower`, and `maxAbsorbedPower`. A resource restoration, capacity change, and owned stat modifier are different operations. Existing `Hp`, `Aoe`, and `Dot` casing is kept for API consistency; spell out abbreviations in new unrelated identifiers when appropriate.
- State ownership matters: `baseStats` is the unmodified source, `stats` is resolved live state, and `statBonuses.flat` / `.percent` are modifier buckets. Avoid redundant `base` or `final` prefixes when the owning structure already provides that meaning. Dotted formula sources `final.*` and `bonusFlat.*` are established contracts, not interchangeable values.
- Name units on new numeric fields when needed: `durationSeconds`, `cooldownMilliseconds`, `damagePercent`, `rangeMeters`, `ratePerSecond`, and `multiplier`. Document whether a percentage is percentage points (e.g. `25` means 25%) or a ratio (e.g. `0.25`); a multiplier is not a percentage. Existing `increased*` modifiers and `*Chance` fields have established units and must not be silently reinterpreted.
- Use `is`, `has`, or `can` for booleans; legacy numeric permissions and their arithmetic are not booleans and must not be changed merely for naming. For counters and events identify the scope and timing, and distinguish a requested amount, actual amount, overflow, and immutable event snapshot.

## Compatibility process

1. Find the value owner, every reader and writer, defaults, data sources, string paths, aliases, UI labels, generated metadata, and saved snapshots before changing a public name.
2. Record canonical spelling, meaning, units, lifecycle, and old aliases. Do not merge distinct values such as base/current/maximum, additive/multiplicative, heal offer/actual healing, or hits/damage.
3. For persisted or authored names, add versioned, idempotent load migration with an explicit collision policy and backup where applicable. Migrate nested stat paths, bonus-bucket keys, formulas, saved relics and developer overrides as required; preserve IDs. Keep old inputs working where needed, but emit one canonical form.
4. Update runtime, types, schemas, content, generated editor contract, validation, descriptions, and documentation together. Regenerate generated JSON using its owning script; do not hand-edit it.
5. Recheck full references and run relevant automated and manual compatibility tests, including old/partial/mixed-version saves and repeated migration. Never conclude a name is unused from a text search alone.
