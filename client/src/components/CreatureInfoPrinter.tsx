import { numberText, statUnit, resistanceRuleText } from "@/lib/descriptions/formatters";
import { Shield, Heart, Droplets, Zap, Footprints, Sword, Sparkles, Gem, Flame, Snowflake, Sun, Mountain, Package } from "lucide-react";

const STAT_LABELS: Record<string, string> = {
  increasedProjectileSpellDamage:"Projectile Spell Damage",
  increasedProjectileSpellSpeed:"Projectile Spell Speed",
  projectileSpellHaste:"Projectile Spell Haste",
  reducedProjectileSpellScatter:"Reduced Projectile Scatter",
  projectiles_auto_aim:"Projectile Auto Aim",
  projectiles_auto_aim_rotating_speed:"Projectile Homing Turn Speed",
  additionalAoeSpellRadius:"Additional Area Radius",
  increasedAoeSpellRadius:"Increased Area Radius",
  increasedAoeSpellDamage:"Area Spell Damage",
  aoeSpellHaste:"Area Spell Haste",
  additionalAoeSpellHits:"Additional Area Hits",
  increasedHealingSpellEffect:"Healing Spell Effect",
  increasedShieldingSpellEffect:"Shielding Spell Effect",
  supportSpellHaste:"Healing / Shielding Spell Haste",
  increasedSupportSpellDuration:"Support Spell Duration",

  hpRegenIntervalSeconds:"HP Regen Interval",manaRegenIntervalSeconds:"Mana Regen Interval",increasedHpRegenInterval:"Increased HP Regen Interval",increasedManaRegenInterval:"Increased Mana Regen Interval",can_heal_by_spells:"Spell / External Healing",regen_when_full_health:"Regen at Full HP",regen_mana_at_full_mana:"Regen at Full Mana",
  soulShardDropChance:"Extra Soul-Shard Drop Chance", manaEfficiency:"Mana Efficiency", reducedShockEffect:"Reduced Shock Effect on You", maxHp: "Max HP", hpRegen: "HP Regen", maxMana: "Max Mana", manaRegen: "Mana Regen", attackSpeed: "Attack Speed", haste: "Haste", moveSpeed: "Move Speed", attackDamage: "Attack Damage", dodgeChance: "Dodge Chance", blockChance: "Block Chance", durability: "Durability", omnivamp: "Omnivamp", lifesteal: "Lifesteal", healingPower: "Healing Power", increasedMaxHp: "Increased Max HP", increasedMaxMana: "Increased Max Mana", increasedHpRegen: "Increased HP Regen", increasedManaRegen: "Increased Mana Regen", increasedAttackSpeed: "Increased Attack Speed", increasedMoveSpeed: "Increased Move Speed", increasedHaste: "Increased Haste", maxSpellShields: "Max Spell Shields"
};
const STAT_ICONS: Record<string, any> = { maxHp: Heart, hpRegen: Heart, maxMana: Droplets, manaRegen: Droplets, attackSpeed: Zap, haste: Sparkles, moveSpeed: Footprints, attackDamage: Sword, dodgeChance: Sparkles, blockChance: Shield, durability: Shield, omnivamp: Heart, lifesteal: Heart };
const ELEMENT_META: Record<string, { label:string; Icon:any; tone:string }> = { physical:{label:"Physical",Icon:Mountain,tone:"physical"},fire:{label:"Fire",Icon:Flame,tone:"fire"},cold:{label:"Cold",Icon:Snowflake,tone:"cold"},light:{label:"Lightning",Icon:Sun,tone:"light"} };

function formatValue(key: string, value: number) {
  if (key === "projectiles_auto_aim") return `${value > 0 ? "Enabled" : "Disabled"} (${value})`;
  if (key === "can_heal_by_spells") return `${value > 0 ? "Allowed" : "Blocked"} (${value})`;
  if (key === "regen_when_full_health" || key === "regen_mana_at_full_mana") return `${value > 0 ? "Allowed" : "Skipped"} (${value})`;
  return `${numberText(value)}${statUnit(key)}`;
}
function formatElementValue(element: string, key: string, value: number) {
  return `${numberText(value)}${statUnit(`elements.${element}.${key}`)}`;
}
function differentStats(baseStats: Record<string,number> = {}, defaults: Record<string,number> = {}) { return Object.entries(baseStats).filter(([key,value]) => Number(value) !== Number(defaults[key] ?? 0)); }

export function CreatureStatRows({ creature, defaults }: { creature:any; defaults:any }) {
  const rows = differentStats(creature.baseStats, defaults.stats);
  return <div className="creature-stat-list">{rows.length ? rows.map(([key,value]) => { const Icon = STAT_ICONS[key] ?? Sparkles; return <div className="creature-stat-row" key={key}><span><Icon size={14}/>{STAT_LABELS[key] ?? key}</span><strong>{formatValue(key, Number(value))}</strong></div>; }) : <div className="creature-empty">Uses all default base stats.</div>}</div>;
}

export function CreatureElementRows({ creature, defaults }: { creature:any; defaults:any }) {
  const entries = Object.entries(creature.elements ?? {}).map(([element, values]:any) => ({ element, values, diff: Object.entries(values).filter(([k,v]) => Number(v) !== Number((defaults.elements?.[element] ?? {})[k] ?? 0)) }));
  return <div className="creature-element-list">{entries.filter(e=>e.diff.length).map(({element,values,diff}) => { const meta=ELEMENT_META[element] ?? {label:element,Icon:Sparkles,tone:"arcane"}; const Icon=meta.Icon; return <section className={`creature-element-group element-${meta.tone}`} key={element}><h4><Icon size={15}/>{meta.label}</h4>{diff.map(([key,value]) => <div className="creature-stat-row" key={key}><span>{key.replace(/[A-Z]/g,m=>` ${m}`).replace(/^./,m=>m.toUpperCase())}</span><strong>{formatElementValue(element, key, Number(value))}</strong></div>)}</section>; })}</div>;
}

export default function CreatureInfoPrinter({ creature, defaults }: { creature:any; defaults:any }) {
  const relics = creature.relics ?? {};
  return <div className="creature-info-window">
    <div className="creature-info-section"><div className="creature-info-section-title"><Sparkles size={14}/>Custom base stats</div><CreatureStatRows creature={creature} defaults={defaults}/></div>
    <div className="creature-info-section"><div className="creature-info-section-title"><Sun size={14}/>Custom elemental stats</div><CreatureElementRows creature={creature} defaults={defaults}/><p className="creature-resistance-note">{resistanceRuleText()}</p></div>
    <div className="creature-info-section"><div className="creature-info-section-title"><Package size={14}/>Relic capacity</div><div className="creature-capacity"><strong>{relics.maxHeld ?? 0}</strong><span>maximum held</span></div><div className="creature-relic-note">{(relics.allowed ?? []).length ? `${relics.allowed.length} relics allowed` : "No relic restrictions configured"}</div></div>
  </div>;
}
