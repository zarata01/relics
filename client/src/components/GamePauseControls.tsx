import { gameClock } from "@/lib/gameClock";
import { CombatEffectsControl } from "@/components/CombatEffectsControl";
export function GamePauseControls({ paused, hidden, toggle, showToolbar=true }: { paused: boolean; hidden: boolean; toggle: () => void; showToolbar?:boolean }) {
  if(gameClock.isInteractionPaused())return null;
  return <div className="game-pause-controls">
    <CombatEffectsControl hidden={!showToolbar}/>
    {!paused ? showToolbar && <button type="button" className="game-pause-toggle" onClick={toggle} aria-keyshortcuts="P">Pause · P</button>
      : <div className="game-pause-overlay" role="dialog" aria-modal="true" aria-labelledby="game-pause-title">
        <div className="game-pause-card">
          <h2 id="game-pause-title">Paused</h2>
          <p>Gameplay and all gameplay timers are frozen.</p>
          {hidden ? <p>Return to this tab to continue. A manual pause stays paused.</p>
            : <button type="button" onClick={toggle} autoFocus aria-keyshortcuts="P">Resume · P</button>}
        </div>
      </div>}
  </div>;
}
