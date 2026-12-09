# Styles and UI layout

## Entry point and ordering

`client/src/main.tsx` imports `client/src/index.css`. That file is intentionally an import-only manifest: it loads the stylesheet files below in their original cascade order. Keep that order unless an override is deliberately being moved. The production build resolves these imports into the optimized CSS output, so splitting files does not change the page's stylesheet request pattern by itself.

## Where to add or find styles

| File | Owns |
| --- | --- |
| `client/src/styles/foundation.css` | Tailwind imports, theme tokens, global elements, profile and main-menu base styling. |
| `client/src/styles/navigation-and-map.css` | Run/map navigation, route shells, and shared map controls. |
| `client/src/styles/test-area.css` | Developer Test Area, creature inspectors, combat test controls, and test relic presentation. |
| `client/src/styles/archives.css` | Spell, relic, monster, curse, and related archive/gallery pages. |
| `client/src/styles/rooms.css` | Room selection, structured room archive, ordinary room shells, early room combat, and room rewards. |
| `client/src/styles/progression.css` | Body Ascension, soul/progression trees, progression rewards, and associated responsive rules. |
| `client/src/styles/combat-and-encounters.css` | Live encounter arena, bosses, shrine/altar interactions, projectiles, actor effects, drops, HUDs, dash, spatial skills, and Room Lab. |
| `client/src/relicEditor.css` | The separate developer relic editor surface; it remains imported directly by `main.tsx`. |
| `client/src/developer/shared/authoringPolish.css` | Scoped shared visual and focus treatment for the Effect, Spell, and Soul Tree creators; feature-specific scrolling and controls stay in each creator’s stylesheet. |

## Safe editing rules

- Prefer the owning file above rather than adding rules to `index.css`.
- Keep component selectors scoped with a page or feature root where possible. New generic selectors can accidentally affect another route.
- The files are organized for ownership, but preserve rule order within a file: later rules may intentionally refine earlier ones.
- Put a responsive override beside the feature it changes unless it is genuinely shared across the entire application.
- Page-navigation controls are fixed in the viewport's top-right corner so long archive pages always retain a route back; keep this rule limited to page exits, not secondary navigation or in-page actions.
- When moving an existing rule, search for later selectors with the same target before changing its location. CSS cascade order is gameplay-UI behavior here.
- After a cross-file style refactor, run `pnpm build`; this verifies Vite can resolve the import graph and compile Tailwind processing.

The combat-room exit portal is authored as layered HTML and CSS in `RoomPage.tsx` and `rooms.css`. Its rings, vortex, motes, arrival flare, and pulse are presentation-only; do not move exit eligibility, range checks, or stage-transition state out of `RoomPage`.
