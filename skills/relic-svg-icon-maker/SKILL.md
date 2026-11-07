---
name: relic-svg-icon-maker
description: Create vibrant, complex SVG relic icons for this Relics game. Use when adding or reworking relic icons, fantasy item icons, JSON relic image paths, or public/relics SVG assets.
---

# Relic SVG Icon Maker

Use this skill when creating or reworking Relics game icons.

## Workflow

1. Read the relic JSON in `client/src/config/relics/<id>.json`.
2. Use `id`, `name`, `description`, `tags`, `tier`, and `effects` to choose a visual concept.
3. Save the icon at `client/public/relics/<id>.svg`.
4. Ensure the relic JSON has `"image": "/relics/<id>.svg"`.
5. If adding a new relic JSON, import it in `client/src/lib/relics.ts` and add it to `PLACEHOLDER_RELICS`.

## Visual direction

- Style: dark high-fantasy relics, magical RPG inventory icons, shiny gemstone/metal rendering.
- Use SVG only: gradients, layered paths, glow filters, runic rings, sparks, internal highlights.
- Avoid flat placeholder symbols. Every icon should have:
  - a dark circular or gem-like background
  - at least 2 gradients
  - a main silhouette based on the relic theme
  - decorative runes/rays/orbit lines
  - bright highlights or sparkles
  - accessible `<title>` and `<desc>`

## Theme mapping

- Fire / ember / cinder: orange, red, gold, dark ash.
- Cold / frost / moon: cyan, ice blue, violet, dark navy.
- Light / radiant / storm: gold, white, magenta, violet shadow.
- Physical / stone / iron: brass, stone, emerald accent, black-brown shadow.
- Mana / arcane: purple, blue, cyan, pale white highlights.
- Health / blood / vitality: crimson, rose, gold, pale flesh highlights.
- Defense / ward: shield silhouettes, silver-blue metals, brass rims.
- Regen / verdant: green, yellow, leaf or pulse shapes.

## Shape mapping

- Ward / guard / iron → shield.
- Fang / edge / bite / strike → blade, claw, or shard.
- Heart / vitality / blood → heart or pulse core.
- Thread / weave / current → crossing ribbons, runes, or arcane knots.
- Reservoir / core / pulse → orb/core with energy rings.
- Rhythm / verdant → leaf plus heartbeat/pulse lines.
- Force / stone → hammer, stone, or heavy edge.
- Storm / momentum → lightning bolt and circular motion.
- Growth / transcendent → crown/starburst.

## Quality bar

Do not deliver icons that look like plain clip art. Prefer complex but readable silhouettes. Keep the SVG self-contained, no external images or fonts. Validate XML/JSON and package the changed project as a ZIP when finished.
