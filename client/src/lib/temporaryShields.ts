import { recordShieldEnd } from "@/lib/shieldEvents";
import { gameClock } from "@/lib/gameClock";
import {emitCombatTelemetry} from "@/lib/combatTelemetry";
import type { Creature } from "@/lib/creature";
export type TemporaryShield = { id: string; source: string; remaining: number; expiresAt: number };
const shields = new WeakMap<Creature, TemporaryShield[]>();
export function getTemporaryShieldTotal(c: Creature) { return (shields.get(c) ?? []).reduce((sum, s) => sum + s.remaining, 0); }
/** Total universal protection; currentShield itself is durable-only. */
export function getTotalUniversalShield(c: Creature) { return c.stats.currentShield + getTemporaryShieldTotal(c); }
export function expireTemporaryShields(c: Creature, now = gameClock.wallNow(), source?: string) {
  const keep: TemporaryShield[] = []; const expired:TemporaryShield[]=[];
  for (const s of shields.get(c) ?? []) {
    if (s.expiresAt <= now || source === s.source) {if(source!==s.source && s.expiresAt<=now && s.remaining>0)expired.push(s);}
    else if (s.remaining > 0) keep.push(s);
  }
  shields.set(c, keep);
  for(const s of expired)recordShieldEnd({creature:c,id:s.id,type:"temporary",reason:"expiration",sourceId:s.source,amount:s.remaining});
}
export function addTemporaryShield(c: Creature, amount: number, seconds: number, source: string, now = gameClock.wallNow()) {
  expireTemporaryShields(c, now);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(seconds) || seconds <= 0 || !c.isAlive()) return 0;
  const s = { id: crypto.randomUUID(), source, remaining: amount, expiresAt: now + seconds * 1000 };
  shields.set(c, [...(shields.get(c) ?? []), s]);
  emitCombatTelemetry({type:"resource",creature:c,key:"shieldGained",amount});
  return amount;
}
/** Consume the independent timed pool oldest-expiry first. The caller commits
 * durable loss separately. Publish depletion only after the timed ledger changes. */
export function trackTemporaryShieldConsumption(c: Creature, amount: number, damage=false) {
  let remaining = amount;
  const list = (shields.get(c) ?? []).sort((a,b) => a.expiresAt - b.expiresAt);
  const ended: Array<{shield:TemporaryShield;amount:number}> = [];
  for (const s of list) { const used = Math.min(s.remaining, remaining); s.remaining -= used; remaining -= used; if(damage && used>0 && s.remaining<=0)ended.push({shield:s,amount:used}); if (remaining <= 0) break; }
  shields.set(c, list.filter(s => s.remaining > 0));
  for (const {shield:s,amount:used} of ended) recordShieldEnd({creature:c,id:s.id,type:"temporary",reason:"damage",sourceId:s.source,amount:used});
}
export function clearTemporaryShields(c: Creature) {
  shields.delete(c);
}

/** Upgrade-only snapshots preserve expiry and ownership; no gain event is replayed. */
export function snapshotSourceTemporaryShields(c: Creature, source: string, now=gameClock.wallNow()) {
 expireTemporaryShields(c,now);return structuredClone((shields.get(c)??[]).filter(s=>s.source===source));
}
export function restoreSourceTemporaryShields(c: Creature, saved: TemporaryShield[], now=gameClock.wallNow()) {
 const list=shields.get(c)??[];
 for(const s of saved)if(s.expiresAt>now && s.remaining>0 && !list.some(existing=>existing.id===s.id)){list.push({...s});}
 shields.set(c,list);
}
