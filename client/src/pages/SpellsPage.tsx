import { SOUL_RELICS } from "@/lib/progressionTree";
import { printRelicSpell } from "@/lib/relicSpellPrinter";
import { RelicDescriptionText } from "@/components/RelicDescriptionText";
import { getSpellProgress, getPlayerSpellRank, selectPlayerSpellRank, subscribeSpellProgression } from "@/lib/spellRanks";
import { isBossExclusiveSpell } from "@/lib/bossSystem";
import { ArrowLeft, Droplets, Hourglass, Lock, Sparkles } from "lucide-react";
import { useLocation } from "wouter";
import { useEffect, useRef, useState } from "react";
import { getDeveloperMode } from "@/lib/gameStorage";
import { getMonsterSpellEntries, isDeveloperSpell, isMonsterSpell, isUniqueMonsterSpell, type MonsterSpellEntry } from "@/lib/monsterSpellCatalog";
import spellDefinitions from "@/config/spells/index";
const spellCatalog = spellDefinitions as Record<string, any>;
import { SPELL_META, formatSpellCost, formatSpellCooldown, spellEffectLines, spellRankValueLines } from "@/lib/spellPrinter";
import { DEFAULT_SPELL_ID, getMonsterSpellUnlockRequirements, getUnlockedSpellSlotCount, getSpellSlotUnlockText, isStandardPlayerSpell, SPELL_SLOT_COUNT, SPELL_COMPLEX_UNLOCK_REQUIREMENTS, SPELL_UNLOCK_REQUIREMENTS, getSpellAchievements, getSpellLoadout, getAvailablePlayerSpellIds, canPlayerEquipSpell, saveSpellLoadout } from "@/lib/spellLoadout";
import { formatAmount } from "@/lib/descriptions/formatters";

// Soul-tree skills are granted by progression, not equipped from the spell loadout.
const naturelSkills=SOUL_RELICS.flatMap(relic=>relic.effects.flatMap(effect=>effect.spell?.aura?.persistent?[{relic,spell:effect.spell}]:[]));
const spellIcon = (id: string) => `/spells/${id}.svg`;
const SLOT_KEYS = ["RMB", "1 / &", "2 / é", "3 / ”", "4 / ’"];

function SpellIcon({ id, size = 38 }: { id: string; size?: number }) {
  return <img src={spellIcon(id)} alt="" style={{ width: size, height: size, objectFit: "contain" }} draggable={false} />;
}

export default function SpellsPage() {
  const newSpellId = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("newSpell");
  const focusedSpellId = typeof window === "undefined" ? null : newSpellId ?? new URLSearchParams(window.location.search).get("focusSpell");
  const [tab, setTab] = useState<"player" | "naturel" | "monsters">(() => focusedSpellId && isMonsterSpell(focusedSpellId) ? "monsters" : "player");
  const [newSkillOpen, setNewSkillOpen] = useState(() => Boolean(newSpellId && spellCatalog[newSpellId]));
  const highlightedSpellRef = useRef<HTMLElement | null>(null);
  const [loadout, setLoadout] = useState<Array<string | null>>(() => getSpellLoadout());
  const [availableSpellIds, setAvailableSpellIds] = useState<string[]>(() => getAvailablePlayerSpellIds());
  const [developerMode, setDeveloperMode] = useState(() => getDeveloperMode());
  const [achievements, setAchievements] = useState(() => getSpellAchievements());
  const [, refreshProgress] = useState(0);
  const [placingSpell, setPlacingSpell] = useState<string | null>(null);
  // Hovered ranks preview the card without changing the character's selected rank.
  const [hoveredRanks, setHoveredRanks] = useState<Record<string, number>>({});
  useEffect(() => subscribeSpellProgression(() => refreshProgress(n=>n+1)), []);
  useEffect(() => {
    if (!focusedSpellId || !highlightedSpellRef.current) return;
    const timer = window.setTimeout(() => highlightedSpellRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    return () => window.clearTimeout(timer);
  }, [focusedSpellId, tab]);
  const unlockedSlotCount = getUnlockedSpellSlotCount();
  const playerSpells = Object.entries(spellDefinitions).filter(([id])=>id!=="dash-step"&&(developerMode||!isBossExclusiveSpell(id))&&(!isMonsterSpell(id)||isStandardPlayerSpell(id)));
  const monsterSpells = getMonsterSpellEntries().filter(entry=>(isUniqueMonsterSpell(entry.spellId)||entry.owners.length===0)&&!isStandardPlayerSpell(entry.spellId));
  const [, navigate] = useLocation();

  useEffect(() => {
    const refresh = () => {
      setLoadout(getSpellLoadout()); setAvailableSpellIds(getAvailablePlayerSpellIds());
      setAchievements(getSpellAchievements()); setDeveloperMode(getDeveloperMode()); setPlacingSpell(null);
    };
    refresh();
    window.addEventListener("relics:developer-mode-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("relics:developer-mode-changed", refresh); window.removeEventListener("storage", refresh); };
  }, []);

  function placeSpell(spellId: string, slotIndex: number) {
    if (slotIndex >= unlockedSlotCount || !canPlayerEquipSpell(spellId)) return;
    const next = [...loadout];
    next[slotIndex] = spellId; // duplicate spells are allowed
    saveSpellLoadout(next);
    setLoadout(getSpellLoadout());
    setPlacingSpell(null);
  }

  function clearSlot(slotIndex: number) {
    if (slotIndex >= unlockedSlotCount) return;
    const next = [...loadout];
    next[slotIndex] = null;
    saveSpellLoadout(next);
    setLoadout(getSpellLoadout());
  }

  function unlockText(spellId: string) {
    if((spellDefinitions as Record<string,any>)[spellId]?.access==="developer")return "Enable developer mode to equip and select test ranks";
    const req = SPELL_UNLOCK_REQUIREMENTS[spellId];
    if (req) return `${req.label} (${Math.min(Number(achievements[req.counter]) || 0, req.target)} / ${req.target})`;
    const complex = SPELL_COMPLEX_UNLOCK_REQUIREMENTS[spellId];
    if (complex) return `${complex.label} (${complex.checks.map((check) => `${Math.min(Number(achievements[check.counter]) || 0, check.target)} / ${check.target}`).join(" + ")})`;
    const kills=getMonsterSpellUnlockRequirements(spellId);
    if(kills.length)return kills.map(kill=>`Defeat ${kill.target.toLocaleString()} ${kill.name}${kill.target===1?"":"s"} (${Math.min(Number(achievements.creatureKillsAllRuns?.[kill.creatureId]??0),kill.target)} / ${kill.target})`).join(" or ");
    return spellId === DEFAULT_SPELL_ID ? "Default unlocked spell" : "Locked for a future achievement";
  }

  function renderSpellCard(id: string, spell: any, owners?: MonsterSpellEntry["owners"]) {
    const meta = SPELL_META[id] ?? SPELL_META[DEFAULT_SPELL_ID];
    const progress = getSpellProgress(id);
    const isUnlocked = availableSpellIds.includes(id);
    const rank = getPlayerSpellRank(id);
    const previewRank = hoveredRanks[id] ?? rank;
    const developerSpell = developerMode;
    const locked=!developerSpell&&!isUnlocked;
    const costs=spell.costs ?? [];
    const rankValues=spellRankValueLines(spell,{level:previewRank}).filter(line=>!line.startsWith("Cooldown (s):"));
    return <article ref={id === focusedSpellId ? highlightedSpellRef : undefined} className={`spell-card ${meta.tone} ${owners ? "monster-spell-card" : isUnlocked ? "" : "spell-locked"} ${id === focusedSpellId ? "spell-card-new" : ""}`} key={id}>
      <button className="spell-card-icon spell-drag-icon" draggable={isUnlocked} onDragStart={(event) => { event.dataTransfer.setData("text/spell-id", id); event.dataTransfer.setDragImage(event.currentTarget, 27, 27); }} disabled={!isUnlocked} title={isUnlocked ? `Drag ${spell.name}` : isMonsterSpell(id) ? unlockText(id) : isBossExclusiveSpell(id) ? "Enable developer mode to equip this monster skill" : unlockText(id)}><SpellIcon id={id} /></button>
      <div className="spell-card-main">
        <div className="spell-card-title"><div><span className="eyebrow">{spell.type}</span><h2>{spell.name}</h2></div><span className={`spell-level ${locked?"is-locked":""}`}>{locked?<Lock size={14} aria-label="Locked"/>:developerSpell?"Developer":"Unlocked"}</span></div>
        {owners && <div className="spell-owner spell-owner-few"><span>Type</span><span className="spell-owner-few-label" tabIndex={0}>Used by few monsters <span className="spell-owner-icons" role="tooltip">{owners.map(owner=><img key={owner.id} src={owner.picture??`/creatures/${owner.id}.svg`} alt={owner.name} title={owner.name}/>)}</span></span></div>}
        <p className="spell-description">{spell.description}</p>{!isUnlocked && <div className="spell-unlock-note"><Lock size={13}/><span>{isMonsterSpell(id) ? unlockText(id) : isBossExclusiveSpell(id) ? "Available to players in developer mode only." : unlockText(id)}</span></div>}
        {rankValues.length>0&&<section className="spell-rank-summary" aria-live="polite"><strong>At level {previewRank}</strong>{rankValues.map((line,i)=><span key={i}><RelicDescriptionText text={line} tokens={[]}/></span>)}</section>}
        <details className="spell-more-details"><summary>More details</summary><div className="spell-effect-list">{spellEffectLines(spell,{level:previewRank}).map((line, i) => <div key={i} className="spell-effect-line"><Sparkles size={13}/><span><RelicDescriptionText text={line} tokens={[]}/></span></div>)}</div></details>
        {progress.maxRank > 1 && <div className="spell-rank-picker" role="group" aria-label={`${spell.name} level`} onMouseLeave={()=>setHoveredRanks(ranks=>{const {[id]: _,...rest}=ranks;return rest;})}><span>Level</span>{Array.from({length:progress.maxRank},(_,i)=>{const level=i+1,available=(isUnlocked || developerSpell) && (developerSpell || level<=progress.unlockedRank);return <button type="button" key={level} aria-disabled={!available} className={`${previewRank===level?"active":""} ${available?"":"rank-locked"}`} onMouseEnter={()=>setHoveredRanks(ranks=>({...ranks,[id]:level}))} onFocus={()=>setHoveredRanks(ranks=>({...ranks,[id]:level}))} onBlur={()=>setHoveredRanks(ranks=>{const {[id]: _,...rest}=ranks;return rest;})} onClick={()=>{if(!available)return;selectPlayerSpellRank(id,level);refreshProgress(n=>n+1);}} aria-label={`${available?"Use":"Preview locked"} level ${level}`}>{level}</button>;})}</div>}
        {isUnlocked && <div className="spell-rank-controls">
          {(progress.trainable || developerSpell) && <>
          {!developerSpell && <small>{progress.required === null ? `Maximum level · ${progress.unit==="seconds"?progress.activeSeconds.toFixed(1)+" active seconds":progress.uses+" successful casts"}` : `${progress.unit==="seconds"?Math.min(progress.progress,progress.required).toFixed(1):Math.min(progress.progress,progress.required)} / ${progress.required} ${progress.unit==="seconds"?"active seconds":"casts"} to level ${progress.unlockedRank+1}`}</small>}
          {progress.trainable && progress.required !== null && <progress max={progress.required} value={Math.min(progress.progress,progress.required)} aria-label={`${spell.name} level progress`}/>}</>}
          <button type="button" onClick={()=>setPlacingSpell(placingSpell===id?null:id)}>{placingSpell===id?"Choose a slot →":"Equip in slot"}</button>
        </div>}
        <div className="spell-details"><span className="spell-mana"><Droplets size={14}/>{costs.length?costs.map((cost:any,index:number)=><span key={index} className={`spell-cost spell-cost-${cost.resource}`}>{formatAmount(cost.amount,{level:previewRank})} {cost.resource}</span>):formatSpellCost(spell.costs,{level:previewRank})}</span><span className="spell-cooldown"><Hourglass size={14}/>{formatSpellCooldown(spell.cooldown ?? 0,{level:previewRank})}</span></div>
      </div>
    </article>;
  }

  return (
    <main className="game-shell spells-page">
      <div className="game-backdrop" /><div className="game-vignette" />
      <header className="game-topbar">
        <button className="return-archive spells-back" onClick={() => navigate("/main")}><ArrowLeft size={15}/> Back</button>
        <div className="game-brand"><img src="/images/backgrounds/relic_symbole.png" alt=""/><span>SPELLS</span></div>
        <span className="local-save"><span className="status-dot"/> SPELL LIBRARY</span>
      </header>
      <section className="spells-heading"><span className="eyebrow">Arcane archive</span><h1>Spells</h1><p>Choose abilities and their earned levels. Equip in slot, then click a slot—or drag an icon. Levels train through successful casts, or active aura time for Fire Ring. {developerMode ? "Developer mode: all monster skills are available, including boss skills; test levels do not create permanent unlocks." : "Monster skills use the same cards; availability follows achievements, or developer mode for testing."}</p></section>
      <div className="spell-tabs" role="tablist" aria-label="Spell categories">
        <button className={tab === "player" ? "active" : ""} onClick={() => setTab("player")} role="tab" aria-selected={tab === "player"}>Player's Skills</button>
        <button className={tab === "naturel" ? "active" : ""} onClick={() => setTab("naturel")} role="tab" aria-selected={tab === "naturel"}>Naturel Skills</button>
        <button className={tab === "monsters" ? "active" : ""} onClick={() => setTab("monsters")} role="tab" aria-selected={tab === "monsters"}>Monsters Skills</button>
      </div>

      <div className="spells-archive-layout has-loadout">
        <section className="spell-library">
          {tab === "naturel" && naturelSkills.map(({relic,spell})=><article className="spell-card spell-fire naturel-skill-card" key={`intrinsic:${relic.id}:${spell.id}`}>
            <img src={relic.image} width={54} height={54} alt=""/><div className="spell-card-main">
              <span className="eyebrow">Progression tree · always active</span><h2>{spell.name}</h2>
              <p className="spell-description">{spell.description}</p><p className="naturel-skill-source">Granted by <strong>{relic.name}</strong> in the Fire soul tree. Its rank follows the relic and uses no loadout slot.</p>
              <div className="spell-effect-list"><div className="spell-effect-line"><Sparkles size={13}/><span><RelicDescriptionText text={printRelicSpell(spell,{rankMode:"inline",maxLevel:relic.maxLevel??5})} tokens={[]}/></span></div></div>
            </div></article>)}
          {tab === "player" ? playerSpells.map(([id, spell]) => renderSpellCard(id, spell))
            : tab === "monsters" ? monsterSpells.map(({spellId, owners}) => renderSpellCard(spellId, spellCatalog[spellId], owners.length?owners:undefined))
            : !naturelSkills.length && <p className="spell-library-empty">No progression-tree skills are available yet.</p>}
        </section>
        <aside className="spell-loadout-panel" aria-label="Next run spell loadout">
          <div className="spell-loadout-heading"><span className="eyebrow">Next run</span><strong>Ability slots</strong><small>{unlockedSlotCount} / {SPELL_SLOT_COUNT} open</small></div>
          <div className="spell-slot-list">
            {Array.from({ length: SPELL_SLOT_COUNT }, (_, index) => {
              const spellId = loadout[index];
              const spell = spellId ? (spellDefinitions as Record<string, any>)[spellId] : null;
              const open = index < unlockedSlotCount;
              return <button key={index} className={`spell-slot ${open ? "open" : "locked"}`} onClick={() => placingSpell ? placeSpell(placingSpell,index) : clearSlot(index)} onDragOver={(event) => open && event.preventDefault()} onDrop={(event) => { event.preventDefault(); placeSpell(event.dataTransfer.getData("text/spell-id"), index); }} title={open ? (placingSpell ? `Place selected spell in slot ${index+1}` : spell ? `${spell.name} · Level ${getPlayerSpellRank(spellId!)} · Click to clear` : "Empty spell slot") : getSpellSlotUnlockText(index)}>
                <span className="spell-slot-key">{SLOT_KEYS[index]}</span>{open ? (spell ? <><SpellIcon id={spellId!} size={34} /><b className="spell-slot-rank">{getPlayerSpellRank(spellId!)}</b><span className="spell-slot-tooltip">{spell.name} · Lv. {getPlayerSpellRank(spellId!)}</span></> : <><Sparkles size={18}/><span className="spell-slot-tooltip">Empty slot</span></>) : <><Lock size={18}/><span className="spell-slot-tooltip">{getSpellSlotUnlockText(index)}</span></>}
              </button>;
            })}
          </div>
        </aside>
      </div>
      {newSkillOpen && newSpellId && spellCatalog[newSpellId] && <div className="new-skill-dialog-backdrop" role="presentation" onClick={() => { setNewSkillOpen(false); window.history.replaceState(null, "", "/spells"); }}>
        <section className="new-skill-dialog" role="dialog" aria-modal="true" aria-labelledby="new-skill-title" onClick={event => event.stopPropagation()}>
          <img src={spellIcon(newSpellId)} alt="" />
          <span className="eyebrow">New skill learned</span>
          <h2 id="new-skill-title">{spellCatalog[newSpellId].name}</h2>
          <p>It has been highlighted in the spell archive.</p>
          <button type="button" onClick={() => { setNewSkillOpen(false); window.history.replaceState(null, "", "/spells"); }}>View skill</button>
        </section>
      </div>}
    </main>
  );
}
