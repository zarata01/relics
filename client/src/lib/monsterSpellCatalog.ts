import definitions from "@/config/spells/index";
import creatureIds from "@/config/creatures.json";
import bosses from "@/config/bosses/index";
import type { Creature } from "@/lib/creature";
import type { SpellId } from "@/lib/casting";
import { getTotalUniversalShield } from "@/lib/temporaryShields";

type Template = {id:string;name:string;picture?:string;rarityRole?:string;spells?:Record<string,string[]>};
type SpellDefinition = {name:string;galleryCategory?:string;access?:string};
const files=import.meta.glob("../config/creatures/*.json",{eager:true,import:"default"}) as Record<string,Template>;
const templates=new Map(Object.values(files).filter(t=>t.id && (creatureIds as string[]).includes(t.id)).map(t=>[t.id,t]));
export type MonsterSpellEntry={spellId:SpellId;owners:{id:string;name:string;picture?:string;rarityRole?:string;roles:string[]}[]};
export type MonsterSpellPlanEntry={spellId:SpellId;healthBelowPercent?:number;requiresEmptyShield?:boolean;requiresMissingHp?:boolean;castWhenReady?:boolean};
const profiles=bosses.profiles as Record<string,{skills:MonsterSpellPlanEntry[]}>;
const catalog=new Map<string,MonsterSpellEntry>();
function add(id:string,owner:Template,role:string) {
 if(!Object.prototype.hasOwnProperty.call(definitions,id))return;
 let entry=catalog.get(id);if(!entry)catalog.set(id,entry={spellId:id as SpellId,owners:[]});
 let user=entry.owners.find(o=>o.id===owner.id);if(!user)entry.owners.push(user={id:owner.id,name:owner.name,picture:owner.picture,rarityRole:owner.rarityRole,roles:[]});
 if(!user.roles.includes(role))user.roles.push(role);
}
for(const template of templates.values()) {
 for(const [role,ids] of Object.entries(template.spells??{}))for(const id of ids)add(id,template,role);
 for(const skill of profiles[template.id]?.skills??[])add(skill.spellId,template,"boss rotation");
}
// Monster-ready abilities can be exposed for developer testing before a creature owns them.
for(const [id,definition] of Object.entries(definitions as Record<string,SpellDefinition>)) {
 if(definition.galleryCategory==="monsters"&&!catalog.has(id))catalog.set(id,{spellId:id as SpellId,owners:[]});
}
/** One card per spell, with every owner/role. No duplicate monster-name copies. */
export function getMonsterSpellEntries(){return [...catalog.values()].sort((a,b)=>definitions[a.spellId].name.localeCompare(definitions[b.spellId].name));}
export function isMonsterSpell(id:string){return catalog.has(id);}
export function isUniqueMonsterSpell(id:string){return (catalog.get(id)?.owners.length??0)===1;}
/** Any listed owner can unlock a shared monster skill. Magic/normal/common monsters use the normal threshold. */
export function getMonsterSpellKillRequirements(id:string){
 const entry=catalog.get(id);if(!entry)return [];
 return entry.owners.map(owner=>({creatureId:owner.id,name:owner.name,target:owner.rarityRole==="Boss"?5:owner.rarityRole==="Elite"?100:1000}));
}
export function getMonsterSpellPlan(monsterId:string,bossRoom=false):MonsterSpellPlanEntry[] {
 if(bossRoom && profiles[monsterId])return profiles[monsterId].skills;
 const template=templates.get(monsterId),ids=[...(template?.spells?.defensive??[]),...(template?.spells?.special??[]),...(template?.spells?.offensive??[])];
 // Truly unconfigured creatures retain their previous generic spell.
 return [...new Set(ids.length?ids:["elemental-hit"])].filter(id=>Object.prototype.hasOwnProperty.call(definitions,id)).map(spellId=>({spellId:spellId as SpellId}));
}
export function readyMonsterSkills(monsterId:string,caster:Creature,deadlines:Record<string,number>,now:number,bossRoom=false) {
 return getMonsterSpellPlan(monsterId,bossRoom).filter(skill=>{
  const ai=(definitions[skill.spellId] as {ai?:Omit<MonsterSpellPlanEntry,"spellId">}).ai??{};
  const gate={...ai,...skill};
  return now>=(deadlines[skill.spellId]??0)
   && (gate.healthBelowPercent===undefined || caster.stats.currentHp/Math.max(1,caster.stats.maxHp)*100<gate.healthBelowPercent)
   && (!gate.requiresEmptyShield || getTotalUniversalShield(caster)<=0)
   && (!gate.requiresMissingHp || caster.stats.currentHp<caster.stats.maxHp);
 });
}

/** Explicit authoring/test skills need not pretend to belong to a monster. */
export function isDeveloperSpell(id:string){return isMonsterSpell(id)||(definitions as Record<string,any>)[id]?.access==="developer";}
export function getDeveloperSpellIds(){return Object.keys(definitions).filter(isDeveloperSpell);}
