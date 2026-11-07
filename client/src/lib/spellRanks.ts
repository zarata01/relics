import { isDeveloperSpell } from "@/lib/monsterSpellCatalog";
import type { Creature } from "@/lib/creature";
import definitions from "@/config/spells/index";
import { getActiveCharacterId, getDeveloperMode } from "@/lib/gameStorage";
import type { SpellCastReceipt } from "@/lib/spellCastReceipt";
import { enqueueProgressionNotice } from "@/lib/progressionNotices";

const ranks = new WeakMap<Creature, Map<string, number>>();
const characters = new WeakMap<Creature, string | null>();
const recorded = new WeakSet<SpellCastReceipt>();
const changed = "relics:spell-progression-changed";
type SavedSpell = {
  uses: number;
  activeSeconds?: number;
  selectedRank?: number;
};
const activeTimePending = new WeakMap<Creature, Map<string, number>>();
type Save = { version: 1; spells: Record<string, SavedSpell> };
const definition = (id: string) => (definitions as Record<string, any>)[id];
const key = (id: string) => `relics.spell-progression.${id}.v1`;
const safeSeconds = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n))
    : 0;
const safeUses = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(n)))
    : 0;
function read(characterId: string | null): Save {
  try {
    const value =
      characterId &&
      JSON.parse(localStorage.getItem(key(characterId)) ?? "null");
    if (
      value?.version === 1 &&
      value.spells &&
      typeof value.spells === "object" &&
      !Array.isArray(value.spells)
    )
      return value;
  } catch {
    /* Invalid/missing storage starts at rank one. */
  }
  return { version: 1, spells: {} };
}
function write(characterId: string, save: Save) {
  try {
    localStorage.setItem(key(characterId), JSON.stringify(save));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {
    return false;
  } // No invented permanent progress when storage is unavailable.
}
export function subscribeSpellProgression(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key.startsWith("relics.spell-progression.") ||
      event.key.startsWith("relics.developer-spell-ranks.")
    )
      listener();
  };
  window.addEventListener(changed, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", storage);
  };
}
export function getSpellProgress(
  id: string,
  characterId: string | null = getActiveCharacterId()
) {
  const def = definition(id),
    max = Math.max(1, Number(def?.maxRank ?? 1));
  const timeBased = Array.isArray(
    def?.rankProgression?.activeSecondsRequiredPerRank
  );
  const steps: number[] =
    (timeBased
      ? def.rankProgression.activeSecondsRequiredPerRank
      : def?.rankProgression?.castsRequiredPerRank) ?? [];
  const saved = read(characterId).spells[id];
  const uses = safeUses(saved?.uses),
    activeSeconds = safeSeconds(saved?.activeSeconds);
  // Keep already-earned old ranks, but never reinterpret casts as seconds.
  let grandfatheredRank = 1,
    oldConsumed = 0;
  if (timeBased)
    for (const step of (
      def?.rankProgression?.legacyCastsRequiredPerRank ?? []
    ).slice(0, max - 1)) {
      if (!Number.isFinite(step) || step <= 0 || uses < oldConsumed + step)
        break;
      oldConsumed += step;
      grandfatheredRank++;
    }
  let unlockedRank = grandfatheredRank,
    consumed = 0;
  const earned = timeBased ? activeSeconds : uses;
  for (const step of steps.slice(grandfatheredRank - 1, max - 1)) {
    if (!Number.isFinite(step) || step <= 0 || earned < consumed + step) break;
    consumed += step;
    unlockedRank++;
  }
  const choice = saved?.selectedRank;
  const selectedRank =
    typeof choice === "number" && Number.isFinite(choice)
      ? Math.max(1, Math.min(unlockedRank, Math.floor(choice)))
      : unlockedRank;
  return {
    uses,
    activeSeconds,
    unit: timeBased ? "seconds" : "casts",
    grandfatheredRank,
    unlockedRank,
    selectedRank,
    maxRank: max,
    progress: earned - consumed,
    required: unlockedRank < max ? (steps[unlockedRank - 1] ?? null) : null,
    trainable: steps.length > 0,
  };
}
export function selectSpellRank(
  id: string,
  rank: number,
  characterId: string | null = getActiveCharacterId()
) {
  if (!characterId || !Number.isFinite(rank)) return false;
  const progress = getSpellProgress(id, characterId),
    save = read(characterId);
  save.spells[id] = {
    ...save.spells[id],
    uses: progress.uses,
    selectedRank: Math.max(
      1,
      Math.min(progress.unlockedRank, Math.floor(rank))
    ),
  };
  return write(characterId, save);
}
/** Bind once to the owning character, never to whichever profile is selected later. */
export function bindCreatureSpellProgression(
  caster: Creature,
  characterId: string | null
) {
  characters.set(caster, characterId);
}
function character(caster: Creature) {
  if (caster.kind !== "player") return null;
  if (!characters.has(caster)) characters.set(caster, getActiveCharacterId());
  return characters.get(caster) ?? null;
}
/** Call only after one successful ordinary cast release, not for its hits/echoes. */
export function recordSuccessfulSpellUse(
  caster: Creature,
  receipt: SpellCastReceipt
) {
  if (
    receipt.origin !== "ordinary" ||
    recorded.has(receipt) ||
    !definition(receipt.spellId)?.rankProgression?.castsRequiredPerRank
  )
    return;
  recorded.add(receipt);
  const id = character(caster);
  if (!id) return;
  const before = getSpellProgress(receipt.spellId, id).unlockedRank,
    save = read(id),
    previous = save.spells[receipt.spellId];
  save.spells[receipt.spellId] = {
    ...previous,
    uses: Math.min(Number.MAX_SAFE_INTEGER, safeUses(previous?.uses) + 1),
    ...(typeof previous?.selectedRank === "number" &&
    Number.isFinite(previous.selectedRank)
      ? { selectedRank: previous.selectedRank }
      : {}),
  };
  if (write(id, save)) {
    const after = getSpellProgress(receipt.spellId, id).unlockedRank;
    if (after > before)
      enqueueProgressionNotice({
        id: `rank:${receipt.spellId}:${after}`,
        kind: "spell-rank",
        title: `${definition(receipt.spellId)?.name ?? receipt.spellId} · Rank ${after}`,
        detail: "Your repeated use has strengthened this spell.",
        image: `/spells/${receipt.spellId}.svg`,
      });
  }
}
/** Explicit sandbox/NPC override is never saved and never unlocks earned ranks. */
export function getCreatureSpellRank(caster: Creature, id: string) {
  return (
    ranks.get(caster)?.get(id) ??
    (caster.kind === "player" ? getPlayerSpellRank(id, character(caster)) : 1)
  );
}
export function clearCreatureSpellRankOverrides(caster: Creature) {
  ranks.delete(caster);
}
export function setCreatureSpellRank(
  caster: Creature,
  id: string,
  rank: number
) {
  const max = Number(definition(id)?.maxRank ?? 1);
  const value = Number.isFinite(rank)
    ? Math.max(1, Math.min(max, Math.floor(rank)))
    : 1;
  let map = ranks.get(caster);
  if (!map) ranks.set(caster, (map = new Map()));
  map.set(id, value);
  return value;
}

/** Separate developer-only rank choice; no changes to earned usage/selection. */
export function getPlayerSpellRank(
  id: string,
  characterId: string | null = getActiveCharacterId()
) {
  const progress = getSpellProgress(id, characterId);
  if (getDeveloperMode()) return progress.maxRank;
  if (!getDeveloperMode() || !isDeveloperSpell(id) || !characterId)
    return progress.selectedRank;
  try {
    const saved = JSON.parse(
        localStorage.getItem(
          `relics.developer-spell-ranks.${characterId}.v1`
        ) ?? "null"
      ),
      value = saved?.[id];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.max(1, Math.min(progress.maxRank, Math.floor(value)))
      : progress.selectedRank;
  } catch {
    return progress.selectedRank;
  }
}
export function selectPlayerSpellRank(
  id: string,
  rank: number,
  characterId: string | null = getActiveCharacterId()
) {
  if (!getDeveloperMode())
    return selectSpellRank(id, rank, characterId);
  if (!characterId || !Number.isFinite(rank)) return false;
  try {
    const key = `relics.developer-spell-ranks.${characterId}.v1`;
    let saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) saved = {};
    saved[id] = Math.max(
      1,
      Math.min(getSpellProgress(id, characterId).maxRank, Math.floor(rank))
    );
    localStorage.setItem(key, JSON.stringify(saved));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {
    return false;
  }
}

/** Count simulated active duration, even with no targets. No cast/echo/hit credit.
 * Batch storage to ~once/second; force flush on stop/removal/unmount. */
export function recordSpellActiveTime(
  caster: Creature,
  spellId: string,
  seconds: number,
  flush = false
) {
  if (
    !definition(spellId)?.rankProgression?.activeSecondsRequiredPerRank ||
    caster.kind !== "player"
  )
    return;
  const id = character(caster);
  if (!id) return;
  let map = activeTimePending.get(caster);
  if (!map) {
    map = new Map();
    activeTimePending.set(caster, map);
  }
  const amount = safeSeconds(map.get(spellId)) + safeSeconds(seconds);
  map.set(spellId, amount);
  if (amount <= 0 || (!flush && amount < 1 - 1e-9)) return;
  const before = getSpellProgress(spellId, id).unlockedRank,
    save = read(id),
    previous = save.spells[spellId];
  save.spells[spellId] = {
    ...previous,
    uses: safeUses(previous?.uses),
    activeSeconds: safeSeconds(previous?.activeSeconds) + amount,
  };
  if (write(id, save)) {
    map.delete(spellId);
    const after = getSpellProgress(spellId, id).unlockedRank;
    if (after > before)
      enqueueProgressionNotice({
        id: `rank:${spellId}:${after}`,
        kind: "spell-rank",
        title: `${definition(spellId)?.name ?? spellId} · Rank ${after}`,
        detail: "Active time has strengthened this spell.",
        image: `/spells/${spellId}.svg`,
      });
  }
}
