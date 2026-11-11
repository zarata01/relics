# UI and Client Architecture Technical Reference

> **Source Authority:** `client/src/App.tsx`, `client/src/main.tsx`, `client/src/pages/RoomPage.tsx`, `client/src/styles/`, `client/src/lib/gameClock.ts`.

---

## 1. Application Runtime Shape and Routing

The client is a single-page React 19 application built with TypeScript, Tailwind CSS, and Vite, using **Wouter** for lightweight client-side routing.

### Route Map ([App.tsx](file:///client/src/App.tsx)):
- **Profile & Menu:**
  - `/` -> [ProfilePage.tsx](file:///client/src/pages/ProfilePage.tsx) (character selection and ledger)
  - `/main` -> [MainPage.tsx](file:///client/src/pages/MainPage.tsx) (hub menu and archive access)
- **Active Campaign Loop:**
  - `/world-map/:runId` -> [WorldMapPage.tsx](file:///client/src/pages/WorldMapPage.tsx) (20-layer route navigation)
  - `/room/:runId/:roomId` -> [RoomPage.tsx](file:///client/src/pages/RoomPage.tsx) (live room combat & interaction)
  - `/boss-rest/:runId` -> [BossRestPage.tsx](file:///client/src/pages/BossRestPage.tsx) (post-boss loot & recovery)
  - `/run-results/:runId` -> [RunResultsPage.tsx](file:///client/src/pages/RunResultsPage.tsx) (run outcome and settlement)
- **Compendiums & Archives:**
  - `/relics` -> [RelicsGalleryPage.tsx](file:///client/src/pages/RelicsGalleryPage.tsx)
  - `/curses` -> [CursesPage.tsx](file:///client/src/pages/CursesPage.tsx)
  - `/spells` -> [SpellsPage.tsx](file:///client/src/pages/SpellsPage.tsx)
  - `/monsters` -> [MonstersPage.tsx](file:///client/src/pages/MonstersPage.tsx)
  - `/rooms` -> [RoomsPage.tsx](file:///client/src/pages/RoomsPage.tsx)
  - `/progression-tree` -> [ProgressionTreePage.tsx](file:///client/src/pages/ProgressionTreePage.tsx)
  - `/body-ascension` -> [BodyAscensionPage.tsx](file:///client/src/pages/BodyAscensionPage.tsx)

`RelicsGalleryPage.tsx` keeps its rarity and tag filters in local React state. Selected tags intersect (a card must have all selected tags), while selected rarity values match the card's single tier; both filter groups must match. Gallery cards, rarity filters, and tag filters share tier/tag CSS variables. Basic tags with an existing Lucide icon render that decorative icon beside their retained text label.

`/developer/effect-creator` renders `client/src/developerAuthoring/EffectCreatorPage.tsx`, a Developer Mode-gated template editor. It calls the guarded `/api/developer/effect-templates` API, displays schema diagnostics, and previews the same generated effect/stack text used elsewhere in the client. The nearby pages file is a compatibility re-export only, keeping the removable developer-authoring implementation separate from ordinary game pages.
- **Developer & Sandbox Tools:**
  - `/test-area` & `/test-area/multi` -> [TestArea.tsx](file:///client/src/pages/TestArea.tsx) (combat dummy arena)
  - `/developer/relics` -> [RelicEditorPage.tsx](file:///client/src/pages/RelicEditorPage.tsx) (relic workshop)
  - `/developer/effect-creator` -> `client/src/developerAuthoring/EffectCreatorPage.tsx` (developer-only reusable effect-template authoring; the pages entry point is a compatibility re-export)
  - `/developer/room-lab` -> [RoomLabPage.tsx](file:///client/src/pages/RoomLabPage.tsx) & [DeveloperRoomFightPage.tsx](file:///client/src/pages/DeveloperRoomFightPage.tsx)

---

## 2. The Decoupled Game Clock ([gameClock.ts](file:///client/src/lib/gameClock.ts))

Combat simulations do **not** use `Date.now()` or native `setTimeout` for gameplay rules:
- **`gameClock.wallNow()`**: Wall-clock timestamp (milliseconds) used for non-pausing UI timers and log timestamps.
- **`gameClock.now()`**: Active combat time. Automatically halts when the game is paused or during blocking UI modals.
- **`gameClock.dt()`**: Delta time elapsed in the current tick. Clamped to prevent physics explosion after browser tab switches.
- **Render Invariant:** React component re-rendering or variable monitor refresh rates (60Hz, 144Hz) **never** accelerate or decelerate combat ticks, DoT tick intervals, or projectile motion.

---

## 3. Combat Scene Orchestration ([RoomPage.tsx](file:///client/src/pages/RoomPage.tsx))

`RoomPage` renders the combat arena as a full-viewport canvas with layered SVG and DOM elements:

```
┌────────────────────────────────────────────────────────┐
│ 1. Arena Background (World Biome Art)                 │
├────────────────────────────────────────────────────────┤
│ 2. Exit Portals & Floor Decals                        │
├────────────────────────────────────────────────────────┤
│ 3. SpatialSkillLayer (Dash silhouettes, ground areas)  │
├────────────────────────────────────────────────────────┤
│ 4. CampaignProjectileLayer (Flying projectiles/beams)  │
├────────────────────────────────────────────────────────┤
│ 5. CombatCreaturePortrait (Actor bodies & CSS motes)   │
├────────────────────────────────────────────────────────┤
│ 6. CombatPickupLayer (Floating health/mana orbs)       │
├────────────────────────────────────────────────────────┤
│ 7. CombatParticleLayer (Bounded particle emitter pool) │
├────────────────────────────────────────────────────────┤
│ 8. HUD Layer (Master Progress Strip, Spell Loadout)    │
└────────────────────────────────────────────────────────┘
```

### Key Visual & UX Design Rules:
- **No Room Title in Combat:** Live encounters use the full viewport without a header bar. Numeric XP values and room titles are hidden to preserve focus.
- **Master Progress Strip:** A compact, centered strip fixed to the bottom edge displays visual progress toward the next Master reward. On level up, it emits a brief cosmetic particle burst and audio cue without disrupting combat timing.
- **Spell Action HUD:** Displays authoritative cooldown deadlines with radial countdown rings. When a relic reduces an active cooldown, a cosmetic white flash burst triggers, but readiness is governed strictly by the underlying timer.
- **Live Enemy Resource Cards:** Both normal enemies and bosses display a live mana bar alongside their health bar, visually exposing their real mana spending and regeneration.

---

## 4. CSS Modular Structure and Cascade Order

`client/src/main.tsx` imports [`client/src/index.css`](file:///client/src/index.css), which acts as an **import-only cascade manifest**.

```css
/* client/src/index.css */
@import "./styles/foundation.css";
@import "./styles/navigation-and-map.css";
@import "./styles/test-area.css";
@import "./styles/archives.css";
@import "./styles/rooms.css";
@import "./styles/progression.css";
@import "./styles/combat-and-encounters.css";
```

### Module Responsibilities:
1. **`foundation.css`:** Tailwind base, color tokens, typography, root theme variables.
2. **`navigation-and-map.css`:** Shell layout, top-right exit navigation, world map dotted graph lines.
3. **`test-area.css`:** Developer sandbox controls and creature inspectors.
4. **`archives.css`:** Compendium cards, hover disclosures, rank comparison tables.
5. **`rooms.css`:** Room selection modals, reward claim panels, altar interfaces.
6. **`progression.css`:** Body ascension grids, soul tree canvases, ascension node styling.
7. **`combat-and-encounters.css`:** Combat viewport, arena boundaries, actor portraits, spell HUDs, projectile styling.
8. **`relicEditor.css`:** Standalone stylesheet for the developer relic workshop.

> [!WARNING]
> Never add style rules directly to `index.css`. Always place rules in the appropriate modular file and maintain the cascade order.

---

## 5. Reduced-Motion & Accessibility Conventions

All visual effects must check user motion preferences (`prefers-reduced-motion`):
- **Player Dash:** Timed streak segments remain visible to indicate dash direction, but fade animations are disabled.
- **Actor Portraits ([CombatCreaturePortrait.tsx](file:///client/src/components/CombatCreaturePortrait.tsx)):** Active Burn, Shock, and Curse motes render as static colored halos rather than animating particles.
- **Ice Storm AoE:** Renders a static frozen ground circle without falling ice spike particle sequences.
- **Relic Tiers:** Reward card glowing crowns and star animations are clamped to static high-contrast borders.

