import boulderImpact from "@/config/effectAnimations/boulder-impact.json";
import briarNova from "@/config/effectAnimations/briar-nova.json";
import chaosFracture from "@/config/effectAnimations/chaos-fracture.json";
import chargeRecovery from "@/config/effectAnimations/charge-recovery.json";
import emberRecovery from "@/config/effectAnimations/ember-recovery.json";
import energyAbsorption from "@/config/effectAnimations/energy-absorption.json";
import faradayWard from "@/config/effectAnimations/faraday-ward.json";
import frostNova from "@/config/effectAnimations/frost-nova.json";
import furnaceBloom from "@/config/effectAnimations/furnace-bloom.json";
import glacialWard from "@/config/effectAnimations/glacial-ward.json";
import lifebloomPulse from "@/config/effectAnimations/lifebloom-pulse.json";
import lightBurst from "@/config/effectAnimations/light-burst.json";
import moltenWard from "@/config/effectAnimations/molten-ward.json";
import obsidianBastion from "@/config/effectAnimations/obsidian-bastion.json";
import phoenixPulse from "@/config/effectAnimations/phoenix-pulse.json";
import pyreWard from "@/config/effectAnimations/pyre-ward.json";
import smallCurseCast from "@/config/effectAnimations/small-curse-cast.json";
import smallCurse from "@/config/effectAnimations/small-curse.json";
import solarJudgment from "@/config/effectAnimations/solar-judgment.json";
import stillwinterHalo from "@/config/effectAnimations/stillwinter-halo.json";
import stormHalo from "@/config/effectAnimations/storm-halo.json";
import targetedHeal from "@/config/effectAnimations/targeted-heal.json";
import thawRecovery from "@/config/effectAnimations/thaw-recovery.json";
import thunderNova from "@/config/effectAnimations/thunder-nova.json";
import verdantWard from "@/config/effectAnimations/verdant-ward.json";
import worldtreeHalo from "@/config/effectAnimations/worldtree-halo.json";

export type EffectAnimationDefinition = {
  id: string;
  name: string;
  type: string;
  asset: string;
  durationMs: number;
  color: string;
};

const animationDefinitions: EffectAnimationDefinition[] = [
  boulderImpact, briarNova, chaosFracture, chargeRecovery, emberRecovery,
  energyAbsorption, faradayWard, frostNova, furnaceBloom, glacialWard,
  lifebloomPulse, lightBurst, moltenWard, obsidianBastion, phoenixPulse,
  pyreWard, smallCurseCast, smallCurse, solarJudgment, stillwinterHalo,
  stormHalo, targetedHeal, thawRecovery, thunderNova, verdantWard, worldtreeHalo,
];

const definitions = new Map(animationDefinitions.map(definition => [definition.id, definition]));

export function getEffectAnimation(id: string) {
  return definitions.get(id);
}

/** A read-only snapshot for developer authoring; gameplay keeps the same registry. */
export function listEffectAnimations(): ReadonlyArray<EffectAnimationDefinition> {
  return animationDefinitions.map(definition => ({ ...definition }));
}
