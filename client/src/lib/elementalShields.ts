import { recordShieldEnd } from "@/lib/shieldEvents";
import { gameClock } from "@/lib/gameClock";
import {emitCombatTelemetry} from "@/lib/combatTelemetry";
import type { Creature } from "@/lib/creature";
import type { DamageComponent } from "@/lib/hitDamageMarkTypes";
export type ElementalShield = { id:string; source: string; element: string; remaining: number; expiresAt: number };
const pools = new WeakMap<Creature, ElementalShield[]>();
function sync(c: Creature) {
  for (const stat of Object.values(c.stats.elements)) stat.currentElementShield = 0;
  for (const shield of pools.get(c) ?? []) c.getElement(shield.element).currentElementShield += shield.remaining;
}
export function expireElementalShields(c: Creature, now = gameClock.wallNow(), source?: string) {
  const expired=(pools.get(c)??[]).filter(s=>s.remaining>0 && s.expiresAt<=now && s.source!==source);
  pools.set(c, (pools.get(c) ?? []).filter(s => s.remaining > 0 && s.expiresAt > now && s.source !== source)); sync(c);
  for(const s of expired)recordShieldEnd({creature:c,id:s.id,type:"elemental",reason:"expiration",sourceId:s.source,element:s.element,amount:s.remaining});
}
/** Same source+element refresh replaces its own barrier; independent sources stack. */
export function addElementalShield(c: Creature, element: string, amount: number, seconds: number, source: string, now = gameClock.wallNow()) {
  expireElementalShields(c, now);
  if (!c.isAlive() || !element || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(seconds) || seconds <= 0) return 0;
  const keep = (pools.get(c) ?? []).filter(s => s.source !== source || s.element !== element);
  pools.set(c, [...keep, {id:crypto.randomUUID(),source, element, remaining: amount, expiresAt: now + seconds * 1000}]); sync(c);emitCombatTelemetry({type:"resource",creature:c,key:"elementalShieldGained",amount});return amount;
}
/** After mitigation, before universal shields and mana/HP. True damage bypasses. */
export function consumeElementalShields(c: Creature, damages: DamageComponent[], now = gameClock.wallNow()) {
  expireElementalShields(c, now); const shields = (pools.get(c) ?? []).sort((a,b) => a.expiresAt-b.expiresAt); let absorbed = 0;
  const remaining = damages.map(d => {
    let amount = Math.max(0, d.amount);
    if (d.damageType !== "true") for (const shield of shields) if (shield.element === d.element) {
      const used = Math.min(amount, shield.remaining); amount -= used; shield.remaining -= used; absorbed += used;
      if(used>0 && shield.remaining<=0)recordShieldEnd({creature:c,id:shield.id,type:"elemental",reason:"damage",sourceId:shield.source,element:shield.element,amount:used});
      if (amount <= 0) break;
    }
    return {...d, amount};
  });
  pools.set(c, shields.filter(s => s.remaining > 0)); sync(c); return {damages: remaining, absorbed};
}
export function clearElementalShields(c: Creature) { pools.delete(c); sync(c); }
