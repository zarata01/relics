# Class Tree Planner

Status: **design-only editor**. Use the Main page's **Class Tree Planner** button while Developer Mode is enabled. The page is separate from the Soul Tree Creator, Effect Creator, and playable class progression.

## Starting points and editing

- Lifeweaver opens the prior concept: its radial layout, ten branches, existing nodes, hybrid choices, and mechanics are the starting design. The exact prior HTML is also preserved at `client/public/tree-planner/lifeweaver-original.html`; the editable copy is `client/public/tree-planner/index.html` and adds editor controls.
- Create a class by entering a name and choosing **Create generic class**. Its starting tree has the same layout and choice structure, with generic planning placeholders such as offense, defense, sustain, utility, support, and summoning rather than Lifeweaver abilities. Create as many classes as needed.
- Click a node to edit its name, short label, type, position/category text, details, and planning notes. Select a cluster to edit its name, theme, and notes. Changes update the diagram and details panel; choose **Save** to persist them. The type and position fields are descriptive notes, not changes to shape or placement.
- Use the view picker, mouse wheel, and drag-to-pan to explore the graph. An unsaved-change warning appears when navigating away. Changes are not saved automatically; save before switching classes or leaving.
- This version edits descriptions of the existing nodes and clusters. It does **not** add or delete nodes, change node coordinates, alter links or prerequisites, implement allocation, generate effects, or publish a class. Its dashed hybrid and keystone choices are planning information, not live game rules.

## Storage and safety

The server stores one JSON file per class at `data/developer-authoring/tree-plans/<id>.json` by default. Set `TREE_PLANNER_DATA_DIR` to override that folder; otherwise `DEVELOPER_AUTHORING_DATA_DIR` changes its parent. Files contain a stable ID, class name, seed, revision, and sparse node/cluster text overrides. The original Lifeweaver and generic base data and graph remain in the HTML: keep the matching HTML and JSON together in backups. Lifeweaver's default is virtual until its first save; creation of a generic class writes its file immediately. Each existing plan is replaced atomically on save.

Plans use the existing guarded developer-authoring API (`/api/developer/tree-plans`), including its local/token policy. The button is hidden when Developer Mode is off; the HTML itself is a static file, so the API authorization—not link visibility—is the security boundary. Production editing requires the existing authoring configuration. The API rejects cross-site requests. The revision check detects another save in the same store: on a conflict the page retains the local edits, so copy them somewhere safe before reloading and reapplying. Writes are serialized within one server process; do not use concurrent server processes against the same folder. Invalid or unreadable files are not intentionally overwritten; restore from a backup if needed. Back up the directory separately: the deliverable excludes local developer data so it cannot overwrite existing work.

## User test plan (not run by the author)

1. Start the project using its normal local development instructions (`pnpm dev`), enable Developer Mode, and open **Class Tree Planner** from Main. Expect the Lifeweaver concept, original content and options, working branch selection, wheel zoom and panning. Compare with `/tree-planner/lifeweaver-original.html` if useful.
2. Select several central, branch, keystone, outer and hybrid nodes. Confirm their existing titles and effects remain visible, then edit a name, short label, type, category, details and notes. Expect edited text in the diagram and details. Change a cluster name, theme and notes, and check the view selector updates.
3. Save, refresh, then restart the server. Confirm the same changes and class name return and inspect the corresponding JSON file. Ensure navigation with unsaved edits warns before leaving.
4. Create two differently named generic classes. Check both use generic cluster/node text rather than the healer's abilities. Edit and save one; switch between classes and Lifeweaver and restart the server. Expect all three plans to remain independent. Duplicate class names that resolve to the same file ID should be rejected.
5. Open the same saved class in two tabs. Save in the first, then attempt to save stale edits in the second. Expect a conflict rather than an overwrite and the second tab's text to remain available to copy. Reload only after copying it. Test long/invalid class names and a server stopped during save; expect a visible error and no claim of a successful save.
6. Check keyboard use, zoom/pan and readability at desktop and narrow mobile widths. Confirm generic placeholder names and user text are displayed as text, not executable markup.
7. Disable Developer Mode: the Main button should disappear. Check server authorization separately using the existing developer-authoring settings. Confirm normal gameplay and existing Effect Creator, Spell Creator and Soul Tree Creator still open and save as before. No game data, effect definitions, class registry, or existing player save should change from planner edits.
8. Run the focused automated test `pnpm exec tsx --test scripts/tests/tree-planning.test.ts`, then `pnpm check` and `pnpm build`. Follow any additional project regression tests appropriate to the game environment.
