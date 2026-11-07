/** Stat-based relic source semantics; spell damage/formula readers are separate. */
export function dynamicStatSourcePath(source:string) {
 return source.startsWith("bonusFlat.") ? source.slice(10) : source.startsWith("final.") ? source.slice(6) : source;
}
export function isBonusFlatStatSource(source:string) {
 if(source.startsWith("final."))return false;
 return source==="totalBonusFlatDamage" || source.startsWith("bonusFlat.") || /^elements\.[^.]+\.flatDamage$/.test(source);
}
