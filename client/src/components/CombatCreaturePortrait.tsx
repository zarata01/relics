import {subscribeCombatFrame} from "@/lib/combatFramePresentation";
import {nativeSpellHidesBody} from "@/lib/spellActionRuntime";
import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { getColdEffects, subscribeColdEffects } from "@/lib/coldEffects";
import {isDashing} from "@/lib/dashSystem";
import {getCreatureBodyScale} from "@/lib/creatureBody";
import { CreaturePortrait } from "@/components/CreaturePortrait";
import type { Creature } from "@/lib/creature";
import { subscribeCreatureCombatTelemetry } from "@/lib/combatTelemetry";
import { subscribeProjectileLaunch } from "@/lib/projectilePresentation";
import { gameClock } from "@/lib/gameClock";
import { getHitElementStyle, getResolvedHitFeedback, HIT_FEEDBACK } from "@/lib/hitFeedback";
import { getAilmentFacts, subscribeBurnApplied } from "@/lib/ailmentSystem";
import { getDamageStatusFacts, subscribeDamageStatusApplied } from "@/lib/damageStatusSystem";

type Point = { x: number; y: number };
type Reaction = { key: number; x: number; y: number; color: string; solid: boolean };
type CastCue = { key: number; color: string; angle: number };
/** Inner art reacts; the stable outer collider, resources and actor positions never move. */
export const CombatCreaturePortrait=memo(function CombatCreaturePortrait({ creature, position, creatureId, picture, name, curseIntensity }: {
  creature: Creature; position: (creature: Creature) => Point | undefined;
  creatureId?: string; picture?: string; name: string; curseIntensity?: number;
}) {
  const currentPosition = useRef(position); currentPosition.current = position;
  const [,refreshCold]=useState(0);
  useEffect(()=>subscribeColdEffects(target=>{if(target===creature)refreshCold(n=>n+1);}),[creature]);
  const cold=getColdEffects(creature);
  const [,refreshAction]=useState(0);
  useEffect(()=>{let before=`${isDashing(creature)}:${nativeSpellHidesBody(creature)}`;
   return subscribeCombatFrame(()=>{const next=`${isDashing(creature)}:${nativeSpellHidesBody(creature)}`;if(next!==before){before=next;refreshAction(n=>n+1);}});
  },[creature]);
  useEffect(()=>{
   let before=statusKey(creature);
   const update=()=>{const next=statusKey(creature);if(next!==before){before=next;refreshAction(n=>n+1);}};
   const stopBurn=subscribeBurnApplied(event=>{if(event.target===creature)update();});
   const stopShock=subscribeDamageStatusApplied(event=>{if(event.target===creature)update();});
   // Expiry has no presentation event; a shared-clock, low-frequency check keeps it accurate.
   const timer=gameClock.setInterval(update,100);
   return()=>{stopBurn();stopShock();gameClock.clearInterval(timer);};
  },[creature]);
  const [dotPulse,setDotPulse]=useState<{key:number;color:string}>();
  const [reaction, setReaction] = useState<Reaction>();
  const [cast, setCast] = useState<CastCue>();
  const [shot, setShot] = useState<CastCue>();
  useEffect(() => {
    setReaction(undefined); setDotPulse(undefined); setCast(undefined); setShot(undefined);
    const timers = new Set<ReturnType<typeof gameClock.setTimeout>>();
    let dotTimer: ReturnType<typeof gameClock.setTimeout> | undefined;
    let dotUntil=-Infinity,lastDotAt=-Infinity;
    let hitTimer: ReturnType<typeof gameClock.setTimeout> | undefined;
    let castTimer: ReturnType<typeof gameClock.setTimeout> | undefined;
    let shotTimer: ReturnType<typeof gameClock.setTimeout> | undefined;
    let lastAt = -Infinity, lastShotAt = -Infinity, sequence = 0;
    const clear = (timer: ReturnType<typeof gameClock.setTimeout> | undefined) => { gameClock.clearTimeout(timer); if (timer !== undefined) timers.delete(timer); };
    const later = (fn: () => void, delay: number) => { const timer = gameClock.setTimeout(() => { timers.delete(timer); fn(); }, delay); timers.add(timer); return timer; };
    const direction = (target?: Creature, aim?: Point) => {
      const from = currentPosition.current(creature), to = aim ?? (target && currentPosition.current(target));
      return from && to ? Math.atan2(to.y - from.y, to.x - from.x) : creature.team === "allies" ? Math.PI : 0;
    };
    const stop = subscribeCreatureCombatTelemetry(creature,event => {
      if (gameClock.isPaused()) return;
      if (event.type === "cast" && event.creature === creature) {
        const element = event.element && event.element !== "random" ? event.element : "physical";
        setCast({ key: ++sequence, color: getHitElementStyle(element).color, angle: direction(event.target) });
        clear(castTimer); castTimer = later(() => setCast(undefined), 350);
        return;
      }
      if (event.type !== "hit" || event.result.context.target !== creature) return;
      const { projectile, result } = event;
      if (result.status === "dodged") return;
      const now = gameClock.now();
      if(projectile.hitCategory === "damageOverTime") {
        const loss=result.hpDamage+result.shieldDamage+result.manaSpent;
        // At most one faint pulse/second across all DoT sources, never displace art.
        // A hit has priority; DoT cannot overwrite/restart its bright body flash.
        if(loss<=0||now-lastDotAt<1000||now-lastAt<HIT_FEEDBACK.reactionMs)return;
        lastDotAt=now;dotUntil=now+160;
        const feedback=getResolvedHitFeedback(projectile,result);
        setDotPulse({key:++sequence,color:getHitElementStyle(feedback.elements[0].element).color});
        clear(dotTimer);dotTimer=later(()=>setDotPulse(undefined),160);return;
      }
      if(now<dotUntil){clear(dotTimer);setDotPulse(undefined);dotUntil=-Infinity;}
      if (now - lastAt < HIT_FEEDBACK.reactionGapMs) return;
      lastAt = now;
      const feedback = getResolvedHitFeedback(projectile, result);
      const from = currentPosition.current(projectile.attacker), to = currentPosition.current(creature);
      const dx = from && to ? to.x - from.x : creature.team === "allies" ? -1 : 1;
      const dy = from && to ? to.y - from.y : 0;
      const length = Math.hypot(dx, dy) || 1;
      const solid = result.status === "hit", distance = solid ? 11 + feedback.intensity * 9 : 0;
      setReaction({ key: ++sequence, x: dx / length * distance, y: dy / length * distance, color: getHitElementStyle(feedback.elements[0].element).color, solid });
      clear(hitTimer); hitTimer = later(() => setReaction(undefined), HIT_FEEDBACK.reactionMs);
    });
    const stopLaunch = subscribeProjectileLaunch(projectile => {
      if (projectile.attacker !== creature || gameClock.isPaused() || projectile.delivery?.origin === "aboveTarget") return;
      const now = gameClock.now(); if (now - lastShotAt < 80) return; lastShotAt = now;
      const element = projectile.damages.find(d => d.amount > 0)?.element ?? "physical";
      setShot({ key: ++sequence, color: getHitElementStyle(element).color, angle: direction(projectile.target, projectile.aimPoint) });
      clear(shotTimer); shotTimer = later(() => setShot(undefined), 280);
    });
    return () => { stop(); stopLaunch(); timers.forEach(gameClock.clearTimeout); };
  }, [creature]);
  const ailments=getAilmentFacts(undefined,creature);
  const damageStatuses=getDamageStatusFacts(creature);
  const burning=!!ailments.ignite?.active;
  const bleeding=!!ailments.bleed?.active;
  const shocked=!!damageStatuses.shock?.active;
  const curseLevel=Math.max(0,Math.min(5,Math.floor(curseIntensity ?? 0)));
  const shotStyle = shot ? { "--shot-x": `${-Math.cos(shot.angle) * 7}px`, "--shot-y": `${-Math.sin(shot.angle) * 7}px` } as CSSProperties : undefined;
  const cue = cast ?? shot;
  const bodyScale=getCreatureBodyScale(creature);
  return <span className={`combat-portrait-collider ${cold.chill||cold.freeze?"combat-cold-affected":""} ${cold.freeze?"combat-cold-frozen":""} ${burning?"combat-ailment-burning":""} ${bleeding?"combat-ailment-bleeding":""} ${shocked?"combat-ailment-shocked":""} ${curseLevel?"combat-curse-affected":""} ${isDashing(creature)?"combat-creature-dashing":""} ${nativeSpellHidesBody(creature)?"combat-sequence-vanished":""}`} data-chilled={!!cold.chill} data-frozen={!!cold.freeze} data-curse-intensity={curseLevel || undefined} style={bodyScale===1?undefined:{transform:`scale(${bodyScale})`,transformOrigin:"center"}}>
    <span key={reaction?.key ?? "idle"} className={`combat-creature-art ${reaction ? reaction.solid ? "combat-creature-struck" : "combat-creature-guarded" : ""}`}
      style={reaction ? { "--recoil-x": `${reaction.x}px`, "--recoil-y": `${reaction.y}px`, "--hit-color": reaction.color } as CSSProperties : undefined}>
      <span key={dotPulse?.key ?? "no-dot"} className={`combat-dot-art ${dotPulse?"combat-dot-pulse":""}`}
        style={dotPulse?{"--dot-color":dotPulse.color} as CSSProperties:undefined}>
      <span key={shot?.key ?? "rest"} className={`combat-shooter-art ${shot ? "combat-shooter-release" : ""}`} style={shotStyle}>
        <CreaturePortrait creatureId={creatureId} picture={picture} name={name}/>
      </span>
      </span>
    </span>
    {burning&&<span className="combat-status-motes combat-burning-motes" aria-label="Burning" title="Burning"><i/><i/><i/></span>}
    {bleeding&&<span className="combat-status-motes combat-bleeding-motes" aria-label="Bleeding" title="Bleeding"><i/><i/><i/></span>}
    {bleeding&&<span className="combat-bleed-icon" role="img" aria-label="Bleeding" title="Bleeding"><img src="/effects/bleed-icon.svg" alt=""/></span>}
    {shocked&&<span className="combat-status-motes combat-shock-motes" aria-label="Shocked" title="Shocked"><i/><i/></span>}
    {curseLevel>0&&<span className="combat-status-motes combat-curse-motes" aria-label={`${curseLevel} curse intensity`} title={`Cursed (${curseLevel})`}><i/><i/><i/><i/></span>}
    {cold.chill&&<span className="combat-chill-snow" role="img" aria-label="Chilled" title={`Chill: ${Math.round(cold.chill.strength*100)/100}% slower movement, attacks and casting`}><img src="/effects/cold-snow.svg" alt=""/></span>}
    {cold.freeze&&<span className="combat-freeze-crystal" role="img" aria-label="Frozen" title={`Freeze power: ${Math.round(cold.freeze.power*100)/100} · deliberate actions disabled`}><img src="/effects/cold-ice-shell.svg" alt=""/></span>}
    {cue && <span key={`${cast ? "cast" : "shot"}:${cue.key}`} className={`combat-cast-cue ${cast ? "combat-cast-charge" : "combat-cast-launch"}`} aria-hidden="true"
      style={{ "--cast-color": cue.color, "--cast-angle": `${cue.angle}rad` } as CSSProperties}>
      <span className="combat-cast-halo"/>
      <span className="combat-cast-muzzle"><b/></span>
    </span>}
  </span>;
});

function statusKey(creature:Creature) {
 const burn=getAilmentFacts(undefined,creature).ignite;
 const shock=getDamageStatusFacts(creature).shock;
 return `${burn?.active ? 1 : 0}:${getAilmentFacts(undefined,creature).bleed?.active ? 1 : 0}:${shock?.active ? 1 : 0}`;
}
