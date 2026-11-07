import { useEffect, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { ALL_RELICS } from "@/lib/relics";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { getRuns, getBiome, getActiveRunDestination, continueAfterBoss, type Run } from "@/lib/runStorage";
import { settleRoomDeparture } from "@/lib/roomDeparture";
import { getTerminalRunDestination } from "@/lib/runOutcome";
import { takeBossLoot } from "@/lib/bossTransition";

export default function BossRestPage() {
  const [, params] = useRoute("/boss-rest/:runId"), [, navigate] = useLocation();
  const [run, setRun] = useState<Run | null>(null), [error, setError] = useState("");
  const busy = useRef(false);
  function load() {
    try {
      let saved = getRuns().find(item => item.id === params?.runId);
      if (!saved) throw new Error("This saved run was not found.");
      if (saved.status !== "active") { navigate(getTerminalRunDestination(saved)); return; }
      if (saved.departure) saved = settleRoomDeparture(saved);
      if (!saved.bossTransition) { navigate(getActiveRunDestination(saved)); return; }
      setRun(saved); setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not load boss rewards."); }
  }
  useEffect(() => { load(); window.addEventListener("storage", load); return () => window.removeEventListener("storage", load); }, [params?.runId]);
  function act(dropId?: string) {
    if (!run || busy.current) return;
    busy.current = true;
    try {
      const saved = dropId ? takeBossLoot(run, dropId) : continueAfterBoss(run);
      if (!saved.bossTransition) navigate(getActiveRunDestination(saved));
      else setRun(saved);
      setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save. Retry without leaving."); }
    finally { busy.current = false; }
  }
  return <main className="run-report-shell boss-rest-shell">
    <nav className="run-report-nav"><button onClick={() => navigate("/main")}>← Chamber · keep this run saved</button></nav>
    <header className="run-result-heading"><span className="run-report-eyebrow">{run ? `${getBiome(run.biome).name} · World ${run.worldNumber}` : "Boss departure"}</span><h1>Rest beyond the chamber</h1><p>The fight is behind you. HP and mana are restored; timed combat effects have expired.</p></header>
    {error && <section className="run-result-notice warning" role="alert"><p>{error}</p><button onClick={load}>Reload saved rewards / retry settlement</button></section>}
    {run?.bossTransition && <>
      <section className="run-report-section"><h2>Boss relic drops</h2><p>Shards and EXP are already saved. Take the relics you want; anything left on the ground is lost when you continue. Choices are saved after each pickup.</p>
        {!run.bossTransition.drops.length && <p>No relics dropped.</p>}
        <ul className="boss-rest-loot">{run.bossTransition.drops.map(drop => {
          const relic = ALL_RELICS.find(item => item.id === drop.relicId);
          const current = run.playerSnapshot?.relicLevels[drop.relicId] ?? 0;
          return <li key={drop.id}><strong>{relic?.name ?? drop.relicId}</strong><span>{drop.picked ? "Collected" : current > 0 ? `Lv. ${current} → ${Math.min(relic ? getRelicMaxLevel(relic) : current, current + 1)}` : "Lv. 1"}</span><button disabled={drop.picked || !relic} onClick={() => act(drop.id)}>{drop.picked ? "Collected" : "Take relic"}</button>{!drop.picked && <small>Leave on the ground by continuing without taking it.</small>}</li>;
        })}</ul>
      </section>
      <footer className="run-results-actions"><button onClick={() => act()}>Continue to world {run.worldNumber + 1}</button></footer>
    </>}
  </main>;
}
