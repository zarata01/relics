import type { SpellScalingProfile } from "@/lib/spellCategories";
import type { SpellLaunchPattern, SpellProjectileSpread } from "@/lib/relicSpellTypes";
import type { Creature } from "@/lib/creature";
import { getSpellLevelValue } from "@/lib/spellSystem";
import { createSpellProjectile, type ProjectileDamage, type SpellProjectile } from "@/lib/autoAttackProjectile";
export function getSpellProjectileCount(caster: Creature, baseValues: number[] = [1], level = 1) {
  const base = getSpellLevelValue(baseValues, level);
  const additional = Number(caster.stats.additionalSpellProjectiles) || 0;
  const increased = Number(caster.stats.increasedSpellProjectiles) || 0;
  const count = (base + additional) * Math.max(0, 1 + increased / 100);
  return Number.isFinite(count) ? Math.max(1, Math.floor(count)) : Math.max(1, Math.floor(base));
}
export function resolveSpellScatterCone(caster: Creature, baseDegrees = 0) {
  const base = Number.isFinite(baseDegrees) ? Math.max(0,Math.min(360,baseDegrees)) : 0;
  const reduced = Math.max(0,Math.min(100,Number(caster.stats.reducedProjectileSpellScatter) || 0));
  return base * (1 - reduced / 100);
}
/**
 * Standard organized fan: center first, then symmetric left/right pairs.
 * `coneDegrees` remains the total outermost width, so existing spell data
 * keeps its balance while every ordinary scatter uses predictable geometry.
 */
export function getSpellScatterOffset(index: number, count: number, coneDegrees = 0) {
  const cone = Number.isFinite(coneDegrees) ? Math.max(0, Math.min(360, coneDegrees)) : 0;
  if (count <= 1 || cone === 0) return 0;
  const pairs = Math.ceil((count - 1) / 2);
  return getAlternatingSpreadOffset(index, count, cone / Math.max(1, pairs * 2));
}
/** Stable pseudo-random offset in a forward-facing cone. It avoids per-frame RNG
 * while allowing authored chaotic volleys without changing their aim direction. */
export function getRandomScatterOffset(index:number,coneDegrees=0,seed=0) {
 const cone=Number.isFinite(coneDegrees)?Math.max(0,Math.min(360,coneDegrees)):0;
 if(!cone)return 0;
 const value=Math.sin((index+1)*127.1+(seed+1)*311.7)*43758.5453;
 return (value-Math.floor(value)-.5)*cone;
}
/** The step is neighbor spacing, not a fixed total cone. Count modifiers expand
 * the fan. Even counts use half-step pairs to stay symmetric about the aim.
 * Clamp the outermost ray to 180 degrees at extreme authored counts. */
export function getAlternatingSpreadOffset(index:number,count:number,stepDegrees:number) {
 const step=Number.isFinite(stepDegrees)?Math.max(0,Math.min(180,stepDegrees)):0;
 if(count<=1 || step===0)return 0;
 if(count%2===1 && index===0)return 0;
 const pairIndex=count%2===1?index-1:index;
 const distance=Math.min(180,(Math.floor(pairIndex/2)+(count%2===1?1:.5))*step);
 return (pairIndex%2===0?-1:1)*distance;
}
export function rotateSpellAim(from: { x: number; y: number }, aim: { x: number; y: number }, degrees = 0) {
  const angle = degrees * Math.PI / 180;
  const dx = aim.x - from.x, dy = aim.y - from.y;
  return { x: from.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: from.y + dx * Math.sin(angle) + dy * Math.cos(angle) };
}
export function createSpellVolley(caster: Creature, target: Creature, options: {
  damageClass?: "primary" | "secondary"; spellId: string; spellName: string; element: string; damage: number; damages?: ProjectileDamage[];
  speed?: number; spellScalingProfile?: SpellScalingProfile; projectileCount?: number[]; scatterAngleDegrees?: number; projectileSpread?: SpellProjectileSpread; randomScatter?: boolean; randomScatterSeed?: number; level?: number; launchPattern?: SpellLaunchPattern; automaticOrigins?: boolean; fixedProjectileCount?: boolean;
}): SpellProjectile[] {
  const count = options.damageClass === "secondary" || options.fixedProjectileCount ? Math.max(1,Math.floor(getSpellLevelValue(options.projectileCount ?? [1], options.level))) : getSpellProjectileCount(caster, options.projectileCount, options.level);
  const cone = options.damageClass === "secondary" ? options.scatterAngleDegrees ?? 0 : resolveSpellScatterCone(caster,options.scatterAngleDegrees);
  const spreadStep=options.projectileSpread ? (options.damageClass==="secondary" ? options.projectileSpread.stepDegrees : resolveSpellScatterCone(caster,options.projectileSpread.stepDegrees)) : 0;
  return Array.from({ length: count }, (_, index) => {
    const projectile = createSpellProjectile(caster, target, { ...options, damages: options.damages?.map(d => ({ ...d })) });
    projectile.scatterOffsetDegrees = options.randomScatter
      ? getRandomScatterOffset(index,cone,options.randomScatterSeed)
      : options.projectileSpread?.mode==="alternating"
      ? getAlternatingSpreadOffset(index,count,spreadStep) : getSpellScatterOffset(index, count, cone);
    if(options.projectileSpread)projectile.delivery={origin:"caster",flight:"directional"};
    // Legacy volleys retain circular origins. Explicit step spreads share the
    // caster muzzle unless an author also requests a launchPattern.
    const pattern: SpellLaunchPattern | undefined = options.launchPattern ?? (count > 1 && options.automaticOrigins !== false && !options.projectileSpread ? {} : undefined);
    if (pattern) {
      const radius = Number(pattern.radius ?? pattern.spacing ?? 32);
      const capacity = Number(pattern.baseCircleCapacity ?? 8);
      projectile.launchOrigin = { pointIndex: index, pointCount: count,
        radius: Number.isFinite(radius) ? Math.max(0, radius) : 32,
        baseCircleCapacity: Number.isFinite(capacity) ? Math.max(2, Math.floor(capacity)) : 8 };
      projectile.launchDelayMs = 0;
      projectile.delivery = { origin: "caster", flight: "directional" };
    }
    return projectile;
  });
}
/** Distance to the traveled segment, not just its endpoint (fast-frame safety). */
export function distanceToSpellSegment(point: { x: number; y: number }, from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const squared = dx * dx + dy * dy;
  const t = squared > 0 ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / squared)) : 0;
  return Math.hypot(point.x - (from.x + dx * t), point.y - (from.y + dy * t));
}

/** Normalized Y-up circle coordinates: one at the center, two at (0,1)
 * and (0,-1), then evenly spaced clockwise from the top. Beyond capacity,
 * increase radius to preserve adjacent-projectile spacing from the base ring. */
export function getCircularProjectileOrigin(index: number, count: number, baseCircleCapacity = 8) {
  const n = Math.max(1, Math.floor(count));
  if (n === 1) return { x: 0, y: 0 };
  const capacity = Math.max(2, Math.floor(baseCircleCapacity));
  const growth = n > capacity ? Math.sin(Math.PI / capacity) / Math.sin(Math.PI / n) : 1;
  const angle = 2 * Math.PI * ((index % n + n) % n) / n;
  return { x: Math.sin(angle) * growth, y: Math.cos(angle) * growth };
}
/** Circle is anchored to world axes. Shift the aim by the same vector so
 * zero-scatter directional shots stay parallel; target-bound shots may converge. */
export function resolveSpellLaunchGeometry(from: { x: number; y: number }, aim: { x: number; y: number },
  origin?: { pointIndex: number; pointCount: number; radius: number; baseCircleCapacity: number }) {
  if (!origin) return { from: { ...from }, aim: { ...aim } };
  const point = getCircularProjectileOrigin(origin.pointIndex, origin.pointCount, origin.baseCircleCapacity);
  const ox = point.x * origin.radius, oy = -point.y * origin.radius;
  return { from: { x: from.x + ox, y: from.y + oy }, aim: { x: aim.x + ox, y: aim.y + oy } };
}
