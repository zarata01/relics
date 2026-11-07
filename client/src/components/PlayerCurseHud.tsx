import {memo,useMemo,useState} from "react";
import type {Creature} from "@/lib/creature";
import type {ActiveRelicState} from "@/lib/relicEffects/runtime";
import {getRelicMaxLevel} from "@/lib/relicTypes";
import {RelicEffectDisplay} from "@/components/RelicEffectDisplay";
import {RelicStackingDisplay} from "@/components/RelicStackingDisplay";
/** Canonical equipment projection, not a second curse registry or polling loop. */
export const PlayerCurseHud=memo(function PlayerCurseHud({creature,equipment}:{creature:Creature;equipment:Record<string,ActiveRelicState>}){
 const curses=useMemo(()=>Object.values(equipment).filter(active=>active.relic.type==="curse"&&active.level>0),[equipment]);
 const [selected,setSelected]=useState<string|null>(null);
 if(!curses.length)return null;
 const detail=curses.find(active=>active.relic.id===selected);
 return <aside className="player-curse-hud" aria-label={`Player curses: ${curses.length}`}
  onMouseDown={event=>event.stopPropagation()} onPointerDown={event=>event.stopPropagation()}
  onContextMenu={event=>{event.preventDefault();event.stopPropagation();}} onDragStart={event=>event.preventDefault()}
  onMouseLeave={()=>setSelected(null)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setSelected(null);}}
  onKeyDown={event=>{if(event.key==="Escape"){setSelected(null);(event.target as HTMLElement).blur();}event.stopPropagation();}}>
  <button type="button" className="player-curse-summary" aria-label={`${curses.length} curses; hover or focus to inspect`}>
   <img src="/icons/curse-status.svg" alt="" draggable={false}/><strong>{curses.length}</strong>
  </button>
  <div className="player-curse-list" aria-label="Active curses">
   <small>Curses · {curses.length} unique</small>
   {curses.map(active=><button type="button" key={active.relic.id} className="player-curse-row" aria-pressed={selected===active.relic.id}
    onMouseEnter={()=>setSelected(active.relic.id)} onFocus={()=>setSelected(active.relic.id)} onClick={()=>setSelected(active.relic.id)}>
    <img src={active.relic.image||"/icons/curse-status.svg"} alt="" draggable={false}/><span>{active.relic.name}</span><b>Lv. {active.level}</b>
   </button>)}
   {detail&&<article className="player-curse-detail" role="tooltip" key={detail.relic.id}>
    <strong>{detail.relic.name}</strong><small>Curse · Permanent · Level {detail.level}/{getRelicMaxLevel(detail.relic)}</small>
    <p>{detail.relic.description}</p><RelicStackingDisplay relic={detail.relic} level={detail.level} creature={creature} inline/>
    {detail.relic.effects.map((effect,index)=><div key={index}><RelicEffectDisplay effect={effect} level={detail.level} maxLevel={getRelicMaxLevel(detail.relic)} rankMode="inline" compact/></div>)}
   </article>}
  </div>
 </aside>;
});
