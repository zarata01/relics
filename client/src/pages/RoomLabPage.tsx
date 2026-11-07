import uniqueRooms from "@/config/uniqueRooms.json";
import { ArrowLeft, FlaskConical, Play, RotateCcw, Skull, Sparkles } from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { selectRoomLabEncounter } from "@/lib/roomLabSelection";
import { createDeveloperUniqueRoomRun } from "@/lib/runStorage";
import { getActiveCharacterId, getCharacters } from "@/lib/gameStorage";

type Room = (typeof uniqueRooms.rooms)[number];
export default function RoomLabPage() {
  const [, navigate] = useLocation();
  const [selectedId, setSelectedId] = useState(uniqueRooms.rooms[0]?.id ?? "");
  const room = uniqueRooms.rooms.find(item => item.id === selectedId) as Room | undefined;
  const roomMechanics = (room as { mechanics?: string[] } | undefined)?.mechanics ?? [];
  const load=()=>{if(!room)return;const characterId=getActiveCharacterId() ?? getCharacters()[0]?.id;if(!characterId)return;const run=createDeveloperUniqueRoomRun(characterId,room.id);navigate(`/room/${run.id}/${run.currentRoomId}`);};
  return <main className="game-shell room-lab-page"><div className="game-backdrop"/><header className="game-topbar"><button className="return-archive" onClick={()=>navigate("/main")}><ArrowLeft size={15}/> Back</button><div className="game-brand"><FlaskConical size={18}/><span>ROOM LAB</span></div><span className="local-save">DEVELOPER ONLY</span></header>
    <section className="room-lab-heading"><span className="eyebrow">Encounter authoring</span><h1>Unique Encounter Rooms</h1><p>Select a JSON-defined encounter, inspect its authored contract, then open the existing combat sandbox to exercise player skills, AI, resets, and combat telemetry.</p></section>
    <div className="room-lab-layout"><section className="room-lab-catalog"><h2>Room catalog</h2><div className="room-lab-grid">{uniqueRooms.rooms.map(item=>{const monsters=item.waves.slice(-2).flatMap(wave=>wave.groups.flat());return <button className={`room-lab-card ${item.id===selectedId?"active":""}`} key={item.id} onClick={()=>setSelectedId(item.id)}><span>{monsters.some(monster=>monster.role==="boss")?"BOSS":"ELITE"}</span><strong>{item.title.replace(/^Trial of the /,"")}</strong><div className="room-lab-monsters">{monsters.map((monster,index)=><i key={`${monster.monsterId}-${index}`} title={`${monster.count} × ${monster.monsterId.replaceAll("-"," ")}`}><img src={`/creatures/${monster.monsterId}.svg`} alt=""/><b>×{monster.count}</b></i>)}</div></button>})}</div></section>{room&&<section className="room-lab-detail"><span className="eyebrow">{room.category ?? "unique_encounter"}</span><h2>{room.title}</h2><p>{room.description}</p><h3>Waves</h3><p>{room.waves.length} authored wave{room.waves.length===1?"":"s"} · three timed groups each</p><div className="room-lab-wave-list">{room.waves.map((wave,waveIndex)=><article key={wave.id} className="room-lab-wave"><strong>Wave {waveIndex+1} · {wave.id}</strong><div>{wave.groups.map((group,groupIndex)=><span key={groupIndex}>Part {groupIndex+1}: {group.length?group.map(monster=>`${monster.count}× ${monster.monsterId.replaceAll("-"," ")}`).join(", "):"No spawn"}</span>)}</div></article>)}</div><h3>Guaranteed rewards</h3><p>{room.guaranteedRewards?.exp ?? 0} EXP · {room.guaranteedRewards?.bloodShards ?? 0} Blood Shards · {room.guaranteedRewards?.soulShards ?? 0} Soul Shards</p><h3>Mechanics</h3><ul>{roomMechanics.map(item=><li key={item}>{item}</li>)}</ul><div className="room-lab-actions"><button onClick={load}><Play size={16}/> Load room</button><button onClick={load}><RotateCcw size={16}/> Restart room</button><button onClick={load}><Sparkles size={16}/> Test drops & rewards</button></div></section>}</div></main>;
}
