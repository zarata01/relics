import {ShardAmount} from "@/components/ShardAmount";
// Ashen Reliquary style note: the world map is a suspended route diagram—layers climb upward, lines carry consequence, and only reachable rooms receive light.

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronUp, CircleDot, Gem, Heart, Hexagon, Lock, MapPin, Shield, Sparkles, Swords, Zap, Landmark } from "lucide-react";
import { useLocation, useRoute } from "wouter";
import { toast } from "sonner";
import { Character, getCharacters } from "@/lib/gameStorage";
import { createRun, getActiveRunDestination, getActiveRunId, getBiome, getRoomState, getRuns, enterRoom, Run, RunRoom, RoomState, ROOM_TYPE_LABELS } from "@/lib/runStorage";
import { settleRoomDeparture } from "@/lib/roomDeparture";
import { getTerminalRunDestination } from "@/lib/runOutcome";

const typeIcons = {
  encounter: Swords,
  shrine: Sparkles,
  altar: Landmark,
  cache: Gem,
  anomaly: Zap,
  elite: Swords,
  boss: Shield,
} as const;

function roomPosition(room: RunRoom, roomCount: number) {
  if (roomCount === 1) return 50;
  // Keep the outer nodes away from the edge so the larger 20-layer map
  // remains readable while still using the full board width.
  const spread = roomCount >= 4 ? 76 : 72;
  const start = (100 - spread) / 2;
  return start + (room.index / (roomCount - 1)) * spread;
}

function layerHeight(layerIndex: number, layerCount: number) {
  if (layerCount === 1) return 50;
  // More vertical separation between layers. The stage itself is tall and
  // scrollable, so 20 layers do not collapse into one dense diagram.
  const top = 3;
  const bottom = 97;
  return bottom - (layerIndex / (layerCount - 1)) * (bottom - top);
}

type RouteAnimation = { fromRoomId?: string; toRoomId: string };

function lineState(run: Run, source: RunRoom, target: RunRoom, routeAnimation?: RouteAnimation | null) {
  if (routeAnimation?.fromRoomId === source.id && routeAnimation.toRoomId === target.id) return "map-line-travel";
  if (run.selectedPath.includes(source.id) && run.selectedPath.includes(target.id)) return "map-line-selected";
  if (getRoomState(run, source) !== "locked" && getRoomState(run, target) !== "locked") return "map-line-lit";
  return "map-line-dim";
}

function ConnectionLines({ run, routeAnimation }: { run: Run; routeAnimation?: RouteAnimation | null }) {
  const firstLayer = run.layers[0];
  return (
    <svg className="map-connections" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
      {firstLayer?.rooms.map((room) => {
        const firstRoomSelected = run.selectedPath[0] === room.id;
        const travelingFromBase = !routeAnimation?.fromRoomId && routeAnimation?.toRoomId === room.id;
        const roomX = roomPosition(room, firstLayer.rooms.length) * 10;
        const roomY = layerHeight(0, run.layers.length) * 10;
        return <line key={`base-${room.id}`} className={travelingFromBase ? "map-line-travel" : firstRoomSelected ? "map-line-selected" : "map-line-dim"} pathLength="100" x1={travelingFromBase ? roomX : 500} y1={travelingFromBase ? roomY : 992} x2={travelingFromBase ? 500 : roomX} y2={travelingFromBase ? 992 : roomY} />;
      })}
      {run.layers.slice(0, -1).flatMap((layer) =>
        layer.rooms.flatMap((room) =>
          room.nextRoomIds.map((nextRoomId) => {
            const nextRoom = run.layers[layer.index + 1]?.rooms.find((candidate) => candidate.id === nextRoomId);
            if (!nextRoom) return null;
            const traveling = routeAnimation?.fromRoomId === room.id && routeAnimation.toRoomId === nextRoom.id;
            const sourceX = roomPosition(room, layer.rooms.length) * 10;
            const sourceY = layerHeight(room.layer, run.layers.length) * 10;
            const targetX = roomPosition(nextRoom, run.layers[layer.index + 1].rooms.length) * 10;
            const targetY = layerHeight(nextRoom.layer, run.layers.length) * 10;
            return (
              <line
                key={`${room.id}-${nextRoom.id}`}
                className={lineState(run, room, nextRoom, routeAnimation)}
                pathLength="100"
                x1={traveling ? targetX : sourceX}
                y1={traveling ? targetY : sourceY}
                x2={traveling ? sourceX : targetX}
                y2={traveling ? sourceY : targetY}
              />
            );
          }),
        ),
      )}
    </svg>
  );
}

function RoomNode({ run, room, onEnter, isTraveling }: { run: Run; room: RunRoom; onEnter: (room: RunRoom) => void; isTraveling: boolean }) {
  const state = getRoomState(run, room);
  const Icon = typeIcons[room.type];
  return (
    <div className="map-room-slot" style={{ left: `${roomPosition(room, run.layers[room.layer].rooms.length)}%` }}>
      <button
        className={`map-node map-node-${state} ${state === "completed" && run.selectedPath.includes(room.id) ? "map-node-completed-path" : ""}`}
        disabled={isTraveling || state === "locked" || state === "completed"}
        onClick={() => onEnter(room)}
        aria-label={`${room.title}, ${room.uniqueRoomId ? "Unique room" : ROOM_TYPE_LABELS[room.type]}`}
      >
        <span className="map-node-halo" />
        <span className="map-node-core"><Icon size={22} strokeWidth={1.25} /></span>
        <span className="map-node-copy"><strong>{room.title}</strong><small>{room.uniqueRoomId ? "Unique Room" : ROOM_TYPE_LABELS[room.type]}</small></span>
        {state === "locked" && <Lock className="map-node-lock" size={13} strokeWidth={1.5} />}
        {state === "completed" && <CircleDot className="map-node-complete" size={13} strokeWidth={1.5} />}
      </button>
    </div>
  );
}

export default function WorldMapPage() {
  const [, params] = useRoute("/world-map/:runId");
  const [, navigate] = useLocation();
  const [loadError,setLoadError]=useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [routeAnimation, setRouteAnimation] = useState<RouteAnimation | null>(null);
  const mapStageRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    const runId = params?.runId || getActiveRunId();
    const savedRun = getRuns().find((item) => item.id === runId) ?? null;
    const isDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
    let nextRun = savedRun ?? (isDemo ? createRun("demo-character") : null);
    if(nextRun && nextRun.status!=="active"){navigate(getTerminalRunDestination(nextRun));return;}
    try {
      if (nextRun?.departure) nextRun = settleRoomDeparture(nextRun);
      if (nextRun?.bossTransition) { navigate(getActiveRunDestination(nextRun)); return; }
      if (nextRun && nextRun.status !== "active") { navigate(getTerminalRunDestination(nextRun)); return; }
      setLoadError("");
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Departure could not be saved."); }
    setRun(nextRun);
    if (nextRun) setCharacter(getCharacters().find((item) => item.id === nextRun.characterId) ?? null);
  }, [params?.runId]);

  // The map is a scrollable stage. When returning from a room, always center
  // the exact layer the player reached instead of estimating its position from
  // the stage height (which was inaccurate when the viewport changed).
  useEffect(() => {
    if (!run) return;
    const frame = window.requestAnimationFrame(() => {
      const layer = layerRefs.current[run.currentLayer];
      if (!layer) return;
      layer.scrollIntoView({ behavior: run.currentLayer === 0 ? "auto" : "smooth", block: "center", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [run?.currentLayer, run?.layers.length]);

  const biome = useMemo(() => getBiome(run?.biome ?? "fire"), [run?.biome]);

  function openRoom(room: RunRoom) {
    if (!run || routeAnimation) return;
    const fromRoomId = run.selectedPath[run.selectedPath.length - 1];
    setRouteAnimation({ fromRoomId, toRoomId: room.id });
    window.setTimeout(() => {
      const nextRun = enterRoom(run, room.id);
      setRouteAnimation(null);
      if (!nextRun) {
        toast.error("That room is sealed.", { description: "Choose a room connected to your current path." });
        return;
      }
      setRun(nextRun);
      navigate(`/room/${nextRun.id}/${room.id}`);
    }, 1400);
  }

  if (!run) {
    return (
      <main className="missing-run-shell">
        <MapPin size={19} />
        <p className="eyebrow">No active route</p>
        <h1>The path has gone quiet.</h1>
        {loadError && <p role="alert">{loadError}</p>}
        <button className="bind-button" onClick={() => navigate("/main")}><ArrowLeft size={17} /> Return to chamber</button>
      </main>
    );
  }

  return (
    <main className={`world-map-shell biome-${biome.accent}`} style={{ backgroundImage: `url(${biome.background})` }}>
      <div className="world-map-vignette" />
      {loadError && <section className="run-result-notice warning" role="alert"><p>{loadError}</p><button onClick={()=>window.location.reload()}>Retry departure settlement</button></section>}
      <header className="world-map-header">
        <button className="map-back-button" onClick={() => navigate("/main")}><ArrowLeft size={15} /> Relics chamber</button>
        <div className="map-brand-lockup"><img src="/images/backgrounds/relic_symbole.png" alt="" /><span>RELICS / WORLD MAP</span></div>
        <div className="map-save-state"><span className="status-dot" /> SAVED AFTER EVERY ROOM</div>
      </header>

      <section className="world-map-intro">
        <h1>{biome.name}</h1>
        <p>{biome.atmosphere}</p>
        <div className="map-intro-meta"><span>World {run.worldNumber} · {biome.descriptor}</span><i /><span>{character?.name ?? "Unbound"} / RUN {String(character?.runs ?? 0).padStart(2, "0")}</span></div>
      </section>

      <section className="map-board-wrap" aria-label={`${biome.name} world map`}>
        <div className="map-board-heading"><span className="eyebrow">The ascent</span><span><ChevronUp size={14} /> Your path rises upward</span></div>
        <div ref={mapStageRef} className="map-stage">
          <ConnectionLines run={run} routeAnimation={routeAnimation} />
          <div className="map-start-node" aria-label="Starting point"><span className="map-start-node-core" /><span>Base</span></div>
          {run.layers.map((layer) => (
            <div
              key={layer.index}
              ref={(element) => { layerRefs.current[layer.index] = element; }}
              className="map-layer"
              style={{ top: `${layerHeight(layer.index, run.layers.length)}%` }}
            >
              {layer.rooms.map((room) => <RoomNode key={room.id} run={run} room={room} onEnter={openRoom} isTraveling={Boolean(routeAnimation)} />)}
            </div>
          ))}
        </div>
        <div className="map-board-legend">
          <span><i className="legend-dot legend-dot-available" /> Reachable</span>
          <span><i className="legend-dot legend-dot-current" /> Current room</span>
          <span><i className="legend-dot legend-dot-locked" /> Sealed by path</span>
        </div>
      </section>

      <footer className="world-map-footer">
        <p><strong>{run.completedRoomIds.length}</strong> rooms cleared <i /> <strong>{run.layers.length - run.currentLayer > 0 ? run.layers.length - run.currentLayer : 0}</strong> layers remain</p>
        <div className="map-footer-resources"><ShardAmount kind="soul" amount={character?.soulShards ?? 0}/><ShardAmount kind="blood" amount={character?.bloodShards ?? 0}/></div>
      </footer>
    </main>
  );
}
