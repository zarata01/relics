import { useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, PackageOpen } from "lucide-react";
import {
  claimCache,
  prepareCache,
  type CacheRoomState,
} from "@/lib/cacheSystem";
import { getRoom, type Run, type RunRoom } from "@/lib/runStorage";
import { ALL_RELICS } from "@/lib/relics";
import { describeLootRewards } from "@/lib/sacrificeRewards";

export function CacheRoom({
  run,
  room,
  onComplete,
  onExit,
}: {
  run: Run;
  room: RunRoom;
  onComplete: (savedRun: Run) => void;
  onExit: () => void;
}) {
  const [state, setState] = useState<CacheRoomState | undefined>(
    room.cacheState
  );
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(false);
  const busy = useRef(false);
  const sync = (saved: Run) => setState(getRoom(saved, room.id)?.cacheState);
  const prepare = () => {
    try {
      sync(prepareCache(run, room.id));
      setError("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not save cache contents. Retry without leaving."
      );
    }
  };
  useEffect(() => {
    prepare();
  }, [run.id, room.id]);
  const open = () => {
    if (busy.current || !state) return;
    setOpened(true);
    setError("");
  };
  const leave = () => {
    if (busy.current) return;
    try {
      busy.current = true;
      onComplete(claimCache(run, room.id));
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not complete the room. Retry leaving."
      );
    } finally {
      busy.current = false;
    }
  };
  return (
    <main className={`empty-room-shell biome-${run.biome} cache-room-shell`}>
      <header className="empty-room-header">
        <button className="room-map-link" onClick={onExit}>
          <ArrowLeft size={15} /> World map
        </button>
        <span className="eyebrow">CACHE</span>
      </header>
      <section className="cache-room-content">
        <div className="cache-chest-types" aria-label="Cache chest types">
          <span>
            <i
              className="cache-chest-icon cache-chest-free"
              aria-hidden="true"
            />
            <b>Free cache</b>
          </span>
          <span>
            <i
              className="cache-chest-icon cache-chest-blood"
              aria-hidden="true"
            />
            <b>Blood cache</b>
          </span>
          <span>
            <i
              className="cache-chest-icon cache-chest-challenge"
              aria-hidden="true"
            />
            <b>Challenge cache</b>
          </span>
        </div>
        <button
          type="button"
          className={`cache-chest ${opened ? "opened" : ""}`}
          onClick={open}
          disabled={!state || opened}
          aria-label={opened ? "Opened cache" : "Open cache"}
        >
          {opened ? <PackageOpen size={76} /> : <Archive size={76} />}
        </button>
        <h1>{room.title}</h1>
        <p className="cache-room-caption">
          {opened
            ? "Cache opened — collect when leaving"
            : "A small find for the road ahead."}
        </p>
        {state && (
          <div className="cache-loot">
            <h2>{opened ? "To collect on departure" : "Inside"}</h2>
            <ul>
              {describeLootRewards(state.rewards, ALL_RELICS).map(
                (label, index) => (
                  <li key={index}>
                    {label}
                    {state.rewards[index].kind === "relic" ? " · Lv. 1" : ""}
                  </li>
                )
              )}
            </ul>
          </div>
        )}
        {error && (
          <p className="cache-error" role="alert">
            {error}
          </p>
        )}
        {!state ? (
          <button className="cache-action" onClick={prepare}>
            Retry loading cache
          </button>
        ) : !opened ? (
          <button className="cache-action" onClick={open}>
            {state.runApplied ? "Retry collecting rewards" : "Open cache"}
          </button>
        ) : (
          <button className="cache-action" onClick={leave}>
            Continue to world map
          </button>
        )}
      </section>
    </main>
  );
}
