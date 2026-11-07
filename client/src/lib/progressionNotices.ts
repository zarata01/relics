import { flagArchiveAlert } from "@/lib/archiveAlerts";
export type ProgressionNotice = {
  id: string;
  kind: "bestiary" | "spell-unlocked" | "spell-rank";
  title: string;
  detail: string;
  image?: string;
};
const EVENT = "relics:progression-notice",
  DEFERRED_KEY = "relics.deferred-progression-notices.v1";
let immediateCount = 0;
let budgetRunId: string | null = null;
const read = (): ProgressionNotice[] => {
  try {
    const value = JSON.parse(localStorage.getItem(DEFERRED_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const write = (items: ProgressionNotice[]) =>
  localStorage.setItem(DEFERRED_KEY, JSON.stringify(items));
export function enqueueProgressionNotice(notice: ProgressionNotice) {
  if (typeof window === "undefined") return;
  flagArchiveAlert(notice.kind === "bestiary" ? "monsters" : "spells");
  const runId = window.localStorage.getItem("relics.active-run.v1");
  if (runId !== budgetRunId) {
    budgetRunId = runId;
    immediateCount = 0;
  }
  if (immediateCount >= 3) {
    write([...read(), notice]);
    return;
  }
  immediateCount++;
  window.dispatchEvent(
    new CustomEvent<ProgressionNotice>(EVENT, { detail: notice })
  );
}
export function subscribeProgressionNotices(
  listener: (notice: ProgressionNotice) => void
) {
  const receive = (event: Event) =>
    listener((event as CustomEvent<ProgressionNotice>).detail);
  window.addEventListener(EVENT, receive);
  return () => window.removeEventListener(EVENT, receive);
}
export function releaseDeferredProgressionNotices() {
  const notices = read();
  localStorage.removeItem(DEFERRED_KEY);
  return notices;
}
export function clearDeferredProgressionNotices() {
  if (typeof window !== "undefined") localStorage.removeItem(DEFERRED_KEY);
}
