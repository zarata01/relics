import { consumeAutoChain } from "@/lib/autoChain";
import { gameClock } from "@/lib/gameClock";
import { getSpellScalingProfile, type SpellScalingProfile } from "@/lib/spellCategories";
import { attachOutgoingHitDamageMarks } from "@/lib/hitDamageMarks";
import type { DamageComponent, HitDamageMark } from "@/lib/hitDamageMarkTypes";
import type { CastLineage, ReturningBehavior } from "@/lib/structuredRelicTypes";
import { applySpellModifiers } from "@/lib/spellModifiers";
import type { Creature, CreatureElement } from "@/lib/creature";

export type ProjectileDamage = DamageComponent;

export type ProjectileKind = "auto-attack" | "spell";
export type ProjectileSource = "auto-attack" | "spell";

export type AutoAttackProjectile = {
  id: string;
  kind: ProjectileKind;
  attacker: Creature;
  target: Creature;
  attackerTeam: Creature["team"];
  targetTeam: Creature["team"];
  damages: ProjectileDamage[];
  totalDamage: number;
  damageClass?: "primary" | "secondary";
  /** Explicit self-directed hit, not permission to hit arbitrary allies. */
  hitPolicy?: { allowSelf?: boolean; canDodge?: boolean; canBlock?: boolean; canCounterSpell?: boolean; minimumHealthPercent?: number; casterHealthAbovePercent?: number };
  hitDamageMarks?: HitDamageMark[];
  /** Action/delivery-local MORE factor. Applied once after empowerment/marks,
   * before target damage-taken modifiers/defenses; not another increased stat. */
  moreDamageMultiplier?: number;
  /** Action-local chances: all hits of a cast inherit these without consuming live stats. */
  ailmentChanceBonus?: Record<string, number>;
  /** Cast-local Burn tuning. It applies only to Burns created by this projectile,
   * never mutating the caster's shared Fire stats or other Fire skills. */
  burnModifiers?: { increasedDamagePercent?: number; increasedDurationPercent?: number; spreadChance?: number; spreadOnApply?: boolean };
  castId?: string;
  /** The source of the original cast; echo copies preserve it. */
  spellCastOrigin?: import("@/lib/spellCastReceipt").SpellCastOrigin;
  spellRank?: number;
  spellProgram?: import("@/lib/spellPrograms").SpellProgram;
  spellLifetime?: { cancelled: boolean }; // shared by all hit/phase clones of this spell instance
  autoChain?: import("@/lib/autoChain").AutoChain;
  dotFullDamage?: number; // snapshotted full pooled DoT budget, not the killing tick
  hitCategory?: "damageOverTime"; // direct, non-projectile ailment damage
  speed: number;
  /** Authored velocity change in world units/s²; negative values decelerate. */
  acceleration?: number;
  /** Constant clockwise curve for authored spell projectiles, in degrees/s. */
  directionChangeDegreesPerSecond?: number;
  /** Gentle locked-target steering for authored projectile skills, in degrees/s. */
  turnTowardTargetDegreesPerSecond?: number;
  /** Cosmetic multiplier for dangerous, oversized projectile silhouettes. */
  projectileScale?: number;
  createdAt: number;
  destroyOnFirstHit: true;
  /** Remaining additional creatures this projectile can pass through after a landed hit. */
  piercesRemaining?: number;
  /** Chance for a primary Physical hit to consume an existing Freeze and trigger Frozen Shatter. */
  frozenShatterChance?: number;
  /** Cast-local status strength added to the caster's normal status value. */
  damageStatusEffectBonus?: Record<string, number>;
  /** Extra direct-hit damage when the target already has each named status. */
  targetStatusDamageBonus?: Record<string, number>;
  source: ProjectileSource;
  spellId?: string;
  spellName?: string;
  spellScalingProfile?: SpellScalingProfile;
  /** Authored spell identity, independent of post-modifier damage composition. */
  spellElements?: string[];
  aimPoint?: { x: number; y: number };
  homingTargetMode?: "locked" | "nearest"; // free aim is nearest; scatter never changes a real target lock
  lineage?: CastLineage;
  returnBehavior?: ReturningBehavior;
  phase?: "outward" | "returning";
  scatterOffsetDegrees?: number;
  launchOrigin?: { pointIndex: number; pointCount: number; radius: number; baseCircleCapacity: number };
  launchDelayMs?: number;
  castOrigin?: { x: number; y: number };
  delivery?: { origin?: "caster" | "aboveTarget"; height?: number; direct?: boolean; delayMs?: number; visual?: string; relicId?: string; flight?: "targeted" | "directional"; /** False snapshots the selected ground point instead of following a moving target. */ trackTarget?: boolean; /** Snapshot the target's latest position as each delayed skyfall packet actually begins. */ retargetOnLaunch?: boolean; /** Re-sample the caster's world position as each delayed directional packet begins. */ retargetOriginOnLaunch?: boolean; /** Arrive visually, then resolve only the authored area impact; never collide as a direct projectile. */ impactOnArrival?: boolean };

};

export type SpellProjectile = AutoAttackProjectile & {
  kind: "spell";
  source: "spell";
  spellId: string;
  spellName: string;
};

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `projectile-${gameClock.wallNow()}-${Math.random().toString(36).slice(2)}`;
}

export function getAutoAttackCooldownMs(attacker: Creature) {
  return 1000 / Math.max(0.01, Number(attacker.stats.attackSpeed) || 1);
}

export function buildAutoAttackDamage(attacker: Creature): ProjectileDamage[] {
  // Physical attack damage is the creature's base attack damage plus its
  // physical flat-damage bonus. Other elemental flat-damage bonuses are kept
  // as separate damage components so the hit retains its elemental identity.
  const physicalFlatDamage = Math.max(0, Number(attacker.stats.elements.physical?.flatDamage) || 0);
  const damages: ProjectileDamage[] = [
    { element: "physical", amount: Math.max(0, Number(attacker.stats.attackDamage) || 0) + physicalFlatDamage },
  ];
  for (const [element, stats] of Object.entries(attacker.stats.elements)) {
    if (element === "physical") continue;
    if (stats.flatDamage > 0) damages.push({ element, amount: stats.flatDamage });
  }
  return damages;
}

export type AutoAttackPresentation = { projectileSpeed: number; visual: string };
const autoAttackPresentation = new WeakMap<Creature, AutoAttackPresentation>();
const playerAutoAttackPresentation: AutoAttackPresentation = { projectileSpeed: 900, visual: "/projectiles/player-auto-strike.svg" };
export function bindAutoAttackPresentation(c: Creature, definition: AutoAttackPresentation | undefined) {
  if(definition && Number.isFinite(definition.projectileSpeed) && definition.projectileSpeed>0)
    autoAttackPresentation.set(c,{...definition});
}
export function createAutoAttackProjectile(attacker: Creature, target: Creature, aimPoint?: { x: number; y: number }): AutoAttackProjectile {
  const damages = buildAutoAttackDamage(attacker);
  const presentation=autoAttackPresentation.get(attacker)??(attacker.kind==="player"?playerAutoAttackPresentation:undefined);
  return attachOutgoingHitDamageMarks({
    id: makeId(), kind: "auto-attack", attacker, target, autoChain:consumeAutoChain(attacker),
    attackerTeam: attacker.team, targetTeam: target.team,
    damages, totalDamage: damages.reduce((sum, item) => sum + item.amount, 0),
    homingTargetMode: target.kind === "aim-target" ? "nearest" : "locked",
    delivery:presentation ? {visual:presentation.visual,flight:"directional"} : undefined,
    speed: presentation?.projectileSpeed ?? 900, createdAt: gameClock.wallNow(), destroyOnFirstHit: true, source: "auto-attack", aimPoint,
  });
}

export function createSpellProjectile(
  attacker: Creature,
  target: Creature,
  options: { spellId: string; spellName: string; damage: number; element: CreatureElement; speed?: number; damages?: ProjectileDamage[]; spellScalingProfile?: SpellScalingProfile; spellElements?: string[]; damageClass?: "primary" | "secondary" },
): SpellProjectile {
  const damages = options.damages ?? [{ element: options.element, amount: Math.max(0, options.damage) }];
  return attachOutgoingHitDamageMarks(applySpellModifiers({
    id: makeId(), kind: "spell", spellLifetime: { cancelled: false }, attacker, target,
    attackerTeam: attacker.team, targetTeam: target.team,
    damages, totalDamage: damages.reduce((sum, damage) => sum + damage.amount, 0),
    homingTargetMode: target.kind === "aim-target" ? "nearest" : "locked",
    speed: options.speed ?? 720, createdAt: gameClock.wallNow(), destroyOnFirstHit: true,
    damageClass: options.damageClass, source: "spell", spellId: options.spellId, spellName: options.spellName,
    spellElements: [...new Set(options.spellElements ?? [options.element, ...damages.map(d=>d.element)])],
    spellScalingProfile: options.spellScalingProfile ?? getSpellScalingProfile({type:"projectile"}),
  }));
}

export function canProjectileHit(projectile: AutoAttackProjectile, target: Creature) {
  return !projectile.spellLifetime?.cancelled && target.isAlive() && (target === projectile.attacker ? projectile.hitPolicy?.allowSelf === true : target.team !== projectile.attackerTeam);
}

/** Returns true when a landed hit consumes one of this projectile's extra pierces. */
export function consumeProjectilePierce(projectile: AutoAttackProjectile) {
  const remaining=Math.max(0,Math.floor(Number(projectile.piercesRemaining) || 0));
  if(!remaining)return false;
  projectile.piercesRemaining=remaining-1;
  return true;
}

export function projectileElementClass(projectile: AutoAttackProjectile) {
  const elements = projectile.damages.filter((item) => item.amount > 0).map((item) => item.element);
  if (elements.length > 1) return "projectile-multi";
  return `projectile-${elements[0] ?? "physical"}`;
}

export function projectileElementAsset(projectile: AutoAttackProjectile) {
  if (projectile.delivery?.visual) return projectile.delivery.visual;
  const cls = projectileElementClass(projectile);
  const element = cls.replace(/^projectile-/, "");
  return `/projectiles/${element}-projectile.svg`;
}
