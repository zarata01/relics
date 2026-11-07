import {useRef} from "react";
import {Crown} from "lucide-react";
import {CombatDecisionDialog} from "@/components/CombatDecisionDialog";
import {RelicEffectDisplay} from "@/components/RelicEffectDisplay";
import {RelicStackingDisplay} from "@/components/RelicStackingDisplay";
import {ALL_RELICS} from "@/lib/relics";
import {getRelicMaxLevel} from "@/lib/relicTypes";
import type {MasterReward} from "@/lib/runMasterProgress";
export function MasterRewardDialog({reward,queued,rank,choose}:{reward:MasterReward;queued:number;rank:(id:string)=>number;choose:(id:string|null)=>void}){
 const readyAt=useRef(performance.now()+1000);
 const select=(id:string|null)=>{if(performance.now()>=readyAt.current)choose(id);};
 return <CombatDecisionDialog titleId="master-reward-title" className="master-reward-dialog" bufferMs={1000} onEscape={()=>select(null)}>
  <span className="combat-decision-eyebrow">Master reward · game paused</span>
  <h1 id="master-reward-title">Run level {reward.level} — choose one relic</h1>
  <p>Equips directly for this run. {queued>1?`${queued} rewards queued; each gets its own choice.`:"Or skip this reward."}</p>
  <div className="master-reward-options">{reward.options.map(id=>ALL_RELICS.find(r=>r.id===id)).filter((r):r is typeof ALL_RELICS[number]=>!!r).map(relic=>{
   const owned=rank(relic.id),max=getRelicMaxLevel(relic),next=Math.min(max,owned+1);
   const enhanced=relic.tier==="rare"||relic.tier==="epic"||relic.tier==="legendary";
   const stars=relic.tier==="epic"||relic.tier==="legendary";
   return <article key={relic.id} className={`master-reward-option relic-tier-${relic.tier}`}>
    {enhanced&&<div className="relic-reward-lights" aria-hidden="true"><i/><i/><i/></div>}
    {stars&&<div className="relic-reward-stars" aria-hidden="true"><i/><i/><i/><i/><i/></div>}
    {relic.tier==="legendary"&&<div className="relic-reward-crown" aria-hidden="true"><Crown/></div>}
    {relic.image&&<img src={relic.image} alt=""/>}<small>{relic.tier}</small><h2>{relic.name}</h2><p>{relic.description}</p>
    <RelicStackingDisplay relic={relic} level={next} inline/>
    {relic.effects.map((effect,i)=><RelicEffectDisplay key={i} effect={effect} level={next} maxLevel={max} rankMode="inline" compact/>)}
    <button type="button" disabled={owned>=max} onClick={()=>select(relic.id)}>{owned>=max?"Maximum rank":owned?`Upgrade to rank ${next}`:"Equip"}</button></article>;
  })}</div>
  {!reward.options.length&&<p>No eligible relics remain. Skip to continue.</p>}
  <div className="combat-decision-actions"><button type="button" onClick={()=>select(null)}>Skip this reward</button></div>
 </CombatDecisionDialog>;
}
