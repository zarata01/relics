export const MECHANIC_GLOSSARY: Record<string, string> = {
  "absorbed damage": "Incoming damage captured as elemental energy after mitigation. It lowers the damage you take and may be stored up to that element's capacity.",
  "stored absorbed power": "Elemental energy saved from absorbed damage. Its capacity is limited and it can power effects that read that element's stored energy.",
  "damage reduction": "Damage prevented after other applicable modifiers. It lowers the final damage that reaches your defenses.",
  "resistance": "A percentage modifier that reduces matching elemental damage before it reaches later defenses.",
  "overheal": "Healing offered beyond missing HP. It does not restore additional HP, but effects can react to it.",
  "haste": "Speeds ability cooldown recovery. It does not increase movement speed, projectile speed, or damage.",
  "control": "Elemental control increases that element's stored-energy capacity and normal spell damage.",
  "spell shield": "A charge that can block an eligible spell hit. It is separate from ordinary shield points.",
  "charge": "A completed stack earned by this relic. Charges persist until a rule spends, removes, or resets them.",
  "progress": "Partial work toward earning a Charge. Progress is not itself a Charge or a bonus.",
  "elemental barrier": "A temporary shield that protects against its matching element before universal shield points.",
  "mana efficiency": "Reduces ordinary mana costs. It does not reduce costs that consume your entire mana pool."
};
const terms = Object.keys(MECHANIC_GLOSSARY).sort((a,b)=>b.length-a.length).map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|");
export const MECHANIC_TERM_PATTERN = new RegExp(`\\b(${terms})\\b`, "gi");
