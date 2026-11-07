import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { gameClock } from "@/lib/gameClock";

/** Attach once per gameplay view; non-game editors/navigation keep running. */
export function useGamePause(onPause: () => void) {
  const rootRef = useRef<HTMLElement | null>(null);
  const onPauseRef = useRef(onPause); onPauseRef.current = onPause;
  const paused = useSyncExternalStore(gameClock.subscribe, gameClock.isPaused, () => false);
  useLayoutEffect(() => {
    const update = () => {
      const stopped = gameClock.isPaused();
      if (rootRef.current) rootRef.current.inert = stopped;
      if (stopped) onPauseRef.current();
    };
    const unsubscribe = gameClock.subscribe(update);
    const release = gameClock.acquire();
    update();
    const keydown = (event: KeyboardEvent) => {
      if (event.code !== "KeyP" && event.key.toLowerCase() !== "p") return;
      if (event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false])")) return;
      event.preventDefault(); event.stopPropagation();
      gameClock.toggleManualPause();
    };
    window.addEventListener("keydown", keydown, true);
    return () => {
      window.removeEventListener("keydown", keydown, true);
      unsubscribe(); release();
      if (rootRef.current) rootRef.current.inert = false;
    };
  }, []);
  return { paused, rootRef, hidden: gameClock.isHidden(), toggle: gameClock.toggleManualPause };
}
