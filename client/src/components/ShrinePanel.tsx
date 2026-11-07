import type { ShrineRoomState } from "@/lib/shrineSystem";
import { describeShrineBlessings, describeShrineChallenge, describeGuardianOnlyModifiers, getShrineRarity } from "@/lib/shrineSystem";
export function ShrinePanel({state,guardians,wavesPending=false,inRange,busy,message,saveNeeded,claimWarning,onClaim,onDecline,onSave}:{state:ShrineRoomState;guardians:number;wavesPending?:boolean;inRange:boolean;busy:boolean;message:string;saveNeeded:boolean;claimWarning:string;onClaim:()=>void;onDecline:()=>void;onSave:()=>void}) {
  const guarded=wavesPending || guardians>0;
  const resolved=state.claimed || state.declined;
  const gains=state.blessings.filter(blessing=>blessing.amount>0),costs=state.blessings.filter(blessing=>blessing.amount<0);
  return <aside className={`shrine-panel ${state.definition.tier === "ascendant" ? "ascendant" : ""}`} aria-label="Shrine blessing" onMouseDown={event=>event.stopPropagation()}>
    <span className={`shrine-eyebrow shrine-rarity-${getShrineRarity(state.definition)}`}>{state.declined ? "BLESSING DECLINED" : state.claimed ? "BLESSING TAKEN" : guarded ? state.definition.tier === "ascendant" ? "ASCENDANT SHRINE" : "GUARDED SHRINE" : "SHRINE UNLOCKED"} · {getShrineRarity(state.definition).toUpperCase()} · Lv. {state.level}</span>
    <h2>{state.definition.name.replace(/^Ascendant Shrine of (?:the )?/,"")}</h2>
    {state.definition.playstyle && <p className="shrine-playstyle">{state.definition.playstyle}</p>}
    <ul>{describeShrineBlessings(gains).map(label=><li key={label}>{label}</li>)}</ul>
    {describeGuardianOnlyModifiers(state.definition,state.level).length>0 && <div className="shrine-guardian-only"><h3>Monsters only · not granted to you</h3><ul>{describeGuardianOnlyModifiers(state.definition,state.level).map(label=><li key={label}>{label}</li>)}</ul></div>}
    {costs.length>0 && <div className="shrine-tradeoffs"><h3>Trade-offs · also last this run</h3><ul>{describeShrineBlessings(costs).map(label=><li key={label}>{label}</li>)}</ul></div>}
    {!resolved && state.definition.tier === "ascendant" && <details className="shrine-challenge"><summary>Harder guardians</summary><ul>{describeShrineChallenge(state.definition,state.level).map(label=><li key={label}>{label}</li>)}</ul></details>}
    <p>{state.declined ? "You left this power behind. The exit is open." : state.claimed ? costs.length ? "Power and trade-offs are yours for this run." : "Yours for the rest of this run." : guarded ? `${guardians} blessed guardian${guardians === 1 ? "" : "s"} nearby${wavesPending?" · more waves incoming":""}` : !inRange ? "Approach the shrine to make your choice." : costs.length ? "Capacity penalties can lower current HP/mana. Claim or decline." : "Keep this blessing for the rest of the run."}</p>
    {!resolved && !guarded && inRange && <div className="shrine-choices"><button type="button" disabled={busy || !!claimWarning} onClick={onClaim}>Take blessing</button>{costs.length>0 && <button type="button" className="shrine-decline" disabled={busy} onClick={onDecline}>Decline blessing</button>}</div>}
    {claimWarning && !resolved && <p className="shrine-error" role="status">{claimWarning}</p>}
    {message && <p className="shrine-error" role="status">{message}</p>}
    {saveNeeded && <button type="button" onClick={onSave}>Retry checkpoint</button>}
  </aside>;
}
