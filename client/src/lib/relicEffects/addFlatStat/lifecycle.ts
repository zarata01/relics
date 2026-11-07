/** Descriptive local helpers only, not a dynamic lifecycle dispatcher.
 * Upgrade/removal/periodic operations are owned by runtime.ts and periodic.ts.
 * onActivate remains a placeholder; no general activation operation exists. */
export const addFlatStatLifecycle = {
  onEquipe: "./onEquipe",
  onDelete: "./onDelete",
  onActivate: "./onActivate",
} as const;
