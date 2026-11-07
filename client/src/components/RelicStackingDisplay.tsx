import { gameClock } from "@/lib/gameClock";
import { formatStatLabel } from "@/lib/descriptions/formatters";
import { useEffect, useState } from "react";
import type { Creature } from "@/lib/creature";
import type { Relic } from "@/lib/relicTypes";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { getCompletedStackCount, getStackingProgress } from "@/lib/relicStacking";
import { stackRank } from "@/lib/relicStackingTypes";
import { describeStackTrack } from "@/lib/relicStackingPrinter";
import { RelicDescriptionText } from "@/components/RelicDescriptionText";
/** Uses existing effect styling; progress stays in owned tooltips, not a combat banner. */
export function RelicStackingDisplay({ relic, level, creature, omitCaps = false }: { relic: Relic; level?: number; creature?: Creature; inline?: boolean; omitCaps?: boolean }) {
 const [, refresh] = useState(0);
 useEffect(()=>{if(!creature || !relic.stacking?.length)return;const timer=gameClock.setInterval(()=>{if(!document.hidden)refresh(n=>n+1);},250);return()=>gameClock.clearInterval(timer);},[creature,relic]);
 const progress = creature ? getStackingProgress(creature,relic.id) : [];
 return <>{(relic.stacking ?? []).map(track=>{
   const model = describeStackTrack(track,{level,maxLevel:getRelicMaxLevel(relic),rankMode:creature ? "selected" : "inline"});
   const playerLines = model.lines.filter(line => !/^(Progress restarts|Unfinished progress|Objective progress resets|Objective-progress threshold:|Completed stacks persist|Gain .*Stable stack ID)/.test(line));
   const technicalLines = model.lines.filter(line => !playerLines.includes(line));
   const live = progress.find(p=>p.track.stackNameOrID===track.stackNameOrID), state = live?.state, rank = live?.level ?? level ?? 1;
   const maximum = track.stackRewardMode === "once" ? 1 : stackRank(track.maxRewards,rank);
   const text = (line:string)=><RelicDescriptionText text={line} tokens={model.rankValues}/>;
   return <div className="relic-effect-display" key={track.stackNameOrID}><span className="relic-effect-icon" aria-hidden="true">↗</span><div className="relic-effect-copy">
     <strong>{track.name ?? track.stackNameOrID}</strong>
     {state && <span role="status">Progress: {Number(state.currentStacks.toFixed(2))}/{stackRank(track.stacksNeedForObjectiv,rank)} · Charges: {state.completedStacks}/{track.completedStack ? stackRank(track.completedStack.maxStacks,rank) : maximum}</span>}
     {live && live.derivedGrants.some(g=>g.amount!==0) && <small>Current bonus: {live.derivedGrants.filter(g=>g.amount!==0).map(g=>`${g.amount>=0?"+":""}${g.amount} ${formatStatLabel(g.stat)}`).join(" · ")}</small>}
     {state && state.grants.some(g=>g.amount!==0) && <small>Current bonus: {state.grants.filter(g=>g.amount!==0).map(g=>`${g.amount>=0?"+":""}${g.amount} ${formatStatLabel(g.stat)}`).join(" · ")}</small>}
     {playerLines.filter(line=>!omitCaps || !line.startsWith("Limit:")).map((line,i)=><span key={i}>{text(i===0 ? `Build: ${line}` : line.startsWith("Gain ") || line.startsWith("Per objective") || line.startsWith("Per active") ? `Gain: ${line}` : line)}</span>)}
     <details className="relic-description-details"><summary>Technical details</summary><ul>{[...technicalLines,...model.details].filter(line=>line.trim()).map((line,i)=><li key={i}>{text(line)}</li>)}</ul></details>
   </div></div>;
 })}</>;
}

/** Gallery footer keeps the player reading order: objective → effect → maximum. */
export function RelicStackCapsDisplay({relic}:{relic:Relic}) {
 return <>{(relic.stacking ?? []).filter(t=>t.enabled && t.objective && t.completedStack).map(track=>{
  const model=describeStackTrack(track,{maxLevel:getRelicMaxLevel(relic),rankMode:"inline"});
  return <small key={track.stackNameOrID} className="relic-stack-maximum">{model.lines.filter(line=>line.startsWith("Maximum contribution:")).map((line,i)=><RelicDescriptionText key={i} text={line} tokens={model.rankValues}/>)}</small>;
 })}</>;
}
