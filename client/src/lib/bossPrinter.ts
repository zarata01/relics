import type { BossProfile, BossSkillRole } from "@/lib/bossSystem";
import type { CreatureTemplate } from "@/lib/creatures/types";
import { STAT_INFO, formatStatLabel, numberText, statUnit } from "@/lib/descriptions/formatters";
export const BOSS_SKILL_ROLE_LABELS:Record<BossSkillRole,string>={frequent:"Frequent offense",ultimate:"Ultimate offense",activeDefense:"Active defense"};
export function bossPassiveDefenseLines(profile:BossProfile, template:CreatureTemplate):string[] {
 const base={...template.baseStats,elements:template.elements??{}};
 return (profile.passiveDefense?.statPaths??[]).map(path=>{
  const value=path.split(".").reduce<unknown>((node,key)=>node && typeof node==="object" ? (node as Record<string,unknown>)[key] : undefined,base);
  if(!Object.prototype.hasOwnProperty.call(STAT_INFO,path) || typeof value!=="number" || !Number.isFinite(value))return `Unsupported passive stat: ${path}; check its base value and formatter.`;
  return `${formatStatLabel(path)}: ${numberText(value)}${statUnit(path)}`;
 });
}
