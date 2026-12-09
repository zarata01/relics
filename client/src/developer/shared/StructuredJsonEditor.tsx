import { NUMERIC_COMPARISON_OPERATORS } from "@shared/relicBattleCapabilities";
import React, { useEffect, useState } from "react";
import { RELIC_EDITOR_CONTRACT as contract } from "@shared/relicEditorSchema";
export type JsonValue=null|boolean|number|string|JsonValue[]|{[key:string]:JsonValue};
const print=(value:JsonValue)=>JSON.stringify(value,null,2);
const parameterResetValues: Record<string,JsonValue> = {
 stat:"maxHp",statGiven:"maxHp",statBased:"maxMana",operation:"multiply",operationParameter:1,step:100,
 stackId:"new-stack",stackRelicId:"",healingMode:"increase",spellTarget:"allSpells",spell:"",amountMode:"milliseconds",
};
function resetActionParameter(key:string,value:JsonValue):JsonValue {
 if(key in parameterResetValues)return parameterResetValues[key];
 if(typeof value==="number")return 0;
 if(typeof value==="boolean")return false;
 if(typeof value==="string")return "";
 return Array.isArray(value)?[]:{};
}
function NumberField({value,onChange,label}:{value:number;onChange:(v:JsonValue)=>void;label:string}){
 const [draft,setDraft]=useState(String(value));
 return <input aria-label={label} type="number" step="any" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>{
  const n=Number(draft);if(draft.trim() && Number.isFinite(n))onChange(n);else setDraft(String(value));
 }} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/>;
}
/** Compact editor preserves the exact array length and signed numeric values. */
function NumberListField({value,onChange,label}:{value:number[];onChange:(v:JsonValue)=>void;label:string}) {
 const current=JSON.stringify(value); const [draft,setDraft]=useState(current); const [error,setError]=useState(false);
 useEffect(()=>{setDraft(current);setError(false);},[current]);
 const commit=()=>{try {const parsed:unknown=JSON.parse(draft); if(Array.isArray(parsed) && parsed.length>0 && parsed.every(item=>typeof item==="number" && Number.isFinite(item))){onChange(parsed);setError(false);return;}}catch{} setDraft(current);setError(true);};
 return <div className="authoring-number-list"><input aria-label={`${label}, numeric list`} aria-invalid={error} value={draft} onChange={event=>{setDraft(event.target.value);setError(false);}} onBlur={commit} onKeyDown={event=>{if(event.key==="Enter")event.currentTarget.blur();}} spellCheck={false}/>{error && <small role="alert">Enter a nonempty list of numbers, such as [0, 0, 0]. Previous values were kept.</small>}</div>;
}
function choices(key:string,parent:Record<string,JsonValue>,where:string):readonly string[]|undefined{
 if(where.includes(".damage.") || where.includes(".damageAmount.")) {
  if(key==="metric")return parent.kind==="composition" ? ["incomingDamage","hitDamage"] : contract.damageMetrics;
  if(key==="element")return contract.damageElements;
  if(key==="nature")return contract.damageNatures;
  if(key==="mode")return ["contains","only"];
  if(key==="op")return NUMERIC_COMPARISON_OPERATORS;
  if(key==="kind")return "threshold" in parent || "selection" in parent ? ["composition","compare"] : ["flat","percent"];
  if(key==="stat")return ["ownerMaxHp","targetMaxHp"];
 }
 // Offer only routes implemented for each structured action; strict validation
 // remains authoritative for hand-edited JSON.
 if(key==="trigger" && parent.mechanic && typeof parent.mechanic==="object" && !Array.isArray(parent.mechanic)){
  const kind=parent.mechanic.kind;
  if(kind==="firstHitDodge")return ["onIncomingHit"];
  if(kind==="maintainStatFormula" || kind==="modifyEnemyReward")return ["periodically"];
  if(kind==="spreadDamageStatus")return ["onKill"];
  if(["grantAlliesTimedBuff","curseKiller"].includes(String(kind)))return ["onDeath"];
  if(kind==="armAutoChain")return ["onDodge"];
  if(["grantTimedBuff","applyDamageStatus","castFormulaSpell","gainRoomReward"].includes(String(kind)))return contract.resourceFormulaTriggers.filter(t=>t!=="onAutoAttack" && t!=="periodically");
 }
 if(key==="currency" && ["gainRoomReward","modifyEnemyReward"].includes(String(parent.kind)))return ["soulShards","bloodShards"];
 if(key==="statusId" && ["applyDamageStatus","spreadDamageStatus","curseKiller"].includes(String(parent.kind)))return ["shock"];
 if(key==="to" && parent.kind==="applyDamageStatus")return ["target"];
 if(key==="group" && parent.kind==="preventDeath")return ["deathPrevention"];
 if(key==="trigger" && typeof parent.mechanic==="object" && parent.mechanic && !Array.isArray(parent.mechanic) && parent.mechanic.kind==="preventDeath")return ["onBeforeDeath"];
 if(key==="trigger" && typeof parent.mechanic==="object" && parent.mechanic && !Array.isArray(parent.mechanic) && parent.mechanic.kind==="grantInvulnerability")return contract.resourceFormulaTriggers.filter(t=>t!=="onAutoAttack");
 if(key==="resource" && parent.kind==="gainResourceByFormula")return contract.resourceActionPools;
 if(key==="trigger" && typeof parent.mechanic==="object" && parent.mechanic && !Array.isArray(parent.mechanic) && parent.mechanic.kind==="gainResourceByFormula")return contract.resourceFormulaTriggers;
 if(key==="element" && parent.kind==="gainResourceByFormula")return contract.elements;
 if(key==="element" && where.includes(".resource."))return contract.elements;
 if(key==="scope" && where.includes(".hitDamage.counter."))return ["sameTarget","anyTarget"];
 if(key==="scope")return "path" in parent?["caster","target","event"]:["caster","target"];
 if(key==="pool" && where.includes(".resource."))return contract.ruleResourcePools;
 if(key==="measure" && where.includes(".resource."))return contract.ruleResourceMeasures;
 if(key==="id" && where.includes(".counter."))return contract.counterKeys;
 if(key==="op")return contract.ruleOperators;
 if(key==="calc")return contract.ruleCalculations;
 if(key==="round")return contract.ruleRoundings;
 if(["stat","statGiven","statBased"].includes(key))return key === "statGiven" ? contract.statPaths : key === "statBased" ? contract.statSources : [...contract.statPaths,"currentHpPercentage","currentManaPercentage","totalBonusFlatDamage",...contract.resourceStatAliases,...("percentages" in parent ? contract.statSources.filter(s=>s.startsWith("stacks.")) : [])];
 if(where.includes(".stacking.")){
  if(key==="event")return contract.stackEvents;
  if(key==="stackResetCondition")return contract.stackResets;
  if(key==="rewardResetCondition")return ["room_start","run_start","never"];
  if(key==="stackRewardMode")return contract.stackRewardModes;
  if(key==="stackOverflowMode")return contract.stackOverflowModes;
  if(key==="stackConsumeMode")return ["threshold","reset"];
  if(key==="currentStackScope")return ["relic","room","run"];
  if(key==="kind" && where.includes(".rewardPerObjective."))return contract.stackRewardKinds;
 }
 if(key==="metric" && where.includes(".objective."))return ["count","amount","elapsed"];
 if(key==="operator" && where.toLowerCase().includes("condition"))return NUMERIC_COMPARISON_OPERATORS;
 if(key==="healingMode")return ["increase","absorb"];
 if(key==="operation")return ["multiply","perMissingStatStep"];
 if(key==="counter" && where.includes(".condition."))return contract.counterKeys;
 if(key==="event" && !where.includes(".stacking."))return contract.eventAmounts;
 if(key==="mode" && where.includes(".targeting."))return contract.targetingModes;
 if(key==="appliesTo" && where.includes(".hitDamage."))return ["auto-attack","spell","any"];
 if(key==="damageType" && where.includes(".hitDamage."))return ["normal","true"];
 if(key==="element" && where.includes(".hitDamage."))return contract.elements;
 if(key==="cooldown" && where.includes(".modifierPolicy."))return ["affected","fixed"];
 if(key==="projectileCount" && where.includes(".modifierPolicy."))return ["affected","fixed"];
 if(key==="stackId" || key==="stackRelicId")return undefined; // IDs, never display-name selectors
 if(key==="trigger")return contract.triggers;
 if(key==="tier")return contract.tiers;
 if(key==="act")return where.includes(".spell.") || where.includes(".onThreshold.") ? contract.spellActs : contract.acts;
 if(key==="condition" && typeof parent.condition==="string")return contract.conditions; // legacy drafts need migration
 if(key==="kind")return contract.mechanicKinds;
 if(key==="element")return [...contract.elements,"random","selectedElement"];
 if(key==="type")return where==="relic.type"?contract.types:where.toLowerCase().includes("condition")?(where.includes(".spell.") || where.includes(".onThreshold.")?contract.spellConditions:contract.conditions):contract.spellTypes;
 return undefined;
}
/** Arbitrary nested fields are editable; validation decides what the engine supports. */
export function StructuredJsonEditor({value,onChange,where="relic",depth=0,options,hiddenRootKeys=[],hiddenKeysByPath={},allowAdd=true,lockRootIdentity=true,compactNumberArrays=false,protectEffectIdentity=false}:{value:JsonValue;onChange:(value:JsonValue)=>void;where?:string;depth?:number;options?:readonly string[];hiddenRootKeys?:readonly string[];hiddenKeysByPath?:Record<string,readonly string[]>;allowAdd?:boolean;lockRootIdentity?:boolean;compactNumberArrays?:boolean;protectEffectIdentity?:boolean}){
 const [newKey,setNewKey]=useState("");const [newType,setNewType]=useState("number");
 if(typeof value==="number")return <NumberField key={String(value)} value={value} onChange={onChange} label={where}/>;
 if(typeof value==="boolean")return <label className="relic-json-check"><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)}/>{value?"true":"false"}</label>;
 if(typeof value==="string")return options?<select aria-label={where} value={value} onChange={e=>onChange(e.target.value)}>{!options.includes(value)&&<option value={value}>{value}</option>}{options.map(v=><option key={v}>{v}</option>)}</select>:<input aria-label={where} value={value} onChange={e=>onChange(e.target.value)}/>;
 if(value===null)return <span>null (use JSON to change type)</span>;
 if(Array.isArray(value)){
  const numeric=!where.endsWith(".list") && value.length>0 && value.every(v=>typeof v==="number");
  if(numeric && compactNumberArrays)return <NumberListField value={value as number[]} onChange={onChange} label={where}/>;
  return <div className={numeric?"relic-json-ranks":"relic-json-array"}>
   {value.map((child,index)=><div className="relic-json-item" key={index}><span className="relic-json-index">{numeric?`L${index+1}`:`#${index+1}`}</span><StructuredJsonEditor value={child} where={`${where}.${index}`} depth={depth+1} hiddenRootKeys={hiddenRootKeys} hiddenKeysByPath={hiddenKeysByPath} allowAdd={allowAdd} compactNumberArrays={compactNumberArrays} protectEffectIdentity={protectEffectIdentity} onChange={next=>onChange(value.map((v,i)=>i===index?next:v))}/><button type="button" aria-label={`Remove ${where}.${index}`} onClick={()=>onChange(value.filter((_,i)=>i!==index))}>×</button>{!numeric && <button type="button" onClick={()=>onChange([...value.slice(0,index+1),JSON.parse(print(child)),...value.slice(index+1)])}>Duplicate</button>}</div>)}
   <button type="button" onClick={()=>onChange([...value,numeric?value[value.length-1]:value.length?JSON.parse(print(value[value.length-1])):{}])}>{numeric?"+ Rank":"+ Item"}</button>
   {value.length===0 && <small>Empty array: add a template above or use JSON to set its item type.</small>}
  </div>;
 }
 const object=value as Record<string,JsonValue>;
 return <div className="relic-json-object">{Object.entries(object).filter(([key])=>(depth!==0||!hiddenRootKeys.includes(key)) && !(hiddenKeysByPath[where]??[]).includes(key)).map(([key,child])=>{
  const childPath=`${where}.${key}`;const locked=lockRootIdentity && depth===0 && ["id","type"].includes(key);const nested=child!==null && typeof child==="object" && !(Array.isArray(child)&&child.every(v=>typeof v==="number"));
  const actionParameter=where.endsWith(".parameters");const parameterObject=depth===0&&key==="parameters";const requiredEffectField=protectEffectIdentity && depth===0 && /(?:^|\.)effects\.\d+$/.test(where) && ["trigger","act"].includes(key);
  const field=<StructuredJsonEditor value={child} where={childPath} depth={depth+1} options={choices(key,object,childPath)} hiddenRootKeys={hiddenRootKeys} hiddenKeysByPath={hiddenKeysByPath} allowAdd={allowAdd} compactNumberArrays={compactNumberArrays} protectEffectIdentity={protectEffectIdentity} onChange={next=>onChange({...object,[key]:next})}/>;
  return <div className="relic-json-field" key={key}>{nested?<details open={depth<1}><summary>{key}<span>{Array.isArray(child)?`${child.length} items`:"object"}</span></summary>{field}</details>:<div className="relic-json-leaf"><span>{key}</span>{locked?<input readOnly value={String(child)} aria-label={`${key} (stable reference)`}/>:field}</div>}{actionParameter?<button type="button" className="relic-json-remove" aria-label={`Reset ${childPath}`} onClick={()=>onChange({...object,[key]:resetActionParameter(key,child)})}>Reset</button>:!locked&&!parameterObject&&!requiredEffectField&&<button type="button" className="relic-json-remove" aria-label={`Remove ${childPath}`} onClick={()=>{const next={...object};delete next[key];onChange(next);}}>Remove</button>}</div>;
 })}
 {allowAdd&&<div className="relic-json-add"><input aria-label={`New property name in ${where}`} placeholder="New property" value={newKey} onChange={e=>setNewKey(e.target.value)}/><select aria-label="New property type" value={newType} onChange={e=>setNewType(e.target.value)}>{["number","string","boolean","array","object"].map(type=><option key={type}>{type}</option>)}</select><button type="button" disabled={!newKey.trim() || newKey.trim() in object || (depth===0&&hiddenRootKeys.includes(newKey.trim())) || ["__proto__","prototype","constructor"].includes(newKey.trim())} onClick={()=>{
  onChange({...object,[newKey.trim()]:newType==="number"?0:newType==="boolean"?false:newType==="array"?[]:newType==="object"?{}:""});setNewKey("");
 }}>+ Field</button></div>}</div>;
}
