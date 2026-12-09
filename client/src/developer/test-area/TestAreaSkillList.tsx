import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import spellDefinitions from "@/config/spells/index";
import { getCreatureSpellRank, setCreatureSpellRank, clearCreatureSpellRankOverrides } from "@/lib/spellRanks";
import { getSpellCooldown, type SpellId } from "@/lib/casting";
import type { Creature } from "@/lib/creature";
import { gameClock } from "@/lib/gameClock";

export const testAreaSkillIds = (Object.keys(spellDefinitions) as SpellId[]).filter((id) => id !== "elemental-hit").sort((a,b)=>Number(!!(spellDefinitions[b] as {starter?:boolean}).starter)-Number(!!(spellDefinitions[a] as {starter?:boolean}).starter));
const secondsText = (seconds: number) => `${(Math.ceil(Math.max(0, seconds) * 10) / 10).toFixed(1)}s`;

/** Cosmetic countdown only: the adapter owns cast gates and cooldown deadlines. */
export function TestAreaSkillList({ player, cooldowns, onCast }: {
  player: Creature;
  cooldowns: Record<string, number>;
  onCast: (id: SpellId) => void;
}) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = gameClock.setInterval(() => refresh((revision) => revision + 1), 100);
    return () => gameClock.clearInterval(timer);
  }, []);
  const now = gameClock.wallNow();
  const alive = player.isAlive();
  return <div id="test-player-skill-list" className="test-skill-list" role="group" aria-label="Player skills">
    <label className="test-starter-rank">Starter spell test rank
      <select aria-label="Starter spell test rank" value={getCreatureSpellRank(player,"fireball")} onChange={event=>{
        for(const id of ["fireball","arc-of-light","ice-storm"])setCreatureSpellRank(player,id,Number(event.target.value));refresh(n=>n+1);
      }}>{[1,2,3].map(rank=><option value={rank} key={rank}>Rank {rank}</option>)}</select>
    </label>
    <button type="button" onClick={()=>{clearCreatureSpellRankOverrides(player);refresh(n=>n+1);}}>Use saved spell levels</button>
    <small>Test ranks do not unlock levels. Successful casts still train this character.</small>
    {testAreaSkillIds.map((id, index) => {
      const spell = spellDefinitions[id];
      const remaining = Math.max(0, ((cooldowns[`${player.id}:${id}`] ?? 0) - now) / 1000);
      const ready = remaining === 0;
      const status = !alive ? "Defeated" : ready ? "Ready" : secondsText(remaining);
      const cooldown = secondsText(getSpellCooldown(player, id));
      const maxRank = (spell as {maxRank?:number}).maxRank ?? 1;
      return <div className="test-skill-entry" key={id}><button type="button" className={`test-skill-card ${!alive ? "is-defeated" : ready ? "is-ready" : "is-cooling"}`}
        disabled={!ready || !alive} onClick={() => onCast(id)}
        title={`${spell.description} Cooldown: ${cooldown}. ${status}.`}
        aria-label={`${spell.name}. ${!ready ? "Cooldown remaining: " : ""}${status}. ${spell.description}`}>
        <img className="test-skill-icon" src={`/spells/${id}.svg`} alt="" draggable={false} />
        <span className="test-skill-copy"><strong>{spell.name}</strong><small>{index < 5 ? `Slot ${index + 1} · ` : ""}Cooldown {cooldown}{(spell as {maxRank?:number}).maxRank ? ` · Rank ${getCreatureSpellRank(player,id)}/${maxRank}` : ""}</small></span>
        <span className="test-skill-status">{!ready && <Clock3 size={14} aria-hidden="true" />}<span>{status}</span></span>
      </button>{maxRank > 1 && <label className="test-skill-level">Test level
        <select aria-label={`${spell.name} test level`} value={getCreatureSpellRank(player,id)} onChange={event=>{setCreatureSpellRank(player,id,Number(event.target.value));refresh(n=>n+1);}}>
          {Array.from({length:maxRank},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}
        </select></label>}</div>;
    })}
  </div>;
}
