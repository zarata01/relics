import type { RelicEffect } from "@/lib/relicTypes";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
/** Compatibility component: compact vectors, never one repeated paragraph per level. */
export function RelicEffectRankList({effect,maxLevel,currentLevel}:{effect:RelicEffect;maxLevel:number;currentLevel?:number}) {
  return <RelicEffectDisplay effect={effect} maxLevel={maxLevel} level={currentLevel} rankMode="inline" compact/>;
}
