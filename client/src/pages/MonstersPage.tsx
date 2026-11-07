import worldEncounterConfig from "@/config/worlds/worldEncounters.json";
import { RelicStackingDisplay } from "@/components/RelicStackingDisplay";
import {
  bossPassiveDefenseLines,
  BOSS_SKILL_ROLE_LABELS,
} from "@/lib/bossPrinter";
import {
  getBossProfile,
  BOSS_SPELL_GLOBAL_COOLDOWN_MS,
} from "@/lib/bossSystem";
import {
  ArrowLeft,
  Flame,
  Snowflake,
  Sun,
  Mountain,
  Shield,
  Sparkles,
  Package,
  Crown,
  Sword,
  WandSparkles,
  Lock,
  Trophy,
} from "lucide-react";
import { useLocation } from "wouter";
import creatures from "@/config/creatures.json";
import defaults from "@/config/creatures/defaults.json";
import { ALL_RELICS as relics } from "@/lib/relics";
import spellDefinitions from "@/config/spells/index";
import CreatureInfoPrinter from "@/components/CreatureInfoPrinter";
import { useState } from "react";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { RelicDescriptionText } from "@/components/RelicDescriptionText";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import {
  formatSpellCost,
  formatSpellCooldown,
  spellEffectLines,
  spellRankValueLines,
} from "@/lib/spellPrinter";
import {
  BESTIARY_MILESTONES,
  authoredWeaknesses,
  bestiaryMilestoneLabel,
  getBestiaryProgress,
} from "@/lib/bestiaryProgress";

const creatureModules = import.meta.glob("../config/creatures/*.json", {
  eager: true,
  import: "default",
}) as Record<string, any>;
const creatureData = Object.fromEntries(
  Object.entries(creatureModules)
    .filter(([path]) => !path.endsWith("/defaults.json"))
    .map(([path, value]) => [
      path.split("/").pop()!.replace(".json", ""),
      value,
    ])
);
const relicData = Object.fromEntries((relics as any[]).map(r => [r.id, r]));
const spellData = spellDefinitions as Record<string, any>;
const meta: Record<string, { label: string; Icon: any; tone: string }> = {
  fire: { label: "Fire", Icon: Flame, tone: "fire" },
  cold: { label: "Cold", Icon: Snowflake, tone: "cold" },
  light: { label: "Lightning", Icon: Sun, tone: "light" },
  physical: { label: "Physical / Earth", Icon: Mountain, tone: "physical" },
};

function rarityTone(rarity?: string) {
  return (rarity ?? "normal").toLowerCase().replace(/\s+/g, "-");
}

function roomBaseHp(c: any) {
  const hp = c?.baseStats?.maxHp;
  return typeof hp === "number"
    ? Math.max(
        1,
        Math.round(hp * worldEncounterConfig.system.encounterNativeHpMultiplier)
      )
    : "—";
}

function elementOf(c: any) {
  const boss = getBossProfile(c?.id);
  if (boss) return boss.element;
  return (
    Object.entries(c.elements ?? {}).sort(
      ([, a]: any, [, b]: any) =>
        Math.max(...Object.values(b).map(Number)) -
        Math.max(...Object.values(a).map(Number))
    )[0]?.[0] ?? "physical"
  );
}

function RelicHoverCard({ relic }: { relic: any }) {
  if (!relic) return null;
  return (
    <div className="monster-hover-card monster-relic-hover-card">
      <div className="monster-hover-title">
        <div className="monster-hover-icon">
          {relic.image ? <img src={relic.image} alt="" /> : <GemFallback />}
        </div>
        <div>
          <strong>{relic.name}</strong>
          <span>
            {relic.tier} · {relic.type}
          </span>
        </div>
      </div>
      <p>{relic.description}</p>
      <div className="monster-hover-effects">
        <RelicStackingDisplay relic={relic} />
        {(relic.effects ?? []).map((effect: any, i: number) => (
          <div className="monster-hover-effect" key={i}>
            <RelicEffectDisplay
              effect={effect}
              maxLevel={getRelicMaxLevel(relic)}
            />
          </div>
        ))}
      </div>
      <div className="monster-hover-tags">
        {(relic.tags ?? []).map((tag: string) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
    </div>
  );
}
function GemFallback() {
  return <Sparkles size={16} />;
}
function RelicIcon({ id }: { id: string }) {
  const r = relicData[id];
  if (!r || r.type === "curse" || r.type === "soul") return null;
  return (
    <div className="monster-relic-hover-wrap">
      <div className="monster-relic-icon" tabIndex={0}>
        <img src={r.image || `/relics/${id}.svg`} alt={r.name} />
      </div>
      <RelicHoverCard relic={r} />
    </div>
  );
}
function RelicIcons({ ids }: { ids: string[] }) {
  return (
    <div className="monster-relic-icons">
      {ids.map(id => (
        <RelicIcon id={id} key={id} />
      ))}
    </div>
  );
}

function SpellHoverCard({ spell }: { spell: any }) {
  if (!spell) return null;
  return (
    <div className="monster-hover-card monster-spell-hover-card">
      <div className="monster-hover-title">
        <div className="monster-spell-hover-icon">
          <img src={`/spells/${spell.id}.svg`} alt="" />
        </div>
        <div>
          <strong>{spell.name}</strong>
          <span>{spell.type} · Lv. 1</span>
        </div>
      </div>
      <p>{spell.description}</p>
      <div className="monster-hover-effects">
        {spellEffectLines(spell).map((line: string, i: number) => (
          <div className="monster-hover-effect-line" key={i}>
            <Sparkles size={12} />
            <span>
              <RelicDescriptionText text={line} tokens={[]} />
            </span>
          </div>
        ))}
      </div>
      <div className="monster-hover-spell-details">
        <span>Cost: {formatSpellCost(spell.costs)}</span>
        <span>Cooldown: {formatSpellCooldown(spell.cooldown ?? 0)}</span>
        {spellRankValueLines(spell).map((line, i) => (
          <span key={i}>Base ranks: {line}</span>
        ))}
      </div>
    </div>
  );
}
function SpellIcon({ id }: { id: string }) {
  const s = spellData[id];
  if (!s) return null;
  return (
    <div className="monster-spell-hover-wrap">
      <div className="monster-spell-icon" tabIndex={0}>
        <img src={`/spells/${id}.svg`} alt={s.name} />
      </div>
      <SpellHoverCard spell={s} />
    </div>
  );
}
function SpellIcons({ ids }: { ids: string[] }) {
  return (
    <div className="monster-spell-icons">
      {ids.map(id => (
        <SpellIcon id={id} key={id} />
      ))}
    </div>
  );
}

function SkillGroup({
  title,
  icon: Icon,
  ids,
}: {
  title: string;
  icon: any;
  ids: string[];
}) {
  return (
    <div className="monster-skill-block">
      <strong>
        <Icon size={14} />
        {title}
      </strong>
      <SpellIcons ids={ids} />
    </div>
  );
}

function BossCombatProfile({ creature }: { creature: any }) {
  const profile = getBossProfile(creature.id);
  if (!profile) return null;
  return (
    <section className="creature-boss-profile">
      <h3>Boss-room behavior</h3>
      <p>
        Approaches and aims at the player. One successful skill per{" "}
        {BOSS_SPELL_GLOBAL_COOLDOWN_MS / 1000}s window, in this priority order:
      </p>
      <ol>
        {profile.skills.map(skill => (
          <li key={skill.spellId}>
            {skill.role && (
              <strong>{BOSS_SKILL_ROLE_LABELS[skill.role]} · </strong>
            )}
            {spellData[skill.spellId]?.name ?? skill.spellId}
            {skill.healthBelowPercent !== undefined &&
              ` · below ${skill.healthBelowPercent}% HP`}
            {skill.requiresEmptyShield &&
              " · only when the universal shield is empty"}
          </li>
        ))}
      </ol>
      {profile.passiveDefense && (
        <div className="boss-passive-defense">
          <h4>Passive defense · {profile.passiveDefense.name}</h4>
          <ul>
            {bossPassiveDefenseLines(profile, creature).map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p>
            Always present in base stats; these are not extra grants. Level 0
            before relics. Room scaling and modifiers affect live values.
          </p>
        </div>
      )}
      <p>
        Rank 1 base spell values; actual mana costs, modifiers and cooldowns
        apply. This schedule is used in boss rooms, not ordinary elite
        encounters.
      </p>
    </section>
  );
}

export default function MonstersPage() {
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<any>(null);
  const [filter, setFilter] = useState("all");
  const visible = (creatures as string[]).filter(
    id => filter === "all" || elementOf(creatureData[id]) === filter
  );
  return (
    <main className="game-shell monsters-page">
      <div className="game-backdrop" />
      <div className="game-vignette" />
      <header className="game-topbar">
        <button
          className="return-archive monsters-back"
          onClick={() => navigate("/main")}
        >
          <ArrowLeft size={15} /> Back
        </button>
        <div className="game-brand">
          <img src="/images/backgrounds/relic_symbole.png" alt="" />
          <span>MONSTERS</span>
        </div>
        <span className="local-save">
          <span className="status-dot" /> CREATURE ARCHIVE
        </span>
      </header>
      <section className="monsters-heading">
        <span className="eyebrow">Bestiary archive</span>
        <h1>Monsters</h1>
        <p>
          Defeat a creature once to discover it. At 10 kills, study lore and
          weaknesses; 100 reveals skills; 500 reveals relic affinities; 1,000
          grants mastery. Developer mode reveals every entry without changing
          permanent progress.
        </p>
      </section>
      <nav className="monster-filters">
        {[
          ["all", "All", Sparkles],
          ["fire", "Fire", Flame],
          ["cold", "Cold", Snowflake],
          ["light", "Lightning", Sun],
          ["physical", "Earth", Mountain],
        ].map(([id, label, Icon]: any) => (
          <button
            key={id}
            className={filter === id ? "active" : ""}
            onClick={() => setFilter(id)}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </nav>
      <section className="monster-library">
        {visible.map(id => {
          const c = creatureData[id],
            progress = getBestiaryProgress(id);
          const e = elementOf(c);
          const m = meta[e] ?? meta.physical;
          const Icon = m.Icon;
          return (
            <button
              className={`monster-card monster-${m.tone} ${progress.discovered ? "" : "monster-locked"}`}
              key={id}
              onClick={() => progress.discovered && setSelected(c)}
            >
              <div className="monster-picture">
                {progress.discovered ? (
                  <img src={c.picture || `/creatures/${id}.svg`} alt="" />
                ) : (
                  <div className="monster-unknown">
                    <Lock size={32} />
                  </div>
                )}
                {progress.discovered && (
                  <span className="monster-element">
                    <Icon size={13} />
                    {m.label}
                  </span>
                )}
              </div>
              <div className="monster-card-body">
                <div className="monster-title">
                  <div>
                    <span className={`eyebrow monster-rarity monster-rarity-${rarityTone(c?.rarityRole)}`}>
                      {progress.discovered ? (c?.rarityRole ?? "Creature") : "Undiscovered"}
                    </span>
                    <h2>
                      {progress.discovered
                        ? (c?.name ?? id.replaceAll("-", " "))
                        : "Unknown creature"}
                    </h2>
                  </div>
                  <strong>
                    {progress.discovered
                      ? `${progress.kills.toLocaleString()} kills`
                      : "0 / 1 kill"}
                  </strong>
                </div>
                <p>
                  {progress.discovered
                    ? (c?.description ?? "Select to inspect creature data.")
                    : "Defeat this creature to add it to your bestiary."}
                </p>
                <div className="monster-mini">
                  <span>
                    <Trophy size={13} />{" "}
                    {progress.discovered
                      ? `${progress.kills.toLocaleString()} kills`
                      : "Discovery locked"}
                  </span>
                  <span>
                    <Lock size={13} />{" "}
                    {progress.mastered
                      ? "Mastered"
                      : progress.nextMilestone
                        ? `${progress.nextMilestone.toLocaleString()} next`
                        : "Complete"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>
      {selected && (
        <div
          className="creature-detail-overlay"
          onClick={() => setSelected(null)}
        >
          <article
            className="creature-detail"
            onClick={e => e.stopPropagation()}
          >
            <button
              aria-label="Close creature details"
              className="creature-detail-close"
              onClick={() => setSelected(null)}
            >
              ×
            </button>
            <div className="bestiary-progress">
              <strong>
                <Trophy size={16} />
                {getBestiaryProgress(
                  selected.id
                ).kills.toLocaleString()} kills{" "}
                {getBestiaryProgress(selected.id).mastered && "· Mastered"}
              </strong>
              {BESTIARY_MILESTONES.map(value => (
                <span
                  className={
                    getBestiaryProgress(selected.id).kills >= value
                      ? "complete"
                      : ""
                  }
                  key={value}
                >
                  {value.toLocaleString()} · {bestiaryMilestoneLabel(value)}
                </span>
              ))}
            </div>
            <div className="creature-detail-hero">
              <img
                src={selected.picture || `/creatures/${selected.id}.svg`}
                alt=""
              />
              <div>
                <span className="eyebrow">
                  {selected.rarityRole} · Level {selected.level}
                </span>
                <h2>{selected.name}</h2>
                <p>
                  {getBestiaryProgress(selected.id).studied
                    ? selected.description
                    : "Reach 10 kills to study this creature's lore and weaknesses."}
                </p>
                {getBestiaryProgress(selected.id).studied && (
                  <p className="bestiary-weaknesses">
                    <strong>Weaknesses:</strong>{" "}
                    {authoredWeaknesses(selected).join(" · ") ||
                      "No authored elemental weakness."}
                  </p>
                )}
                {selected.bossWorlds?.length > 0 && (
                  <p className="creature-boss-note">
                    World boss: {selected.bossWorlds.join(" · ")}
                  </p>
                )}
                <div className="creature-worlds">
                  {(selected.worlds ?? []).map((w: string) => (
                    <span key={w}>
                      <Crown size={11} />
                      {w}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <BossCombatProfile creature={selected} />
            <div className="creature-detail-grid">
              <div>
                <h3>Values different from default</h3>
                <CreatureInfoPrinter creature={selected} defaults={defaults} />
              </div>
              <aside>
                <h3>Relics</h3>
                {getBestiaryProgress(selected.id).relicKnowledge ? (
                  <>
                    <div className="relic-capacity-big">
                      <Package size={20} />
                      <strong>{selected.relics?.maxHeld ?? 0}</strong>
                      <span>max held</span>
                    </div>
                    <p className="detail-label">
                      Can hold · {(selected.relics?.allowed ?? []).length} types
                    </p>
                    <RelicIcons ids={selected.relics?.allowed ?? []} />
                    <p>
                      Starts with:{" "}
                      {(selected.relics?.starting ?? [])
                        .map((id: string) => relicData[id]?.name ?? id)
                        .join(", ") || "None"}
                    </p>
                    <p>
                      Room spawn: {selected.relics?.roomSpawn?.min ?? 0}–
                      {selected.relics?.roomSpawn?.max ?? 0}
                    </p>
                  </>
                ) : (
                  <p className="bestiary-gate">
                    <Lock size={14} /> Reveal relic affinities at 500 kills.
                  </p>
                )}
                <h3 className="detail-skill-title">Skills</h3>
                {getBestiaryProgress(selected.id).skillKnowledge ? (
                  <>
                    <SkillGroup
                      title="Offensive"
                      icon={Sword}
                      ids={selected.spells?.offensive ?? []}
                    />
                    <SkillGroup
                      title="Defensive"
                      icon={Shield}
                      ids={selected.spells?.defensive ?? []}
                    />
                    {(selected.spells?.special ?? []).length > 0 && (
                      <SkillGroup
                        title="Special"
                        icon={WandSparkles}
                        ids={selected.spells.special}
                      />
                    )}{" "}
                    {(selected.spells?.boss ?? []).length > 0 && (
                      <SkillGroup
                        title="Boss Skills"
                        icon={Crown}
                        ids={selected.spells.boss}
                      />
                    )}
                  </>
                ) : (
                  <p className="bestiary-gate">
                    <Lock size={14} /> Discover combat skills at 100 kills.
                  </p>
                )}
              </aside>
            </div>
          </article>
        </div>
      )}
    </main>
  );
}
