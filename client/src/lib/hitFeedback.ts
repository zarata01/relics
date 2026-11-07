import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { HitResolution } from "@/lib/damage/types";
import type { DamageFacts } from "@shared/relicDamageConditions";

/** Presentation presets only. Unknown elements get a stable hue, never Physical. */
export type HitElementStyle = { color: string; shape: "chip" | "ember" | "shard" | "arc" | "spark"; frequency: number; endFrequency: number; filter: number };
export const HIT_ELEMENT_STYLES: Record<string, HitElementStyle> = {
  physical: { color: "#eee0c9", shape: "chip", frequency: 175, endFrequency: 85, filter: 750 },
  fire: { color: "#ff9255", shape: "ember", frequency: 260, endFrequency: 90, filter: 1600 },
  cold: { color: "#8eeaff", shape: "shard", frequency: 1050, endFrequency: 560, filter: 3200 },
  light: { color: "#ffe48c", shape: "arc", frequency: 680, endFrequency: 180, filter: 2400 },
};
export const HIT_FEEDBACK = { impactLimit: 36, particleLimit: 5, reactionMs: 340, reactionGapMs: 85, soundGapMs: 60, soundsPer100Ms: 3 } as const;
export function hitFeedbackHash(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}
export function getHitElementStyle(element: string): HitElementStyle {
  return Object.prototype.hasOwnProperty.call(HIT_ELEMENT_STYLES, element) ? HIT_ELEMENT_STYLES[element] : { color: `hsl(${hitFeedbackHash(element) % 360} 80% 74%)`, shape: "spark", frequency: 420, endFrequency: 180, filter: 1500 };
}
export type HitFlavor = { element: string; amount: number };
/** Incoming snapshot retains element identity even when mitigation leaves zero. */
export function getResolvedHitFeedback(projectile: AutoAttackProjectile, result: HitResolution) {
  const facts = result.context.data.damageFacts as DamageFacts | undefined;
  const components = facts?.metrics?.incomingDamage ?? result.context.originalDamages;
  const totals = new Map<string, number>();
  for (const part of components) if (Number.isFinite(part.amount) && part.amount > 0) totals.set(part.element, (totals.get(part.element) ?? 0) + part.amount);
  const elements: HitFlavor[] = [...totals].map(([element, amount]) => ({ element, amount })).sort((a, b) => b.amount - a.amount);
  if (!elements.length) elements.push({ element: projectile.damages[0]?.element ?? "physical", amount: 0 });
  const loss = Math.max(0, result.hpDamage + result.shieldDamage + result.manaSpent);
  return { elements, damageOverTime: projectile.hitCategory === "damageOverTime", intensity: Math.min(1, loss / Math.max(1, result.context.target.stats.maxHp * .3)) };
}
/** Stable particle lanes: no Math.random or gameplay state changes. */
export function getHitParticle(id: string, index: number, count: number, element: string, intensity: number) {
  const seed = hitFeedbackHash(`${id}:${index}`), style = getHitElementStyle(element);
  const angle = index / Math.max(1, count) * Math.PI * 2 + (seed % 30) * Math.PI / 180;
  const distance = 34 + seed % 30 + intensity * 24;
  return { ...style, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance - (style.shape === "ember" ? 14 : 0), spin: seed % 240 - 120, size: style.shape === "arc" ? 16 : 5 + seed % 5, duration: 220 + seed % 131 };
}
