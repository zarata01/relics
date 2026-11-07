import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Edit3, Gem, Layers3 } from "lucide-react";
import { useLocation } from "wouter";
import { getDeveloperMode } from "@/lib/gameStorage";
import { PLACEHOLDER_RELICS, CURSES, RELIC_TAGS } from "@/lib/relics";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { getRelicMaxLevel, type Relic } from "@/lib/relicTypes";

function RelicCard({ relic, developerMode }: { relic: Relic; developerMode: boolean }) {
  const [, navigate] = useLocation();
  return (
    <article className={`relic-card relic-tier-${relic.tier} relic-type-${relic.type}`}>
      <div className="relic-card-topline">
        <div className="relic-image-placeholder">
          {relic.image ? <img src={relic.image} alt="" /> : <Gem size={30} strokeWidth={1.2} />}
          <span>{relic.type === "curse" ? "CURSE" : "RELIC"}</span>
        </div>
        <div className="relic-heading">
          <h2>{relic.name}</h2>
          <span className="relic-rarity">{relic.tier}</span>{relic.type === "test" && <span className="relic-test-chip">TEST</span>}
        </div>
      </div>
      <p className="relic-description">{relic.description}</p>
      <div className="relic-effects-list">
        <RelicStackingDisplay relic={relic}/>
        {relic.effects.map((effect, effectIndex) => (
          <div className="relic-effect-placeholder" key={`${relic.id}-effect-${effectIndex}`}>
<RelicEffectDisplay effect={effect} maxLevel={getRelicMaxLevel(relic)} />
          </div>
        ))}
      </div>
      <div className="relic-tags">{relic.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
      {developerMode && <button className="relic-edit-button" onClick={() => navigate(`/developer/relics/${encodeURIComponent(relic.id)}`)}><Edit3 size={13} /> Edit info</button>}
      {relic.type !== "curse" && <button className="relic-queue-button" aria-hidden="true" tabIndex={-1}>Queue for run</button>}
    </article>
  );
}

export default function RelicsGalleryPage({ curses = false }: { curses?: boolean }) {
  const [, navigate] = useLocation();
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const developerMode = getDeveloperMode();
  const catalog = curses ? CURSES : PLACEHOLDER_RELICS;
  const noun = curses ? "curses" : "relics";
  const tags = curses ? RELIC_TAGS.filter(tag => CURSES.some(curse => curse.tags.includes(tag))) : RELIC_TAGS;
  const visibleRelicsForMode = useMemo(() => activeTags.includes("body") ? catalog : catalog.filter((relic) => !relic.tags.includes("body")), [activeTags, catalog]);
  const filteredRelics = useMemo(() => activeTags.length === 0 ? visibleRelicsForMode : visibleRelicsForMode.filter((relic) => activeTags.some((tag) => relic.tags.includes(tag))), [activeTags, visibleRelicsForMode]);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filteredRelics.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRelics = filteredRelics.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const toggleTag = (tag: string) => { setPage(0); setActiveTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]); };
  return (
    <main className={`relic-gallery-shell ${curses ? "curses-gallery" : ""}`}>
      <header className="relic-gallery-header">
        <div><p className="eyebrow">Archive / {curses ? "Curses" : "Relics"}</p><h1>{curses ? "Curses" : "Relics Gallery"}</h1><p>{curses ? "Permanent afflictions that stay until removed." : "A clear reference for what each relic does and how it grows."}</p></div>
        <button className="relic-gallery-back" onClick={() => navigate("/main")}><ArrowLeft size={15} /> Back</button>
      </header>
      {curses && <aside className="curse-rules"><strong>Bound until removed</strong><p>Flat and percentage penalties stack with useful relic bonuses. Removing a curse reverses only its own modifiers; it does not heal lost health or refill mana.</p><button className="relic-gallery-back" onClick={() => navigate("/test-area")}>Apply or remove in Test Area</button><small>Open the Curses tab, drag onto a creature, and click its owned curse icon to remove. Another copy upgrades it, up to level 5.</small></aside>}
      <section className="relic-filter-plate" aria-label={`${noun} filters`}>
        <div className="relic-filter-heading"><Layers3 size={15} /><span>Tags</span><small>{filteredRelics.length} {noun}</small></div>
        <div className="relic-tag-list">
          {tags.map((tag) => <button key={tag} className={`relic-tag-filter ${activeTags.includes(tag) ? "active" : ""}`} onClick={() => toggleTag(tag)}>{tag}</button>)}
          {activeTags.length > 0 && <button className="relic-clear-filters" onClick={() => { setActiveTags([]); setPage(0); }}>Clear</button>}
        </div>
      </section>
      <section className="relic-gallery-stage" aria-label={`${noun} collection`}>
        <button className="relic-page-arrow relic-page-arrow-left" onClick={() => setPage((current) => (current - 1 + pageCount) % pageCount)} disabled={pageCount <= 1} aria-label={`Previous ${noun} page`}><ChevronLeft size={14} /></button>
        <div className="relic-grid">{visibleRelics.length > 0 ? Array.from({ length: 3 }, (_, column) => <div className="relic-gallery-column" key={column}>{visibleRelics.filter((_, index) => index % 3 === column).map((relic) => <RelicCard key={relic.id} relic={relic} developerMode={developerMode} />)}</div>) : <div className="relic-empty"><Gem size={24} /><strong>No {noun} match these tags.</strong><span>Clear a tag to restore the gallery.</span></div>}</div>
        <button className="relic-page-arrow relic-page-arrow-right" onClick={() => setPage((current) => (current + 1) % pageCount)} disabled={pageCount <= 1} aria-label={`Next ${noun} page`}><ChevronRight size={14} /></button>
      </section>
      <footer className="relic-gallery-footer"><span>Page {safePage + 1} / {pageCount}</span><span>Scroll the list to compare relics</span></footer>
    </main>
  );
}
