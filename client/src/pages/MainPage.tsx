import {ShardIcon} from "@/components/ShardAmount";
// Ashen Reliquary style note: this page is the playable chamber—resource rail above, title void in the center, ritual actions below, and developer tools kept behind Settings.

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, CircleHelp, FlaskConical, Gem, Heart, Hexagon, Settings2, Shield, Sparkles, Sword, Trash2, X, WandSparkles, Skull } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  addCurrency,
  addExperience,
  Character,
  getActiveCharacterId,
  getCharacters,
  getDeveloperMode,
  setDeveloperMode,
  updateCharacter,
} from "@/lib/gameStorage";
import { getActiveRunDestination, createRun, getRuns } from "@/lib/runStorage";
import { cancelRun, settleRunOutcome } from "@/lib/runOutcome";
import { archiveAlerts, clearArchiveAlert, type ArchiveAlert } from "@/lib/archiveAlerts";
import { tone } from "@/lib/sounds/audioContext";

const unboundLedger: Character = {
  id: "unbound",
  name: "Unbound",
  portrait: "/images/backgrounds/relic_symbole.png",
  createdAt: "",
  lastPlayedAt: "",
  ability_to_see_souls_and_collect_it: false,
  soulLevel: 0,
  soulExp: 0,
  soulExpToNext: 100,
  bodyLevel: 0,
  bodyExp: 0,
  bodyExpToNext: 100,
  soulShards: 0,
  bloodShards: 0,
  relicInventory: {},
  bodyAscensionLevels: {},
  soulTreeLevels: {},
  runs: 0,
};

type RewardEvent = {
  id: number;
  label: string;
  detail: string;
  tone: "brass" | "red" | "bone";
};
const ARCHIVE_NAV = [
  ["spells", "/spells", "Spells", "spells.png"],
  ["relics", "/relics", "Relics", "relics.png"],
  ["curses", "/curses", "Curses", "curses.png"],
  ["monsters", "/monsters", "Monsters", "monsters.png"],
] as const;

function IconParticles() {
  return <span className="icon-particle-field" aria-hidden="true"><i /><i /><i /><i /><i /></span>;
}

function ProgressBar({ value, accent }: { value: number; accent: "brass" | "red" }) {
  return (
    <div className="progress-track" aria-label={`${Math.round(value)} percent complete`}>
      <span className={`progress-fill progress-${accent}`} style={{ width: `${Math.min(value, 100)}%` }} />
      <span className="progress-glint" style={{ left: `${Math.min(value, 100)}%` }} />
    </div>
  );
}

export default function MainPage() {
  const [, navigate] = useLocation();
  const [character, setCharacter] = useState<Character | null>(null);
  const [hasActiveCharacter, setHasActiveCharacter] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [developerMode, setDeveloperModeState] = useState(false);
  const [rewardEvents, setRewardEvents] = useState<RewardEvent[]>([]);
  const [alerts, setAlerts] = useState(() => archiveAlerts());

  useEffect(() => {
    const activeId = getActiveCharacterId();
    const activeCharacter = getCharacters().find((item) => item.id === activeId) ?? null;
    setCharacter(activeCharacter);
    setHasActiveCharacter(Boolean(activeCharacter));
    setDeveloperModeState(getDeveloperMode());
  }, []);

  const startingRun=useRef(false);
  const unfinishedRun=character ? getRuns().find(run=>run.characterId===character.id && run.status==="active") : undefined;
  const viewCharacter = character ?? unboundLedger;
  const soulProgress = viewCharacter.soulExpToNext > 0 ? (viewCharacter.soulExp / viewCharacter.soulExpToNext) * 100 : 0;
  const bodyProgress = viewCharacter.bodyExpToNext > 0 ? (viewCharacter.bodyExp / viewCharacter.bodyExpToNext) * 100 : 0;

  function comingSoon(label: string) {
    toast(`${label} is reserved for the next chapter.`, {
      description: "The structure is in place; its content will be added later.",
    });
  }
  function openArchive(alert: ArchiveAlert, path: string) {
    tone({ frequency: 240, endFrequency: 520, duration: 0.12, type: "triangle", volume: 0.035 });
    clearArchiveAlert(alert);
    setAlerts(archiveAlerts());
    navigate(path);
  }
  function archiveHover() { tone({ frequency: 430, endFrequency: 510, duration: 0.055, type: "sine", volume: 0.014 }); }

  function toggleDeveloperMode() {
    const nextValue = !developerMode;
    setDeveloperMode(nextValue);
    setDeveloperModeState(nextValue);
    toast(nextValue ? "Developer mode enabled." : "Developer mode disabled.", {
      description: nextValue ? "Developer rewards, free soul-tree upgrades and Relic Workshop are enabled. Test Area loads your owned soul relics." : "Developer tools are disabled. Saved soul-tree ranks are kept.",
    });
  }

  function startRun() {
    if(startingRun.current)return;
    if(!character){toast.error("Bind a character before beginning a run.");navigate("/");return;}
    const unfinished=getRuns().filter(run=>run.characterId===character.id && run.status==="active");
    if(unfinished.length && !window.confirm("Cancel your unfinished run and start a new one? Earned pending shards and EXP will be kept. Normal relics and other run-only powers will be lost. Choose Cancel to keep the saved run."))return;
    startingRun.current=true;
    try {
      // Recover earlier interrupted cash-outs first; do not overwrite paid
      // progression with the stale character object from this page's mount.
      for(const old of getRuns().filter(run=>run.characterId===character.id && run.outcome?.settlement==="pending"))settleRunOutcome(old.id);
      for(const old of unfinished)cancelRun(old);
      const fresh=getCharacters().find(item=>item.id===character.id);
      if(!fresh)throw new Error("The character is unavailable.");
      const run=createRun(fresh.id);
      const updated={...fresh,runs:fresh.runs+1,lastPlayedAt:new Date().toISOString()};
      updateCharacter(updated);setCharacter(updated);
      toast.success("A new path has been revealed.",{description:"Choose your first room from the world map."});
      navigate(`/world-map/${run.id}`);
    } catch(error) {
      setCharacter(getCharacters().find(item=>item.id===character.id)??null);
      toast.error(error instanceof Error?error.message:"Could not settle the old run or start a new one. Retry without clearing storage.");
    } finally {startingRun.current=false;}
  }

  function addReward(kind: "soulExp" | "bodyExp" | "soulShards" | "bloodShards") {
    if (!hasActiveCharacter || !character) {
      toast.error("Bind a character before using developer rewards.");
      return;
    }

    if ((kind === "soulExp" || kind === "soulShards") && !character.ability_to_see_souls_and_collect_it) { toast.error("Enable Soul sight for this character first."); return; }
    const amount = Math.floor(Math.random() * 151) + 50;
    let nextCharacter = character;
    let detail = "";
    let tone: RewardEvent["tone"] = "brass";

    if (kind === "soulExp") {
      const result = addExperience(character, "soul", amount);
      nextCharacter = result.character;
      detail = result.levelUps > 0 ? `Soul level +${result.levelUps}` : "Soul progression";
      tone = "brass";
    } else if (kind === "bodyExp") {
      const result = addExperience(character, "body", amount);
      nextCharacter = result.character;
      detail = result.levelUps > 0 ? `Body level +${result.levelUps}` : "Body progression";
      tone = "red";
    } else {
      nextCharacter = addCurrency(character, kind, amount);
      detail = kind === "soulShards" ? "Soul shards" : "Blood shards";
      tone = kind === "soulShards" ? "brass" : "red";
    }

    updateCharacter(nextCharacter);
    setCharacter(nextCharacter);
    const event = { id: Date.now() + Math.random(), label: `+${amount}`, detail, tone } satisfies RewardEvent;
    setRewardEvents((current) => [...current, event]);
    window.setTimeout(() => {
      setRewardEvents((current) => current.filter((item) => item.id !== event.id));
    }, 1800);
  }

  return (
    <main className="game-shell">
      <div className="game-backdrop" />
      <div className="game-vignette" />

      <header className="game-topbar">
        <div className="resource-rail" aria-label="Character resources">
          <div className="resource-item">
            <span className="resource-icon resource-icon-soul"><ShardIcon kind="soul"/></span>
            <span className="resource-copy"><small>Soul shards</small><strong>{viewCharacter.soulShards.toString().padStart(3, "0")}</strong></span>
          </div>
          <div className="resource-item">
            <span className="resource-icon resource-icon-blood"><ShardIcon kind="blood"/></span>
            <span className="resource-copy"><small>Blood shards</small><strong>{viewCharacter.bloodShards.toString().padStart(3, "0")}</strong></span>
          </div>
        </div>

        <button className="game-brand" onClick={() => navigate("/")} aria-label="Return to character archive">
          <img src="/images/backgrounds/relic_symbole.png" alt="" />
          <span>RELICS</span>
        </button>

        <div className="game-utilities">
          <span className="local-save"><span className="status-dot" /> {hasActiveCharacter ? "LOCAL SAVE" : "NO ACTIVE LEDGER"}</span>
          <button className="icon-button" onClick={() => setShowSettings(true)} aria-label="Open settings"><Settings2 size={18} strokeWidth={1.5} /></button>
          <button className="icon-button" onClick={() => toast("Help will be inscribed later.")} aria-label="Open help"><CircleHelp size={18} strokeWidth={1.5} /></button>
        </div>
      </header>

      <section className="game-intro" aria-labelledby="game-title">
        <img className="intro-sigil" src="/images/backgrounds/relic_symbole.png" alt="" />
        <div className="intro-kicker"><span /> {hasActiveCharacter ? "ACTIVE LEDGER" : "THRESHOLD VIEW"} <span /></div>
        <h1 id="game-title">Relics</h1>
        <p>Every descent leaves a mark.</p>
      </section>

      <section className="character-summary" aria-label="Character progression">
        <div className="summary-heading">
          <div className="summary-portrait-wrap">
            <img src={viewCharacter.portrait} alt="" className="summary-portrait" />
            <span className="portrait-ring" />
          </div>
          <div>
            <span className="eyebrow">{hasActiveCharacter ? "Bound character" : "No character selected"}</span>
            <h2>{viewCharacter.name}</h2>
          </div>
        </div>
        <div className="stat-panels">
          <div className="stat-panel">
            <div className="stat-line"><span className="stat-name"><Sparkles size={14} /> Soul level</span><strong>{viewCharacter.soulLevel.toString().padStart(2, "0")}</strong></div>
            <ProgressBar value={soulProgress} accent="brass" />
            <div className="stat-foot"><span>{viewCharacter.soulExp} / {viewCharacter.soulExpToNext} exp</span><span>{Math.round(soulProgress)}%</span></div>
          </div>
          <div className="stat-panel">
            <div className="stat-line"><span className="stat-name"><Shield size={14} /> Body level</span><strong>{viewCharacter.bodyLevel.toString().padStart(2, "0")}</strong></div>
            <ProgressBar value={bodyProgress} accent="red" />
            <div className="stat-foot"><span>{viewCharacter.bodyExp} / {viewCharacter.bodyExpToNext} exp</span><span>{Math.round(bodyProgress)}%</span></div>
          </div>
        </div>
      </section>

      <nav className="archive-icon-rail" aria-label="Archives">
        {ARCHIVE_NAV.map(([alert, path, label, image]) => <button key={alert} type="button" className={`archive-icon-button archive-icon-${alert}`} title={label} onMouseEnter={archiveHover} onFocus={archiveHover} onClick={() => openArchive(alert, path)}>
          <img src={`/images/archive-nav/${image}`} alt="" />
          <IconParticles />
          <span>{label}</span>{alerts[alert] && <b className="archive-alert-dot" aria-label={`New ${label} information`} />}
        </button>)}
      </nav>

      <section className="ritual-actions" aria-label="Game actions">
        {unfinishedRun && <button className="ritual-action" onClick={()=>navigate(getActiveRunDestination(unfinishedRun))}><span className="action-glyph"><Sword size={20}/></span><span className="action-copy"><small>Saved path</small><strong>Continue run</strong><em>{unfinishedRun.bossTransition?"Resume saved boss loot and rest":"Unfinished rooms restart from their entry checkpoint"}</em></span><ChevronRight className="action-arrow" size={20}/></button>}
        <button className="ritual-action" onClick={()=>navigate("/statistics")}><span className="action-glyph action-glyph-art action-glyph-particles action-glyph-run-history"><img src="/images/main-actions/run-history.png" alt="" /><IconParticles /></span><span className="action-copy"><small>Saved outcomes</small><strong>Run history</strong><em>Damage, healing, final stats and rewards</em></span><ChevronRight className="action-arrow" size={20}/></button>
        <button className="ritual-action ritual-action-primary" onClick={startRun}>
          <span className="action-glyph action-glyph-art action-glyph-particles action-glyph-start-run"><img src="/images/main-actions/start-run.png" alt="" /><IconParticles /></span>
          <span className="action-copy"><small>Rite I</small><strong>Start run</strong><em>Enter the unknown</em></span>
          <ChevronRight className="action-arrow" size={20} strokeWidth={1.4} />
        </button>
        <button className="ritual-action ritual-action-body" onClick={() => navigate("/body-ascension")}>
          <span className="action-glyph action-glyph-art action-glyph-particles action-glyph-body-ascension"><img src="/images/main-actions/body-ascension.png" alt="" /><IconParticles /></span>
          <span className="action-copy"><small>Rite V</small><strong>Body Ascension</strong><em>Temper the vessel with blood shards</em></span>
          <ChevronRight className="action-arrow" size={20} strokeWidth={1.4} />
        </button>
        <button className="ritual-action" onClick={() => navigate("/progression-tree")}>
          <span className="action-glyph action-glyph-art action-glyph-particles action-glyph-soul-tree"><img src="/images/main-actions/progression-tree.png" alt="" /><IconParticles /></span>
          <span className="action-copy"><small>Rite III</small><strong>Progression tree</strong><em>Shape the next descent</em></span>
          <ChevronRight className="action-arrow" size={20} strokeWidth={1.4} />
        </button>
        <button className="ritual-action ritual-action-test" onClick={() => navigate("/rooms")}>
          <span className="action-glyph"><Sparkles size={20} strokeWidth={1.4} /></span>
          <span className="action-copy"><small>Developer</small><strong>Rooms</strong><em>Inspect shrine, altar and special-room data</em></span>
          <ChevronRight className="action-arrow" size={20} strokeWidth={1.4} />
        </button>
        <button className="ritual-action ritual-action-test" onClick={() => navigate("/test-area")}>
          <span className="action-glyph"><FlaskConical size={20} strokeWidth={1.4} /></span>
          <span className="action-copy"><small>Developer</small><strong>Test area</strong><em>Inspect the current build</em></span>
          <ChevronRight className="action-arrow" size={20} strokeWidth={1.4} />
        </button>
        <button className="ritual-action ritual-action-test" onClick={() => navigate("/test-area/multi")}>
          <span className="action-glyph"><FlaskConical size={20}/></span><span className="action-copy"><small>Developer · Room 2</small><strong>Three-dummy test area</strong><em>Three simultaneous targets · 10,000 HP each</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>
        {developerMode && <button className="ritual-action ritual-action-test" onClick={() => navigate("/developer/relics")}>
          <span className="action-glyph"><Gem size={20}/></span><span className="action-copy"><small>Developer</small><strong>Relic Workshop</strong><em>Edit structured data and save server balance overrides</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>}
        {developerMode && <button className="ritual-action ritual-action-test" onClick={() => navigate("/developer/effect-creator")}>
          <span className="action-glyph"><Gem size={20}/></span><span className="action-copy"><small>Developer</small><strong>Effect Creator</strong><em>Create reusable relic-effect templates</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>}
        {developerMode && <button className="ritual-action ritual-action-test" onClick={() => { window.location.href = "/tree-planner/index.html"; }}>
          <span className="action-glyph"><Sparkles size={20}/></span><span className="action-copy"><small>Developer · Design</small><strong>Class Tree Planner</strong><em>Plan class clusters and relic ideas</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>}
        {developerMode && <button className="ritual-action ritual-action-test" onClick={() => navigate("/developer/soul-tree-creator")}>
          <span className="action-glyph"><Gem size={20}/></span><span className="action-copy"><small>Developer</small><strong>Soul Tree Creator</strong><em>Create class trees from relic effects</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>}
        {developerMode && <button className="ritual-action ritual-action-test" onClick={() => navigate("/developer/spell-creator")}>
          <span className="action-glyph"><Gem size={20}/></span><span className="action-copy"><small>Developer</small><strong>Spell Creator</strong><em>Draft spells without changing the game catalog</em></span><ChevronRight className="action-arrow" size={20}/>
        </button>}
      </section>
      <footer className="game-footer">
        <button className="return-archive" onClick={() => navigate("/")}><ArrowLeft size={15} /> Character archive</button>
        <p>{hasActiveCharacter ? "You are playing as" : "The chamber is waiting for"} <strong>{viewCharacter.name}</strong></p>
        <span className="footer-version">RELICS / LOCAL BUILD v53</span>
      </footer>

      <div className="reward-events" aria-live="polite">
        {rewardEvents.map((event) => (
          <div key={event.id} className={`reward-event reward-event-${event.tone}`}>
            <Sparkles size={14} strokeWidth={1.5} />
            <span><strong>{event.label}</strong><small>{event.detail}</small></span>
          </div>
        ))}
      </div>

      {showSettings && (
        <div className="settings-scrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setShowSettings(false)}>
          <section className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-heading">
            <div className="settings-header">
              <div>
                <span className="eyebrow">Chamber controls</span>
                <h2 id="settings-heading">Settings</h2>
              </div>
              <button className="confirm-close" onClick={() => setShowSettings(false)} aria-label="Close settings"><X size={17} /></button>
            </div>
            <div className="settings-rule" />

            <button className={`developer-toggle ${developerMode ? "is-enabled" : ""}`} onClick={toggleDeveloperMode}>
              <span className="settings-toggle-mark"><Settings2 size={16} strokeWidth={1.5} /></span>
              <span className="settings-action-copy"><strong>Developer mode</strong><small>{developerMode ? "Rewards, relic editing and free soul-tree upgrades are enabled." : "Keep development controls hidden."}</small></span>
              <span className="toggle-state">{developerMode ? "ON" : "OFF"}</span>
            </button>

            {developerMode ? (
              <div className="developer-tools">
                <button className="developer-action" onClick={()=>{setShowSettings(false);navigate("/developer/room-lab");}}><FlaskConical size={16}/><span><strong>Unique Room Lab</strong><small>Load Elite and boss unique encounters for testing.</small></span><ChevronRight size={16}/></button>
                <button className="developer-action" disabled={!character} onClick={()=>{if(!character)return;const next={...character,ability_to_see_souls_and_collect_it:!character.ability_to_see_souls_and_collect_it};updateCharacter(next);setCharacter(next);}}><ShardIcon kind="soul"/><span><strong>Soul sight · {character?.ability_to_see_souls_and_collect_it?"ON":"OFF"}</strong><small>Character permission for Soul Shards and Soul XP. Takes effect on room entry.</small></span></button>
                <div className="developer-heading"><span className="eyebrow">Developer rewards</span><span>Random amount / 50–200</span></div>
                <button className="developer-action" onClick={() => addReward("soulExp")} disabled={!hasActiveCharacter}><Sparkles size={16} /><span><strong>Add soul EXP</strong><small>Level the soul track</small></span><ChevronRight size={16} /></button>
                <button className="developer-action developer-action-red" onClick={() => addReward("bodyExp")} disabled={!hasActiveCharacter}><Shield size={16} /><span><strong>Add body EXP</strong><small>Level the body track</small></span><ChevronRight size={16} /></button>
                <button className="developer-action developer-action-red" onClick={() => addReward("bloodShards")} disabled={!hasActiveCharacter}><ShardIcon kind="blood"/><span><strong>Add blood shards</strong><small>Fill the blood reserve</small></span><ChevronRight size={16} /></button>
                <button className="developer-action" onClick={() => addReward("soulShards")} disabled={!hasActiveCharacter}><ShardIcon kind="soul"/><span><strong>Add soul shards</strong><small>Fill the soul reserve</small></span><ChevronRight size={16} /></button>
                {!hasActiveCharacter && <p className="settings-disabled-note">Bind a character before using developer rewards.</p>}
              </div>
            ) : (
              <p className="settings-note"><Trash2 size={15} /> Developer reward buttons are hidden while developer mode is off.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
