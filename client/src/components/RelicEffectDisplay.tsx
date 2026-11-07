import type { RelicEffect } from "@/lib/relicTypes";
import { describeRelicEffect, statInfoFor } from "@/lib/relicEffects/printer";
import { RelicDescriptionText } from "@/components/RelicDescriptionText";

/** One model: selected-level values or compact inline vectors with level highlighting. */
export function RelicEffectDisplay({ effect, compact = false, level, maxLevel, value, rankMode = "selected", showWarnings = false }: {
  effect: RelicEffect; compact?: boolean; level?: number; maxLevel?: number;
  rankMode?: "selected" | "inline";
  /** Runtime/data diagnostics belong in authoring tools, not player tooltips. */
  showWarnings?: boolean;
  /** Legacy primary-only override. Prefer level. */
  value?: number;
}) {
  const model = describeRelicEffect(effect, {level,maxLevel,value,rankMode:compact ? "selected" : rankMode});
  const info = statInfoFor(model.stat);
  const text=(line:string)=><RelicDescriptionText text={line} tokens={model.rankValues}/>;
  return <div className={`relic-effect-display ${info.className} ${model.conditions.length ? "has-condition" : ""} ${compact ? "compact" : ""}`}>
    <span className="relic-effect-icon" aria-hidden="true">{info.icon}</span>
    <div className="relic-effect-copy">
      <span className="relic-effect-rank-caption">Scaled by relic level{model.level !== undefined?` · level ${model.level}`:""}</span>
      <span>{text(model.summary)}</span>
      {model.conditions.map((line,index)=><small className="relic-effect-condition" key={`condition-${index}`}>{effect.act === "giveStatsBasedOnStat" ? "Base condition: " : "Requires: "}{text(line)}</small>)}
      {model.bonuses.map((line,index)=><small className="relic-effect-condition relic-effect-bonus" key={`bonus-${index}`}>{text(line)}</small>)}
      {showWarnings && model.warnings.map((line,index)=><small className="relic-description-warning" key={`warning-${index}`}>Description/runtime warning: {text(line)}</small>)}
      {model.details.length > 0 && <details className="relic-description-details"><summary>Technical details</summary><ul>{model.details.filter(line=>line.trim()).map((line,index)=><li key={index}>{text(line)}</li>)}</ul></details>}
    </div>
  </div>;
}
