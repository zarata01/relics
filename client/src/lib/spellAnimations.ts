import { getEffectAnimation } from "@/lib/effectAnimations";
import { gameClock } from "@/lib/gameClock";
import type { Creature } from "@/lib/creature";
export type SpellAnimationEvent = {
  id: string; caster: Creature; animation: { id: string; durationMs?: number };
  center: { x: number; y: number }; radius: number; element: string;
  end?: {x:number;y:number};
  /** Optional cosmetic treatment for a shared animation shape. */
  variant?: string;
  /** Cosmetic replacement group, unique to one delivered chain (not caster/spell ID). */
  replacementKey?: string;
};
const listeners = new Set<(event: SpellAnimationEvent) => void>();
export function subscribeSpellAnimations(listener: (event: SpellAnimationEvent) => void) {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
export function emitSpellAnimation(event: Omit<SpellAnimationEvent, "id">) {
  const complete = { ...event, id: globalThis.crypto?.randomUUID?.() ?? `fx-${gameClock.wallNow()}-${Math.random()}` };
  listeners.forEach(listener => listener(complete));
}

/** Presentation shape only: no costs, targeting, damage or timers are executed here. */
type AnimatedSpell = {
  type: string; element?: string;
  animation?: { id: string; durationMs?: number };
  effects?: ReadonlyArray<{ act: string }>;
  aura?: { pulseAnimation?: { id: string; durationMs?: number }; pulseEffects?: ReadonlyArray<{ act: string }> };
};
/** Explicit registered artwork wins. Projectiles already have travel/impact visuals. */
export function resolveSpellAnimation(spell: AnimatedSpell, pulse = false) {
  const explicit = pulse ? spell.aura?.pulseAnimation : spell.animation;
  if (explicit && getEffectAnimation(explicit.id)) return explicit;
  if (!explicit && spell.type === "projectile") return undefined;
  const effects = pulse ? spell.aura?.pulseEffects : spell.effects;
  const has = (act: string) => effects?.some(effect => effect.act === act);
  const ward = has("gainShield") || has("gainTemporaryShield") || has("gainElementShield") || has("gainSpellShields");
  const id = has("gainHealth") ? "lifebloom-pulse"
    : ward ? "faraday-ward"
    : has("gainMana") ? "charge-recovery"
    : spell.type === "aura" ? (spell.element === "fire" ? "phoenix-pulse" : spell.element === "cold" ? "stillwinter-halo" : "storm-halo")
    : spell.element === "fire" ? "furnace-bloom"
    : spell.element === "cold" ? "frost-nova"
    : spell.element === "light" ? "light-burst" : "chaos-fracture";
  return { id };
}
/** Cosmetic geometry is supplied by the combat adapter, never inferred from stats. */
export function emitResolvedSpellAnimation(caster: Creature, spell: AnimatedSpell,
  center: { x: number; y: number } | undefined, radius: number, pulse = false) {
  if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return;
  const animation = resolveSpellAnimation(spell, pulse);
  if (animation) emitSpellAnimation({ caster, animation, center: { ...center }, radius, element: spell.element ?? "physical" });
}
