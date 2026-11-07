type RemoteState = {
  characters: unknown[];
  runs: unknown[];
  activeCharacterId: string | null;
  activeRunId: string | null;
};

const USER_KEY = "relics.local-user-id.v1";
let pending: number | undefined;

export function getLocalUserId() {
  if (typeof window === "undefined") return "server";
  let id = window.localStorage.getItem(USER_KEY);
  if (!id) {
    id = `local-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    window.localStorage.setItem(USER_KEY, id);
  }
  return id;
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-relics-user-id": getLocalUserId(), ...(init?.headers || {}) },
  });
  if (!response.ok) throw new Error(`Relics API ${response.status}`);
  return response.json();
}

export async function loadRemoteState(): Promise<RemoteState | null> {
  try { return await api("/api/state"); } catch { return null; }
}

export function persistRemoteState(snapshot: RemoteState) {
  if (typeof window === "undefined") return;
  if (pending) window.clearTimeout(pending);
  pending = window.setTimeout(() => {
    api("/api/state", { method: "PUT", body: JSON.stringify(snapshot) }).catch(() => undefined);
  }, 120);
}


export function persistLocalSnapshot() {
  if (typeof window === "undefined") return;
  const readJson = (key: string) => {
    try { return JSON.parse(window.localStorage.getItem(key) || "[]"); } catch { return []; }
  };
  persistRemoteState({
    characters: readJson("relics.characters.v1"),
    runs: readJson("relics.runs.v1"),
    activeCharacterId: window.localStorage.getItem("relics.active-character.v1"),
    activeRunId: window.localStorage.getItem("relics.active-run.v1"),
  });
}
