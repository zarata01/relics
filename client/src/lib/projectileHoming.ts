import { canProjectileHit, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { Creature } from "@/lib/creature";

export type ProjectilePoint = { x: number; y: number };
export type HomingCandidate = { creature: Creature; point: ProjectilePoint };
export type ProjectileMotion = {
  point: ProjectilePoint; previous: ProjectilePoint; angle: number; lastAt: number;
  speed?: number;
  targetId?: string;
};

/** Numeric permission follows the existing source-owned stat system: >0 is true. */
export function projectileAutoAimEnabled(projectile: AutoAttackProjectile) {
  const permission = Number(projectile.attacker.stats.projectiles_auto_aim);
  return projectile.damageClass !== "secondary" && !projectile.delivery?.direct && projectile.hitCategory !== "damageOverTime" && projectile.phase !== "returning" &&
    Number.isFinite(permission) && permission > 0;
}
/** Authored tracking keeps a locked selected target; auto aim may acquire a replacement. */
export function projectileTargetTrackingEnabled(projectile: AutoAttackProjectile) {
  return projectileAutoAimEnabled(projectile) || (projectile.damageClass !== "secondary" && !projectile.delivery?.direct && projectile.hitCategory !== "damageOverTime" && projectile.phase !== "returning" && Number(projectile.turnTowardTargetDegreesPerSecond) > 0);
}

export function createProjectileMotion(from: ProjectilePoint, to: ProjectilePoint, now: number): ProjectileMotion {
  return { point: { ...from }, previous: { ...from }, angle: Math.atan2(to.y - from.y, to.x - from.x), lastAt: now };
}

/** Screen coordinates are Y-down: positive turns are clockwise/right.
 * Exact opposite bearings choose +PI. Clamp the turn, never overshoot. */
export function rotateProjectileTowards(angle: number, desired: number, maxRadians: number) {
  let difference = ((desired - angle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  if (difference > Math.PI) difference -= 2 * Math.PI;
  const turn = Math.min(Math.abs(difference), Math.max(0, maxRadians));
  return angle + (difference < 0 ? -turn : turn);
}

/** Motion only: no damage, RNG, events or lifetime changes. Adapters provide
 * current hostile positions and retain swept collision / walls / hit policy. */
export function stepProjectileMotion(projectile: AutoAttackProjectile, motion: ProjectileMotion, now: number,
  speed: number, candidates: readonly HomingCandidate[]) {
  motion.previous = { ...motion.point };
  const seconds = Math.max(0, now - motion.lastAt) / 1000;
  motion.lastAt = now;
  if (projectileTargetTrackingEnabled(projectile)) {
    const eligible = candidates.filter(({ creature, point }) => canProjectileHit(projectile, creature) &&
      Number.isFinite(point.x) && Number.isFinite(point.y));
    // Free/random-direction shots continually seek the nearest enemy. A real
    // selected target stays locked despite scatter; after death retain its replacement.
    const lockedId = motion.targetId ?? projectile.target.id;
    const autoAim=projectileAutoAimEnabled(projectile);
    let target = autoAim && projectile.homingTargetMode === "nearest" ? undefined : eligible.find(item => item.creature.id === lockedId);
    if (!target) {
      let bestDistance = Infinity;
      for (const candidate of eligible) {
        const distance = Math.hypot(candidate.point.x - motion.point.x, candidate.point.y - motion.point.y);
        if (distance < bestDistance) { target = candidate; bestDistance = distance; }
      }
    }
    if (target) {
      motion.targetId = target.creature.id;
      const dx = target.point.x - motion.point.x, dy = target.point.y - motion.point.y;
      const rate = autoAim ? Number(projectile.attacker.stats.projectiles_auto_aim_rotating_speed) : Number(projectile.turnTowardTargetDegreesPerSecond);
      if ((dx !== 0 || dy !== 0) && Number.isFinite(rate) && rate > 0) {
        motion.angle = rotateProjectileTowards(motion.angle, Math.atan2(dy, dx), rate * Math.PI / 180 * seconds);
      }
    }
  }
  const baseSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  motion.speed ??= baseSpeed;
  const acceleration = Number(projectile.acceleration);
  if (Number.isFinite(acceleration)) motion.speed = Math.max(0, motion.speed + acceleration * seconds);
  const authoredTurn = Number(projectile.directionChangeDegreesPerSecond);
  if (Number.isFinite(authoredTurn) && authoredTurn !== 0)
    motion.angle += authoredTurn * Math.PI / 180 * seconds;
  const travel = motion.speed * seconds;
  motion.point = { x: motion.point.x + Math.cos(motion.angle) * travel, y: motion.point.y + Math.sin(motion.angle) * travel };
  return motion;
}
