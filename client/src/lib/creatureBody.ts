/** Template-owned stable body scale. The shared portrait collider is measured by
 * projectile/charge geometry; Arc scales its contact corridor by the same ratio.
 * UI labels and resource bars retain their size.
 * Weak ownership: no per-frame work, stat mutation or save-key migration. */
import type { Creature } from "@/lib/creature";
const scales=new WeakMap<Creature,number>();
export function bindCreatureBody(c:Creature,body?:{scale:number}) {
 const value=Number(body?.scale ?? 1);
 scales.set(c,Number.isFinite(value)?Math.max(.25,Math.min(2,value)):1);
}
export function getCreatureBodyScale(c:Creature){return scales.get(c) ?? 1;}
