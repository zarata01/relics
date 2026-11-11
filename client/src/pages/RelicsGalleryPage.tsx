import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import { useMemo, useState } from "react";
import { ArrowLeft, BellRing, ChevronLeft, ChevronRight, Crosshair, Droplets, Edit3, Flame, Gauge, Gem, Heart, HeartPulse, Layers3, Mountain, Percent, PersonStanding, Shield, Skull, Snowflake, Sparkles, Sword, Swords, Users, Wrench, Zap, type LucideIcon } from "lucide-react";
import { useLocation } from "wouter";
import { getDeveloperMode } from "@/lib/gameStorage";
import { PLACEHOLDER_RELICS, CURSES, RELIC_TAGS } from "@/lib/relics";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { RelicDescriptionText } from "@/components/RelicDescriptionText";
import { getRelicMaxLevel, RELIC_TIERS, type Relic } from "@/lib/relicTypes";

function tagClassName(tag: string) {
  return `relic-tag-${tag.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}`;
}

const TAG_ICONS: Partial<Record<string, LucideIcon>> = {
  physical: Mountain, fire: Flame, cold: Snowflake, lightning: Zap,
  offense: Sword, defense: Shield, health: Heart, mana: Droplets,
  speed: Gauge, control: Crosshair, resource: Sparkles, summon: Users,
  utility: Wrench, trigger: BellRing, regen: HeartPulse, flat: Sparkles,
  percent: Percent, damage: Swords, body: PersonStanding, "auto-attack": Sword,
  counter: Shield, "true-damage": Skull, stacking: Layers3,
};

function TagLabel({ tag }: { tag: string }) {
  const Icon = TAG_ICONS[tag];
  return <>{Icon && <Icon className="relic-tag-icon" size={11} strokeWidth={1.9} aria-hidden="true" />}{tag}</>;
}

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
          <span className="relic-rarity"><Gem size={10} aria-hidden="true" />{relic.tier}</span>{relic.type === "test" && <span className="relic-test-chip">TEST</span>}
        </div>
      </div>
      <p className="relic-description"><RelicDescriptionText text={relic.description} tokens={[]} /></p>
      <div className="relic-effects-list">
        <RelicStackingDisplay relic={relic}/>
        {relic.effects.map((effect, effectIndex) => (
          <div className="relic-effect-placeholder" key={`${relic.id}-effect-${effectIndex}`}>
<RelicEffectDisplay effect={effect} maxLevel={getRelicMaxLevel(relic)} />
          </div>
        ))}
      </div>
      <div className="relic-tags">{relic.tags.map((tag) => <span key={tag} className={tagClassName(tag)}><TagLabel tag={tag} /></span>)}</div>
      {developerMode && <button className="relic-edit-button" onClick={() => navigate(`/developer/relics/${encodeURIComponent(relic.id)}`)}><Edit3 size={13} /> Edit info</button>}
      {relic.type !== "curse" && <button className="relic-queue-button" aria-hidden="true" tabIndex={-1}>Queue for run</button>}
    </article>
  );
}

export default function RelicsGalleryPage({ curses = false }: { curses?: boolean }) {
  const [, navigate] = useLocation();
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [activeTiers, setActiveTiers] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const developerMode = getDeveloperMode();
  const catalog = curses ? CURSES : PLACEHOLDER_RELICS;
  const noun = curses ? "curses" : "relics";
  const tags = curses ? RELIC_TAGS.filter(tag => CURSES.some(curse => curse.tags.includes(tag))) : RELIC_TAGS;
  const visibleRelicsForMode = useMemo(() => catalog.filter((relic) =>
    (developerMode || relic.type !== "test")
    && (activeTags.includes("body") || !relic.tags.includes("body"))), [activeTags, catalog, developerMode]);
  const tiers = RELIC_TIERS.filter(tier => visibleRelicsForMode.some(relic => relic.tier === tier));
  const filteredRelics = useMemo(() => visibleRelicsForMode.filter((relic) => {
    const matchesSelectedRarity = activeTiers.length === 0 || activeTiers.includes(relic.tier);
    const matchesSelectedTags = activeTags.length === 0 || activeTags.every((tag) => relic.tags.includes(tag));
    return matchesSelectedRarity && matchesSelectedTags;
  }), [activeTags, activeTiers, visibleRelicsForMode]);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filteredRelics.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRelics = filteredRelics.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const toggleTag = (tag: string) => { setPage(0); setActiveTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]); };
  const toggleTier = (tier: string) => { setPage(0); setActiveTiers((current) => current.includes(tier) ? current.filter((item) => item !== tier) : [...current, tier]); };
  return (
    <main className={`relic-gallery-shell ${curses ? "curses-gallery" : ""}`}>
      <header className="relic-gallery-header">
        <div><p className="eyebrow">Archive / {curses ? "Curses" : "Relics"}</p><h1>{curses ? "Curses" : "Relics Gallery"}</h1><p>{curses ? "Permanent afflictions that stay until removed." : "A clear reference for what each relic does and how it grows."}</p></div>
        <button className="relic-gallery-back" onClick={() => navigate("/main")}><ArrowLeft size={15} /> Back</button>
      </header>
      {curses && <aside className="curse-rules"><strong>Bound until removed</strong><p>Flat and percentage penalties stack with useful relic bonuses. Removing a curse reverses only its own modifiers; it does not heal lost health or refill mana.</p><button className="relic-gallery-back" onClick={() => navigate("/test-area")}>Apply or remove in Test Area</button><small>Open the Curses tab, drag onto a creature, and click its owned curse icon to remove. Another copy upgrades it, up to level 5.</small></aside>}
      <section className="relic-filter-plate" aria-label={`${noun} filters`}>
        <div className="relic-filter-heading"><Gem size={15} /><span>Rarities</span><small>{filteredRelics.length} {noun}</small></div>
        <div className="relic-tag-list relic-rarity-list">
          {tiers.map((tier) => <button key={tier} className={`relic-tag-filter relic-rarity-filter relic-tier-${tier} ${activeTiers.includes(tier) ? "active" : ""}`} onClick={() => toggleTier(tier)} aria-pressed={activeTiers.includes(tier)}><Gem size={11} aria-hidden="true" />{tier}</button>)}
        </div>
        <div className="relic-filter-heading relic-tag-heading"><Layers3 size={15} /><span>Tags</span></div>
        <div className="relic-tag-list">
          {tags.map((tag) => <button key={tag} className={`relic-tag-filter ${tagClassName(tag)} ${activeTags.includes(tag) ? "active" : ""}`} onClick={() => toggleTag(tag)} aria-pressed={activeTags.includes(tag)}><TagLabel tag={tag} /></button>)}
          {(activeTags.length > 0 || activeTiers.length > 0) && <button className="relic-clear-filters" onClick={() => { setActiveTags([]); setActiveTiers([]); setPage(0); }}>Clear</button>}
        </div>
      </section>
      <section className="relic-gallery-stage" aria-label={`${noun} collection`}>
        <button className="relic-page-arrow relic-page-arrow-left" onClick={() => setPage((current) => (current - 1 + pageCount) % pageCount)} disabled={pageCount <= 1} aria-label={`Previous ${noun} page`}><ChevronLeft size={14} /></button>
        <div className="relic-grid">{visibleRelics.length > 0 ? Array.from({ length: 3 }, (_, column) => <div className="relic-gallery-column" key={column}>{visibleRelics.filter((_, index) => index % 3 === column).map((relic) => <RelicCard key={relic.id} relic={relic} developerMode={developerMode} />)}</div>) : <div className="relic-empty"><Gem size={24} /><strong>No {noun} match these filters.</strong><span>Clear a filter to restore the gallery.</span></div>}</div>
        <button className="relic-page-arrow relic-page-arrow-right" onClick={() => setPage((current) => (current + 1) % pageCount)} disabled={pageCount <= 1} aria-label={`Next ${noun} page`}><ChevronRight size={14} /></button>
      </section>
      <footer className="relic-gallery-footer"><span>Page {safePage + 1} / {pageCount}</span><span>Scroll the list to compare relics</span></footer>
    </main>
  );
}
