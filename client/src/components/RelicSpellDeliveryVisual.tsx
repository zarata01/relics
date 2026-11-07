import {useProjectileProjection} from "@/hooks/useProjectileProjection";
import { testActorNode, testActorCandidates, testActorContacts, type TestCombatActor } from "@/lib/testCombatActors";
import { enqueueSpellProgram } from "@/lib/spellPrograms";
import { ProjectileWake } from "@/components/ProjectileWake";
import {createProjectileMotion,stepProjectileMotion,projectileAutoAimEnabled,projectileTargetTrackingEnabled,type ProjectileMotion} from "@/lib/projectileHoming";
import { gameClock } from "@/lib/gameClock";
import {getCreaturePortraitRect,segmentPortraitHit} from "@/lib/creatureHitbox";
import { useEffect, useRef, type RefObject } from "react";
import type { Creature } from "@/lib/creature";
import { rotateSpellAim, resolveSpellLaunchGeometry } from "@/lib/spellVolley";
import damageConfig from "@/config/damage.json";
import { canProjectileHit, projectileElementClass, projectileElementAsset, type AutoAttackProjectile } from "@/lib/autoAttackProjectile";
/** Test canvas adapter for target-bound sky projectiles and scheduled area/aura hits. */
export function RelicSpellDeliveryVisual({ projectile, frameRef, enemyRef, playerRef, actors, onCollision, onExpire }: {
  actors?: readonly TestCombatActor[];
  projectile: AutoAttackProjectile; frameRef: RefObject<HTMLDivElement | null>;
  enemyRef: RefObject<HTMLDivElement | null>; playerRef: RefObject<HTMLDivElement | null>;
  onCollision: (projectile: AutoAttackProjectile, target: Creature, x: number, y: number) => boolean;
  onExpire: (projectile: AutoAttackProjectile, x: number, y: number) => void;
}) {
  const callbacks = useRef({ onCollision, onExpire }); callbacks.current = { onCollision, onExpire };
  const {node,ready,project:setPoint}=useProjectileProjection();
  const resolved = useRef(false);
  useEffect(() => {
    let raf = 0;
    let launchAt = gameClock.now() + (projectile.delivery?.delayMs ?? 0) + (projectile.launchDelayMs ?? 0);
    let from: { x: number; y: number } | undefined;
    let launchTarget: { x: number; y: number } | undefined;
    let duration = 1;
    let previousPoint: { x: number; y: number } | undefined;
    let attemptedHit = false;
    const attempted = new Set<string>();
    let motion: ProjectileMotion | undefined;
    let previousAt = launchAt;
    const directional = projectile.delivery?.flight === "directional";
    const loop = (now: number) => {
      if (resolved.current) return;
      if (projectile.spellLifetime?.cancelled) { resolved.current=true; callbacks.current.onExpire(projectile,0,0); return; }
      if (now < launchAt) { raf = gameClock.requestAnimationFrame(loop); return; }
      const frame = frameRef.current, targetNode = testActorNode(actors,projectile.target) ?? (projectile.target.kind === "enemy" ? enemyRef.current : playerRef.current);
      const attackerNode = testActorNode(actors,projectile.attacker) ?? (projectile.attacker.kind === "enemy" ? enemyRef.current : playerRef.current);
      const seed=projectile.spellProgram;
      if(frame && attackerNode && (seed?.type === "areaWindow" || (seed?.type === "chainBeam" && seed.phase === "seed"))) {
        const f=frame.getBoundingClientRect(),ar=getCreaturePortraitRect(attackerNode),tr=targetNode?getCreaturePortraitRect(targetNode):ar;
        const from=projectile.castOrigin ?? {x:ar.left+ar.width/2-f.left,y:ar.top+ar.height/2-f.top};
        const aim=projectile.aimPoint ?? {x:tr.left+tr.width/2-f.left,y:tr.top+tr.height/2-f.top};
        if(enqueueSpellProgram(projectile,from,aim,now)){resolved.current=true;callbacks.current.onExpire(projectile,0,0);return;}
      }
      if (!frame || !targetNode || !attackerNode || (!directional && !motion && !projectileAutoAimEnabled(projectile) && !canProjectileHit(projectile, projectile.target))) {
        resolved.current = true; callbacks.current.onExpire(projectile, 0, 0); return;
      }
      const rect = frame.getBoundingClientRect(), tr = getCreaturePortraitRect(targetNode);
      const targetPoint = { x: tr.left + tr.width / 2 - rect.left, y: tr.top + tr.height / 2 - rect.top };
      if (!from) {
        launchAt = now; // Start travel at the actual first frame, not an earlier render.
        const ar = getCreaturePortraitRect(attackerNode);
        const skyfallPoint = projectile.delivery?.origin === "aboveTarget" && projectile.delivery.trackTarget === false
          ? projectile.aimPoint ?? targetPoint
          : targetPoint;
        launchTarget = skyfallPoint;
        from = projectile.delivery?.origin === "aboveTarget" ? { x: skyfallPoint.x, y: skyfallPoint.y - (projectile.delivery.height ?? 280) }
          : projectile.castOrigin ?? { x: ar.left + ar.width / 2 - rect.left, y: ar.top + ar.height / 2 - rect.top };
        if (projectile.delivery?.origin === "aboveTarget") {
          from = resolveSpellLaunchGeometry(from, skyfallPoint, projectile.launchOrigin).from;
        }
        duration = projectile.delivery?.direct ? 1 : Math.max(80, Math.hypot(skyfallPoint.x - from.x, skyfallPoint.y - from.y) / Math.max(1, projectile.speed) * 1000);
        if (directional) {
          from = projectile.castOrigin ?? from;
          const launch = resolveSpellLaunchGeometry(from, projectile.aimPoint ?? targetPoint, projectile.launchOrigin);
          from = launch.from;
          const aim = rotateSpellAim(from, launch.aim, projectile.scatterOffsetDegrees);
          const dx = aim.x - from.x, dy = aim.y - from.y;
          const length = Math.max(1, Math.hypot(dx, dy));
          duration = damageConfig.projectileLifetimeMs;
          const travel = Math.max(1, projectile.speed) * duration / 1000;
          launchTarget = { x: from.x + dx / length * travel, y: from.y + dy / length * travel };
        }
        if (!projectile.delivery?.direct && !directional && projectileTargetTrackingEnabled(projectile)) {
          const launch = projectile.delivery?.origin === "aboveTarget" ? {from,aim:targetPoint}
            : resolveSpellLaunchGeometry(projectile.castOrigin ?? from,projectile.aimPoint ?? targetPoint,projectile.launchOrigin);
          from = launch.from;
          launchTarget = rotateSpellAim(from,launch.aim,projectile.scatterOffsetDegrees);
          duration = Math.max(80,Math.hypot(launchTarget.x-from.x,launchTarget.y-from.y)/Math.max(1,projectile.speed)*1000);
        }
        previousPoint = { ...from };
        previousAt = launchAt;
      }
      if (now - launchAt > damageConfig.projectileLifetimeMs) { resolved.current = true; callbacks.current.onExpire(projectile, 0, 0); return; }
      const progress = Math.min(1, (now - launchAt) / duration);
      const aim = projectile.delivery?.origin === "aboveTarget" && projectile.delivery.trackTarget !== false && !motion && !projectileTargetTrackingEnabled(projectile) ? targetPoint : launchTarget!;
      if (!projectile.delivery?.direct && (motion || projectileTargetTrackingEnabled(projectile))) {
        motion ??= createProjectileMotion(previousPoint ?? from,{x:(previousPoint ?? from).x+aim.x-from.x,y:(previousPoint ?? from).y+aim.y-from.y},previousAt);
        // Same launch speed as legacy interpolation, without stopping at the old target location.
        stepProjectileMotion(projectile,motion,now,Math.hypot(launchTarget!.x-from.x,launchTarget!.y-from.y)/duration*1000,actors ? testActorCandidates(actors,frame) : [{creature:projectile.target,point:targetPoint}]);
      }
      previousAt = now;
      const x = motion?.point.x ?? (projectile.delivery?.direct ? targetPoint.x : from.x + (aim.x - from.x) * progress);
      const y = motion?.point.y ?? (projectile.delivery?.direct ? targetPoint.y : from.y + (aim.y - from.y) * progress);
      setPoint({ x, y, angle: motion ? motion.angle*180/Math.PI : Math.atan2(aim.y - from.y, aim.x - from.x) * 180 / Math.PI });
      if(actors && !projectile.delivery?.direct) {
        for(const hit of testActorContacts(projectile,actors,frame,previousPoint ?? from,{x,y})) {
          if(attempted.has(hit.creature.id))continue;attempted.add(hit.creature.id);
          if(callbacks.current.onCollision(projectile,hit.creature,hit.point.x,hit.point.y)){resolved.current=true;callbacks.current.onExpire(projectile,x,y);return;}
        }
      }
      const contact=segmentPortraitHit(previousPoint ?? from,{x,y},{left:tr.left-rect.left,right:tr.right-rect.left,top:tr.top-rect.top,bottom:tr.bottom-rect.top});
      if (!actors && !projectile.delivery?.direct && !attemptedHit && contact && canProjectileHit(projectile,projectile.target)) {
        attemptedHit=true;
        if(callbacks.current.onCollision(projectile,projectile.target,contact.x,contact.y)) {resolved.current=true;callbacks.current.onExpire(projectile,x,y);return;}
      }
      previousPoint={x,y};
      if (directional || motion) {
        if (!motion && progress >= 1) {resolved.current=true;callbacks.current.onExpire(projectile,x,y);return;}
        raf=gameClock.requestAnimationFrame(loop);return;
      }
      if (progress >= 1) {
        resolved.current = true;
        // One hit attempt, including dodge: never repeat a cast when React rerenders.
        if (projectile.delivery?.direct) callbacks.current.onCollision(projectile, projectile.target, x, y);
        callbacks.current.onExpire(projectile, x, y); return;
      }
      raf = gameClock.requestAnimationFrame(loop);
    };
    raf = gameClock.requestAnimationFrame(loop);
    return () => gameClock.cancelAnimationFrame(raf);
  }, [projectile, frameRef, playerRef, enemyRef, actors]);
  if (projectile.delivery?.direct) return null;
  return <div ref={node} className={`test-projectile ${ready?"test-projectile-ready":"test-projectile-hidden"} projectile-spell ${projectileElementClass(projectile)} ${projectile.delivery?.origin === "aboveTarget" ? "projectile-skyfall" : ""} ${projectile.delivery?.flight === "directional" ? "projectile-directional" : ""}`}
    style={{left:0,top:0,visibility:"hidden"}} aria-label={projectile.spellName}>
    {ready&&<ProjectileWake projectile={projectile}/>}<img src={projectileElementAsset(projectile)} alt="" draggable={false}/>
  </div>;
}
