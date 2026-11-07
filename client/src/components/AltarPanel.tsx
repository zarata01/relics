import type { AltarOffer, AltarRoomState } from "@/lib/altarSystem";
import type { Relic } from "@/lib/relicTypes";
import { describeLootRewards } from "@/lib/sacrificeRewards";

/** Payments accumulate independently from the explicit, once-only phase claim. */
export function AltarPanel({ state, offer, catalog, inRange, busy, message, saveNeeded, onSacrifice, onSave, offeringActive, onToggleOffering }: { state:AltarRoomState; offer?:AltarOffer; catalog:readonly Relic[]; inRange:boolean; busy:boolean; message:string; saveNeeded:boolean; onSacrifice:()=>void; onSave:()=>void; offeringActive:boolean; onToggleOffering:()=>void }) {
  const health=offer?.quote.resource==="health";
  const resource = health ? "HP" : offer?.quote.resource;
  const number=(value:number)=>value.toLocaleString(undefined,{maximumFractionDigits:2});
  return <aside className="altar-panel" aria-label="Altar demand and rewards" onMouseDown={event=>event.stopPropagation()} onContextMenu={event=>event.stopPropagation()}>
    {offer ? <>
      <div className="altar-price"><span>Sacrifice · {offer.quote.percentOfMaximum}% maximum {resource}</span><strong>{number(offer.quote.amount)} {resource}</strong></div>
      {health && <div className="altar-offering-progress">
        <label>Paid {number(offer.paid)} / {number(offer.quote.amount)} HP</label>
        <progress value={offer.paid} max={offer.quote.amount} aria-label="Health offering paid" />
        <small>Offer gradually from current HP; each payment slows as you approach the 5% HP floor. Partial payments stay credited. Rewards require full payment.</small>
      </div>}
      <h3>Rewards · {health && !offer.ready ? "locked until fully paid" : "ready when paid"}</h3><ul className="altar-rewards">{describeLootRewards(offer.rewards,catalog).map((label,index)=><li key={index}>{label}</li>)}</ul>
      {inRange && <>
        {health && offer.remaining>0 && <button type="button" className="altar-pay" disabled={!offeringActive && (!offer.canContribute || busy || state.closed)} onClick={onToggleOffering}>{offeringActive ? "Stop offering HP" : "Start offering HP"}</button>}
        <button type="button" className="altar-pay" disabled={!offer.ready || busy || state.closed} onClick={onSacrifice}>{health ? "Claim phase rewards" : `Sacrifice ${number(offer.quote.amount)} ${resource}`}</button>
        {offer.waitSeconds>0 ? <small className="altar-availability">Ready in {Math.ceil(offer.waitSeconds)}s</small> : health ? !offer.canContribute && offer.remaining>0 ? <small className="altar-availability">Recover above 5% HP to continue.</small> : null : !offer.quote.affordable ? <small className="altar-availability">Need {number(offer.quote.amount+offer.quote.minimumRemaining)} {resource}</small> : null}
      </>}
    </> : <p className="altar-finished">{state.closed ? "Altar sealed" : "All offerings accepted"}</p>}
    {message && <p className="altar-message" role="status">{message}</p>}
    {saveNeeded && <button type="button" className="altar-save" onClick={onSave}>Retry checkpoint</button>}
  </aside>;
}
