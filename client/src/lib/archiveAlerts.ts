export type ArchiveAlert = "spells" | "monsters" | "relics" | "curses";
const KEY = "relics.archive-alerts.v1";
const empty = (): Record<ArchiveAlert, boolean> => ({ spells: false, monsters: false, relics: false, curses: false });
const read = (): Record<ArchiveAlert, boolean> => {
  try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; }
  catch { return empty(); }
};
export function archiveAlerts() { return read(); }
export function flagArchiveAlert(alert: ArchiveAlert) { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify({ ...read(), [alert]: true })); }
export function clearArchiveAlert(alert: ArchiveAlert) { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify({ ...read(), [alert]: false })); }
