import {clearNativeSpellAction} from "@/lib/spellActionRuntime";
import {clearSpellStatBuffs} from "@/lib/spellStatBuffs";
import {stopDash} from "@/lib/dashSystem";
import { captureDeathDamageStatusFacts } from "@/lib/damageStatusSystem";
import { gameClock } from "@/lib/gameClock";
import {emitCombatTelemetry,lastCommittedHpHit} from "@/lib/combatTelemetry";
import { clearTemporaryShields } from "@/lib/temporaryShields";
import { clearElementalShields } from "@/lib/elementalShields";
import { getColdStatusFacts } from "@/lib/coldEffects";
import { queueFrozenShatter } from "@/lib/secondaryDamage";
import { resetStructuredCombat, tryPreventCreatureDeath, notifyCreatureKilled, notifyCreatureDied } from "@/lib/structuredRelics";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import type { Creature } from "@/lib/creature";
import type { ActiveRelicState } from "@/lib/relicEffects/runtime";

export type CreatureDeathContext = {
  creature: Creature;
  killer?: Creature;
  lineage?: CastLineage;
  relics?: Record<string, ActiveRelicState>;
};

export type CreatureDeathResult = {
  died: boolean;
  cancelled: boolean;
  reason?: string;
};

/**
 * Central death pipeline for every creature.
 * Future relics can inspect this context and cancel/replace death before the
 * normal death act is finalized.
 */
const finalizedDeaths = new WeakSet<Creature>();

/** A living restored/revived creature may die again, even to its next single hit. */
export function resetFinalizedDeathIfAlive(creature: Creature) {
  if (creature.isAlive()) finalizedDeaths.delete(creature);
}

export function processCreatureDeath(context: CreatureDeathContext): CreatureDeathResult {
  const { creature, relics = {} } = context;
  if (creature.stats.currentHp > 0) { finalizedDeaths.delete(creature); return { died: false, cancelled: false }; }
  if (finalizedDeaths.has(creature)) return { died: false, cancelled: false };

  const rescued=tryPreventCreatureDeath(creature,context.killer,context.lineage);
  if(rescued){emitCombatTelemetry({type:"counter",creature,key:"deathsPrevented",amount:1});return {died:false,cancelled:true,reason:`${rescued} prevented death`};}

  for (const active of Object.values(relics)) {
    const cancelDeath = active.relic.effects.some((effect) => effect.trigger === "onDestroy" && effect.meta?.cancelDeath === true);
    if (cancelDeath) {
      creature.stats.currentHp = Math.max(1, creature.stats.maxHp * 0.01);
      emitCombatTelemetry({type:"counter",creature,key:"deathsPrevented",amount:1});
      return { died: false, cancelled: true, reason: `${active.relic.name} cancelled death` };
    }
  }

  finalizedDeaths.add(creature);
  stopDash(creature);clearNativeSpellAction(creature,false);clearSpellStatBuffs(creature);
  captureDeathDamageStatusFacts(creature);
  const committedHit=lastCommittedHpHit(creature);
  const killer=context.killer??(committedHit?.hpAfter===0?committedHit.projectile.attacker:undefined);
  const killingHit=committedHit?.hpAfter===0 && committedHit.projectile.attacker===killer ? committedHit : undefined;
  const frozenPower=Number(getColdStatusFacts(creature).freeze?.power)||0;
  const physicalDamage=Number((killingHit?.result.context.data.actualResourceDamageByElement as Record<string,number>|undefined)?.physical)||0;
  if(killer&&killingHit?.result.context.data.frozenAtHitStart===true&&killingHit.projectile.damageClass!=="secondary"&&physicalDamage>0&&frozenPower>0)queueFrozenShatter(killer,creature,physicalDamage,frozenPower,killingHit.projectile.lineage,killingHit.result.context.data.hitPosition as {x:number;y:number}|undefined);
  notifyCreatureDied(creature,killer,context.lineage ?? killingHit?.projectile.lineage,gameClock.wallNow());
  if (killer) notifyCreatureKilled(killer, creature, context.lineage, gameClock.wallNow(), killingHit);
  clearTemporaryShields(creature);clearElementalShields(creature);resetStructuredCombat(creature);
  emitCombatTelemetry({type:"death",creature,killer});
  creature.stats.currentHp = 0;
  creature.stats.currentMana = 0;
  creature.stats.currentShield = 0;
  creature.stats.currentSpellShields = 0;
  creature.clearAbsorbedPower();
  return { died: true, cancelled: false };
}
