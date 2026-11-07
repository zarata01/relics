/** Build-time data synchronization only; does not import or execute game code. */
import fs from 'node:fs';
import { normalizeRelicDefinition, isReadableRelic, READABLE_RELIC_FORMAT, READABLE_EVENTS } from '../shared/readableRelic.mjs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const strings = text => [...text.matchAll(/"([^"]+)"/g)].map(m => m[1]);
const constants = read('client/src/lib/relicTypes.ts');
const list = name => strings(constants.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? '');
const source = name => read(`client/src/lib/${name}.ts`);
const union = (name, file) => strings(source(file).match(new RegExp(`export type ${name} = ([\\s\\S]*?);`))?.[1] ?? '');
const field = (name, file, key) => strings(source(file).match(new RegExp(`export type ${name} = [\\s\\S]*?${key}: ([^;]+);`))?.[1] ?? '');
const files = new Set();
for (const file of ['relics', 'progressionTree']) {
 for (const m of source(file).matchAll(/from "@\/config\/relics\/([^"\n]+\.json)"/g)) files.add(m[1]);
}
const sourceCatalog = [...files].sort().map(file => JSON.parse(read(`client/src/config/relics/${file}`)));
const bodyIndex = read('client/src/config/bodyAscensionRelics/index.ts');
const bodyIds = strings(bodyIndex.match(/export const BODY_ASCENSION_RELIC_IDS = \[([\s\S]*?)\] as const/)?.[1] ?? '');
if (!bodyIds.length) throw new Error('Cannot read body ascension relic index');
sourceCatalog.push(...bodyIds.map(id => JSON.parse(read(`client/src/config/bodyAscensionRelics/${id}.json`))));
const catalog = sourceCatalog.map(normalizeRelicDefinition);
// Preserve human-authored source for Workshop editing; runtime defaults remain canonical.
fs.writeFileSync(path.join(root,'shared','relicAuthoringDefaults.json'), JSON.stringify(sourceCatalog.filter(isReadableRelic),null,2)+'\n');
const creature = source('creature');
const numericFields = name => [...(creature.match(new RegExp(`export type ${name} = \{([\\s\\S]*?)\};`))?.[1] ?? '').matchAll(/(\w+): number/g)].map(m=>m[1]);
const elements = strings(creature.match(/export const CREATURE_ELEMENTS = \[([^\]]+)\]/)?.[1] ?? '');
const statPaths = [...numericFields('CreatureStats'), ...elements.flatMap(element=>numericFields('ElementStats').map(stat=>`elements.${element}.${stat}`))];
const counterKeys = strings(source('counters').match(/export const COUNTER_KEYS = \[([\s\S]*?)\] as const/)?.[1] ?? '');
if(new Set(catalog.map(r=>r.id)).size !== catalog.length) throw new Error('Duplicate relic ID in source catalog');
const stackConstants = read('client/src/lib/relicStackingTypes.ts');
const stackList = name => strings(stackConstants.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? '');
const sharedStackSources = [...new Set(catalog.flatMap(r => (r.stacking ?? []).flatMap(t => t.completedStack ? [`stacks.${t.completedStack.id}`] : [])))];
const damageSource = read('shared/relicDamageConditions.ts');
const damageList = name => strings(damageSource.split('\n').find(line=>line.startsWith(`export const ${name} = [`)) ?? '');
const ruleSource = read('shared/relicRuleConditions.ts');
const ruleList = name => strings(ruleSource.split('\n').find(line=>line.startsWith(`export const ${name} = [`)) ?? '');
const battleSource = read('shared/relicBattleCapabilities.ts');
const battleList = name => strings(battleSource.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? '');
const contract = { readableFormat:READABLE_RELIC_FORMAT,readableEvents:Object.keys(READABLE_EVENTS),resourceActionPools:battleList('RESOURCE_ACTION_POOLS'),resourceFormulaTriggers:[...battleList('COMPLETED_BATTLE_TRIGGERS'),...battleList('RESOURCE_FORMULA_EXTRA_TRIGGERS')],ruleOperators:ruleList('RULE_COMPARISON_OPERATORS'),ruleCalculations:ruleList('RULE_CALCULATIONS'),ruleRoundings:ruleList('RULE_ROUNDINGS'),ruleResourcePools:ruleList('RESOURCE_RULE_POOLS'),ruleResourceMeasures:ruleList('RESOURCE_RULE_MEASURES'),damageMetrics:damageList('DAMAGE_METRICS'),damageElements:damageList('DAMAGE_ELEMENTS'),damageNatures:damageList('DAMAGE_NATURES'),
 damageClasses:["primary","secondary"], secondaryScalingFields:["radius","range","speed","projectileCount"], effectNodeActivationLimit:3, version: 6, stackBasedResourceTriggers:list("STACK_BASED_RESOURCE_TRIGGERS"),stackBasedResourceStats:list("STACK_BASED_RESOURCE_STATS"), stackEvents: stackList('STACK_EVENTS'), stackResets: stackList('STACK_RESETS'), stackRewardModes: stackList('STACK_REWARD_MODES'), stackOverflowModes: stackList('STACK_OVERFLOW_MODES'), stackRewardKinds: ['stat','resource','temporaryShield','spell'], types: list('RELIC_TYPES'), tiers: list('RELIC_TIERS'),
 triggers: list('TRIGGERS'), acts: list('ACTS'), conditions: list('CONDITIONS'),
 spellActs: field('SpellEffect', 'spellSystem', 'act'),
 spellConditions: field('SpellCondition', 'spellSystem', 'type'),
 mechanicKinds: [...source('structuredRelicTypes').matchAll(/kind: "([^"]+)"/g)].map(m => m[1]),
 eventAmounts: union('StructuredEventAmount', 'structuredRelicTypes'),
 elements, statPaths, counterKeys,
 resourceStatAliases: ['hp','health','mana','shield','spellShields'],
 statSources: ['shielded','attackSpeedIncreasePercent',...elements.flatMap(e=>[`elements.${e}.totalResistance`,`elements.${e}.cappedResistance`]),...statPaths, ...statPaths.map(path=>`final.${path}`),...statPaths.map(path=>`bonusFlat.${path}`), 'missingHpPercentage', 'missingMana', 'totalBonusFlatDamage', 'currentHpPercentage', 'currentManaPercentage', ...counterKeys, ...sharedStackSources],
 spellTypes: field('RelicSpellDefinition', 'relicSpellTypes', 'type'),
 targetingModes: strings(source('relicSpellTypes').match(/mode: ([^;]+); range/)?.[1] ?? ''),
};
for (const key of ['resourceActionPools','resourceFormulaTriggers','ruleOperators','ruleCalculations','ruleRoundings','ruleResourcePools','ruleResourceMeasures','damageMetrics','damageElements','damageNatures','stackBasedResourceTriggers','stackBasedResourceStats','stackEvents','stackResets','stackRewardModes','stackOverflowModes','types','tiers','triggers','acts','conditions','spellActs','spellConditions','mechanicKinds','eventAmounts','elements','statPaths','spellTypes','targetingModes']) {
 if(!contract[key]?.length) throw new Error(`Cannot extract editor vocabulary: ${key}; update source parser before publishing`);
}
for (const [file, value] of [['relicCatalogDefaults.json',catalog],['relicEditorContract.json',contract]]) {
 fs.writeFileSync(path.join(root,'shared',file), JSON.stringify(value,null,2)+'\n');
}
