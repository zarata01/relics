import {formatStatLabel} from "@/lib/descriptions/formatters";
import type {Creature} from "@/lib/creature";
import {gameClock} from "@/lib/gameClock";
import {nativeSpellAction} from "@/lib/spellActionRuntime";
import {spellStatBuffViews} from "@/lib/spellStatBuffs";
/** Passive player status icons. Existing view clocks update timers; hover/focus explains power. */
export function SpellActionHud({creature}:{creature:Creature}){
 if(!creature.isAlive())return null;
 const action=nativeSpellAction(creature),buffs=spellStatBuffViews(creature),now=gameClock.now();
 const rows=buffs.filter(b=>!b.id.startsWith("channel:")).map(b=>({id:b.id,name:b.name,icon:b.icon,
  timer:`${Math.max(0,(b.expiresAt-now)/1000).toFixed(1)}s`,power:b.grants.map(g=>`${formatStatLabel(g.stat)}: +${g.amount}`).join(" · ")}));
 if(action){const channelLeft=action.kind==="targeted"?Math.max(0,(action.startedAt+action.spec.channelMs-now)/1000):0,channeling=channelLeft>0;rows.push({id:"action",name:channeling?"Channel":action.definition.name,icon:`/spells/${action.definition.id}.svg`,
  timer:action.kind==="channel"?`${Math.max(0,(action.until-now)/1000).toFixed(1)}s`:channeling?`${channelLeft.toFixed(1)}s`:action.kind==="targeted"?"Judgment":`${action.done}/${action.count}`,
  power:action.kind==="channel"?`Healing channel · ${buffs.find(b=>b.id===action.buffId)?.grants.map(g=>`${formatStatLabel(g.stat)}: +${g.amount}`).join(" · ")??""} · Movement/attack/cast/dash/Freeze ends channel`:action.kind==="sequence"?`Effective Dodge ${action.spec.defense.dodgeChance??0}% · Block ${action.spec.defense.blockChance??0}% · Immune: ${(action.spec.defense.immuneAilments??[]).join(", ")}`:channeling?`Solar Judgment charging · movement speed reduced by ${Math.round((1-action.spec.movementSpeedMultiplier)*100)}%`:`Auto-targeted direct strikes · each target can dodge or block`});}
 if(!rows.length)return null;
 return <aside className="spell-action-hud" aria-label="Active spell buffs" onMouseDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}}>
  {rows.map(row=><span key={row.id} tabIndex={0} className="spell-action-badge" title={`${row.name} · ${row.power}`} aria-label={`${row.name}: ${row.timer}. ${row.power}`}><img src={row.icon} alt="" draggable={false}/><b>{row.timer}</b><span role="tooltip"><strong>{row.name}</strong>{row.power}</span></span>)}
 </aside>;
}
