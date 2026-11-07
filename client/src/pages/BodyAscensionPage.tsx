import {ShardAmount} from "@/components/ShardAmount";
import { ArrowLeft, Check, ChevronRight, Droplets, Flame, LockKeyhole, Plus, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { getActiveCharacterId, getCharacters, type Character } from "@/lib/gameStorage";
import { BODY_ASCENSION_COSTS, BODY_ASCENSION_MAX_LEVEL, BODY_ASCENSION_RELICS, upgradeActiveBodyAscension } from "@/lib/bodyAscension";

type NodeLayout = { left: string; top: string; x: number; y: number; ax: number; ay: number; side: "left" | "right"; description: string };
const NODE_LAYOUTS: Record<string, NodeLayout> = {
  "body-crimson-blood": { left: "20%", top: "35%", x: 20, y: 35, ax: 46, ay: 31, side: "left", description: "Expand the vessel's capacity to sustain greater quantities of vital blood." },
  "body-blood-concentration": { left: "17%", top: "49%", x: 17, y: 49, ax: 43, ay: 38, side: "left", description: "Densify the crimson current until every vein carries more life force." },
  "body-inner-reservoir": { left: "21%", top: "64%", x: 21, y: 64, ax: 52, ay: 42, side: "left", description: "Carve a quiet chamber beneath the ribs to hold a deeper reserve of mana." },
  "body-expanded-reservoir": { left: "27%", top: "79%", x: 27, y: 79, ax: 52, ay: 49, side: "left", description: "Open additional chambers inside the core and let stored power accumulate." },
  "body-blood-regeneration": { left: "34%", top: "21%", x: 34, y: 21, ax: 46, ay: 31, side: "left", description: "Send a stronger crimson rhythm from the heart through every living channel." },
  "body-blood-circulation": { left: "34%", top: "87%", x: 34, y: 87, ax: 50, ay: 43, side: "left", description: "Teach the circulatory system to rebuild itself as it moves." },
  "body-mana-flow": { left: "66%", top: "21%", x: 66, y: 21, ax: 53, ay: 45, side: "right", description: "Route blue-violet energy through dedicated channels beneath the skin." },
  "body-mana-circulation": { left: "75%", top: "35%", x: 75, y: 35, ax: 55, ay: 51, side: "right", description: "Widen the arcane network until every channel answers the central reservoir." },
  "body-tempered-body": { left: "83%", top: "49%", x: 83, y: 49, ax: 65, ay: 35, side: "right", description: "Harden the outer vessel against forces that should have broken it." },
  "body-iron-flesh": { left: "83%", top: "64%", x: 83, y: 64, ax: 58, ay: 43, side: "right", description: "Bind muscle and bone into a frame capable of bearing tremendous force." },
  "body-vital-essence": { left: "75%", top: "79%", x: 75, y: 79, ax: 46, ay: 31, side: "right", description: "Surround the heart with a warm life-force that radiates outward." },
  "body-flesh-tempering": { left: "83%", top: "87%", x: 83, y: 87, ax: 69, ay: 32, side: "right", description: "Temper the shoulders and arms until physical force answers without hesitation." },
  "body-blood-acceleration": { left: "43%", top: "17%", x: 43, y: 17, ax: 82, ay: 56, side: "left", description: "Drive crimson impulses through the limbs with startling speed." },
  "body-swift-physique": { left: "57%", top: "17%", x: 57, y: 17, ax: 58, ay: 73, side: "right", description: "Awaken the nervous system until the body begins moving before thought." },
};

function BodySilhouette({ stage, maximum, totalLevels, levels }: { stage: number; maximum: number; totalLevels: number; levels: Record<string, number> }) {
  const progress = Math.min(1, totalLevels / (BODY_ASCENSION_RELICS.length * BODY_ASCENSION_MAX_LEVEL));
  const evolutionStyle = { "--body-progress": progress, "--evolution-scale": 1 + progress * 0.045, "--evolution-glow": `${4 + progress * 20}px`, "--evolution-saturation": 0.85 + progress * 0.9 } as CSSProperties;
  const effectStyle = (id: string) => { const level = Math.max(0, Math.min(5, Number(levels[id]) || 0)); return { opacity: level / 5, "--effect-width": `${1 + level * .55}px`, "--effect-glow": `${2 + level * 2}px` } as CSSProperties; };
  return <svg style={evolutionStyle} className={`ascension-body simple-human stage-${stage} ${progress >= 1 ? "body-maxed" : ""}`} viewBox="0 0 360 720" role="img" aria-label="Simple living human silhouette">
    <defs>
      <linearGradient id="simpleSkin" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#251821"/><stop offset=".48" stopColor="#75404b"/><stop offset="1" stopColor="#17121a"/></linearGradient>
      <radialGradient id="simpleHeart"><stop stopColor="#fff1ce"/><stop offset=".2" stopColor="#ff4e5b"/><stop offset="1" stopColor="#8d1237" stopOpacity="0"/></radialGradient>
      <radialGradient id="simpleMana"><stop stopColor="#efe6ff"/><stop offset=".2" stopColor="#8c6dff"/><stop offset="1" stopColor="#302070" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse className="ascension-aura" cx="180" cy="365" rx={108 + maximum * 5} ry={320 + maximum * 6}/>
    <g className="evolution-rings"><ellipse cx="180" cy="365" rx="120" ry="330"/><ellipse cx="180" cy="365" rx="132" ry="344"/></g>
    <g className="simple-human-form">
      <circle className="simple-head" cx="180" cy="76" r="43"/>
      <path className="simple-neck" d="M160 112v29h40v-29"/>
      <path className="simple-torso" d="M137 137c-28 10-48 31-51 64l15 190h158l15-190c-3-33-23-54-51-64-24 15-62 15-86 0Z"/>
      <path className="simple-arm" d="M99 172c-24 16-31 45-35 78L43 403c-3 20 27 25 34 6l40-149 8-70Z"/>
      <path className="simple-arm" d="M261 172c24 16 31 45 35 78l21 153c3 20-27 25-34 6l-40-149-8-70Z"/>
      <path className="simple-leg" d="M112 374l9 282c1 23 34 24 39 2l20-207 20 207c5 22 38 21 39-2l9-282Z"/>
    </g>
    <path className="simple-bone" d="M180 132v245M139 190h82M148 224l32 18 32-18M145 387l35 18 35-18M159 410l-14 225M201 410l14 225"/>
    <path className="simple-blood" d="M169 206c-29 42-25 89 11 119m11-117c25 40 21 80-11 117m-15-76c-33 5-53 29-61 68m91-68c33 5 53 29 61 68m-76 7c-33 58-42 126-35 203m35-203c33 58 42 126 35 203"/>
    <path className="simple-mana" d="M190 230c25 39 19 83-10 119m-10-115c-23 39-17 79 10 115m0 0v221m-22-301-39-92m83 92 39-92"/>

    <g className="upgrade-visual fx-blood-volume" style={effectStyle("body-crimson-blood")}><circle cx="164" cy="220" r="29"/><circle cx="164" cy="220" r="36"/></g>
    <g className="upgrade-visual fx-blood-density" style={effectStyle("body-blood-concentration")}><path d="M165 229c-40 27-58 68-57 116m74-111c34 35 48 75 42 119M155 276l-31 71m73-70 31 69"/></g>
    <g className="upgrade-visual fx-inner-reservoir" style={effectStyle("body-inner-reservoir")}><ellipse cx="188" cy="302" rx="27" ry="34"/><circle cx="188" cy="302" r="10"/></g>
    <g className="upgrade-visual fx-expanded-reservoir" style={effectStyle("body-expanded-reservoir")}><path d="m188 258 34 44-34 49-34-49Zm0 10 26 34-26 38-26-38Z"/></g>
    <g className="upgrade-visual fx-blood-regen" style={effectStyle("body-blood-regeneration")}><circle cx="149" cy="250" r="4"/><circle cx="130" cy="310" r="3"/><circle cx="213" cy="276" r="4"/><circle cx="231" cy="338" r="3"/></g>
    <g className="upgrade-visual fx-circulation" style={effectStyle("body-blood-circulation")}><ellipse cx="180" cy="352" rx="85" ry="215"/><ellipse cx="180" cy="352" rx="96" ry="246"/></g>
    <g className="upgrade-visual fx-mana-flow" style={effectStyle("body-mana-flow")}><path d="M190 232c26 52 13 98-10 136m-12-128c-20 48-10 91 12 128m0 0v174"/></g>
    <g className="upgrade-visual fx-arcane-network" style={effectStyle("body-mana-circulation")}><path d="M180 286 139 238m41 48 45-52m-45 52-52 76m52-76 54 76m-54-14-36 112m36-112 38 112"/><circle cx="139" cy="238" r="4"/><circle cx="225" cy="234" r="4"/><circle cx="128" cy="362" r="4"/><circle cx="234" cy="362" r="4"/></g>
    <g className="upgrade-visual fx-tempered" style={effectStyle("body-tempered-body")}><path d="M137 142c-29 11-46 36-47 69l17 174m116-243c29 11 46 36 47 69l-17 174M113 383l10 264m124-264-10 264"/></g>
    <g className="upgrade-visual fx-iron-flesh" style={effectStyle("body-iron-flesh")}><path d="M146 185h68m-61 33h54m-67 164 40 21 40-21M153 423l-10 198m64-198 10 198"/></g>
    <g className="upgrade-visual fx-vital-essence" style={effectStyle("body-vital-essence")}><path d="M164 172v-17m0 130v18m-49-83H96m136 0h-19m-83-54-13-13m94 94 14 14m-95-14-14 14m95-95 14-14"/></g>
    <g className="upgrade-visual fx-flesh-tempering" style={effectStyle("body-flesh-tempering")}><path d="M94 210c-16 48-19 93-20 139m192-139c16 48 19 93 20 139M87 253l25 8m161-8-25 8M80 306l25 8m175-8-25 8"/></g>
    <g className="upgrade-visual fx-blood-acceleration" style={effectStyle("body-blood-acceleration")}><path d="M61 365 35 382m31-3-29 25m262-39 26 17m-31-3 29 25"/></g>
    <g className="upgrade-visual fx-swift-physique" style={effectStyle("body-swift-physique")}><path d="M120 470 88 500m34 11-39 36m157-77 32 30m-34 11 39 36M116 592l-35 31m163-31 35 31"/></g>
    <ellipse className="heart-aura" cx="164" cy="220" rx="42" ry="46" fill="url(#simpleHeart)"/><path className="heart-core" d="M165 238c-24-17-29-35-19-45 7-7 18-4 23 4 5-8 16-11 23-4 10 10 5 28-19 45Z"/>
    <ellipse className="mana-aura" cx="188" cy="302" rx="48" ry="48" fill="url(#simpleMana)"/><path className="mana-core" d="m188 278 18 24-18 27-18-27Z"/>
    <path className="evolution-marks" d="M135 166l18 9-14 12m86-21-18 9 14 12M123 349l22 10-17 14m109-24-22 10 17 14M143 486l15 12-18 11m77-23-15 12 18 11"/>
    <g className="evolution-sparks"><circle cx="124" cy="229" r="3"/><circle cx="242" cy="271" r="3"/><circle cx="147" cy="456" r="2.5"/><circle cx="217" cy="527" r="3"/></g>
    <path className="runes" d="M145 190l12-8m57 8-12-8m-49 123-12 9m66-9 12 9"/><path className="foreign-mark" d="M205 206c15 6 17 20 7 29-8 7-6 17 6 21"/>
  </svg>;
}

function statTone(relicId: string) {
  if (/mana|reservoir/.test(relicId)) return "mana";
  if (/tempered|iron|flesh/.test(relicId)) return "physical";
  if (/vital/.test(relicId)) return "vitality";
  if (/acceleration|swift/.test(relicId)) return "speed";
  return "blood";
}

function formatStatValue(label: string, value: number) {
  const percent = label.startsWith("%") || label === "Attack Speed" || label === "Healing Power";
  return `+${value}${percent ? "%" : ""}`;
}

export default function BodyAscensionPage() {
  const [, navigate] = useLocation(); const [character, setCharacter] = useState<Character | null>(null); const [selectedId, setSelectedId] = useState("body-crimson-blood"); const [tooltipVisible, setTooltipVisible] = useState(false); const tooltipTimer = useRef<number | null>(null);
  useEffect(() => { const id = getActiveCharacterId(); setCharacter(getCharacters().find((item) => item.id === id) ?? null); return () => { if (tooltipTimer.current !== null) window.clearTimeout(tooltipTimer.current); }; }, []);
  const levels = character?.bodyAscensionLevels ?? {}; const maximum = useMemo(() => Math.max(0, ...BODY_ASCENSION_RELICS.map((r) => Number(levels[r.id]) || 0)), [levels]); const totalLevels = useMemo(() => BODY_ASCENSION_RELICS.reduce((sum, relic) => sum + (Number(levels[relic.id]) || 0), 0), [levels]); const progressRatio = totalLevels / (BODY_ASCENSION_RELICS.length * BODY_ASCENSION_MAX_LEVEL); const stage = progressRatio >= 1 ? 4 : progressRatio >= .6 ? 3 : progressRatio > 0 ? 2 : 1;
  const selected = BODY_ASCENSION_RELICS.find((r) => r.id === selectedId) ?? BODY_ASCENSION_RELICS[0]; const selectedLevel = Number(levels[selected.id]) || 0; const layout = NODE_LAYOUTS[selected.id]; const nextCost = selectedLevel < BODY_ASCENSION_MAX_LEVEL ? BODY_ASCENSION_COSTS[selectedLevel] : null; const currentValue = selectedLevel > 0 ? selected.levelValues[selectedLevel - 1] : 0; const nextValue = selectedLevel < BODY_ASCENSION_MAX_LEVEL ? selected.levelValues[selectedLevel] : currentValue; const tone = statTone(selected.id);
  const cancelTooltipHide = () => { if (tooltipTimer.current !== null) { window.clearTimeout(tooltipTimer.current); tooltipTimer.current = null; } };
  const revealUpgrade = (id: string) => { cancelTooltipHide(); setSelectedId(id); setTooltipVisible(true); };
  const hideUpgradeAfterDelay = () => { cancelTooltipHide(); tooltipTimer.current = window.setTimeout(() => { setTooltipVisible(false); tooltipTimer.current = null; }, 1000); };
  const toastOpts = { position: "top-center" as const, duration: 1400 };
  const upgrade = () => { const result = upgradeActiveBodyAscension(selected.id); if (result.ok) { setCharacter(result.character); toast.success(`${selected.upgradeName} refined`, toastOpts); } else if (result.reason === "insufficient-blood") toast.error("Not enough blood.", toastOpts); else if (result.reason === "maxed") toast("Already at max.", toastOpts); };
  return <main className="body-ritual-page"><div className="body-ritual-bg"/><header className="body-ritual-header"><button className="relic-gallery-back" onClick={() => navigate("/main")}><ArrowLeft size={15}/> Back</button><div className="body-ritual-title"><Flame size={17}/><span>BODY ASCENSION</span><small>Sarificed Vessel Refinement</small></div><div className="body-ritual-currency"><ShardAmount kind="blood" amount={character?.bloodShards ?? 0}/></div></header>
    <section className="body-ritual-stage"><div className="body-ritual-copy"><span className="eyebrow">A living refinement chamber</span><h1>Upgrades</h1><p>The blood remembers every shape it has survived.</p></div><svg className="body-tendrils" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{BODY_ASCENSION_RELICS.map((r) => { const n = NODE_LAYOUTS[r.id]; return <path key={r.id} className={r.id === selected.id ? "active" : ""} d={`M ${n.x} ${n.y + 5.5} C ${(n.x+n.ax)/2} ${n.y + 5.5}, ${(n.x+n.ax)/2} ${n.ay}, ${n.ax} ${n.ay}`}/>; })}</svg><div className="body-figure-wrap"><BodySilhouette stage={stage} maximum={maximum} totalLevels={totalLevels} levels={levels}/></div>
      {BODY_ASCENSION_RELICS.map((r) => { const n = NODE_LAYOUTS[r.id]; const level = Number(levels[r.id]) || 0; return <button key={r.id} className={`organ-node ${n.side} ${r.id === selected.id ? "selected" : ""} ${level ? "awakened" : ""}`} style={{ left: n.left, top: `calc(${n.top} + 40px)` }} onMouseEnter={() => revealUpgrade(r.id)} onMouseLeave={hideUpgradeAfterDelay} onFocus={() => revealUpgrade(r.id)} onBlur={hideUpgradeAfterDelay} onClick={() => revealUpgrade(r.id)} title={r.upgradeName}><img src={r.image} alt=""/><span>{r.upgradeName}</span><b>{level}</b></button>; })}
      {tooltipVisible && <aside className={`body-tooltip ${layout.side} stat-tone-${tone}`} onMouseEnter={cancelTooltipHide} onMouseLeave={hideUpgradeAfterDelay}><div className="tooltip-heading"><img src={selected.image} alt=""/><div><small>BODY UPGRADE</small><h2>{selected.upgradeName}</h2></div></div><p>{layout.description}</p><div className="tooltip-stat-card"><span>{selected.statLabel}</span><div className="tooltip-stat-values"><div><small>CURRENT</small><strong>{formatStatValue(selected.statLabel, currentValue)}</strong></div>{selectedLevel < BODY_ASCENSION_MAX_LEVEL && <><ChevronRight size={18}/><div className="next"><small>NEXT LEVEL</small><strong>{formatStatValue(selected.statLabel, nextValue)}</strong></div></>}</div></div><div className="tooltip-progress"><small>LEVEL {selectedLevel} / {BODY_ASCENSION_MAX_LEVEL}</small><div>{selected.levelValues.map((_, i) => <i key={i} className={i < selectedLevel ? "filled" : ""}/>)}</div></div>{nextCost ? <div className="tooltip-cost"><span>Upgrade cost</span><ShardAmount kind="blood" amount={nextCost}/></div> : <div className="tooltip-max"><Check size={14}/> Maximum level reached</div>}<button onClick={upgrade} disabled={!character || !nextCost || (character?.bloodShards ?? 0) < nextCost}>{nextCost ? <><Plus size={14}/> Upgrade</> : "Max level"}</button></aside>}<div className="ritual-omen"><Sparkles size={14}/><small>something beneath the blood is listening</small></div></section>{!character && <div className="no-body-character"><LockKeyhole size={18}/> Bind a character to begin cultivation.</div>}</main>;
}
