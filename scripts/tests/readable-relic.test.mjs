// Authored acceptance tests. NOT run as part of v192 delivery.
// Run only after explicit owner permission: node --test scripts/tests/readable-relic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeRelicDefinition,createReadableRelicDraft} from '../../shared/readableRelic.mjs';
const read=path=>JSON.parse(fs.readFileSync(new URL(path,import.meta.url),'utf8'));
const references=read('../fixtures/examples/readable-relics/v191-native-reference.json');
for(const expected of references)test(`${expected.id}: readable compilation preserves v191 native structure`,()=>{
 const source=read(`../../client/src/config/relics/${expected.id}.json`);
 const before=JSON.stringify(source);
 assert.deepEqual(normalizeRelicDefinition(source),expected);
 assert.equal(JSON.stringify(source),before,'Do not mutate human-authored source');
});
test('native definitions retain identity; readable compilation is idempotent',()=>{
 const old=references[0];assert.equal(normalizeRelicDefinition(old),old);
 const compiled=normalizeRelicDefinition(createReadableRelicDraft(old));assert.deepEqual(compiled,old);
 assert.equal(normalizeRelicDefinition(compiled),compiled);
});
const base=()=>({format:'readable-relic/v1',id:'example',name:'Example',type:'test',tier:'uncommon',maxLevel:2,image:'/relics/example.svg',description:'Example',tags:[]});
test('constants, exact rank vectors, aliases and field errors',()=>{
 const s={...base(),stats:{'burn.chance':100,'lightning.control':[1,2]}};
 const e=normalizeRelicDefinition(s).effects;assert.deepEqual(e[0].values,[100,100]);assert.equal(e[0].parameters.stat,'elements.fire.igniteChance');
 assert.throws(()=>normalizeRelicDefinition({...s,stats:{maxMana:[1]}}),/exactly 2/);
 assert.throws(()=>normalizeRelicDefinition({...s,statts:{}}),/statts/);
 assert.throws(()=>normalizeRelicDefinition({...s,format:'readable-relic/v99'}),/version/);
 assert.throws(()=>normalizeRelicDefinition({...s,effects:[]}),/Unknown field/);
 assert.throws(()=>normalizeRelicDefinition(JSON.parse('{"format":"readable-relic/v1","__proto__":{}}')),/Unsafe/);
});
test('formulas remain data; no string arithmetic evaluation',()=>{
 const s={...base(),behaviors:[{id:'mana',on:'damage.dealt',action:{type:'gainResource',resource:'mana',amount:{sum:[{perRank:[2,4]},{percentOf:{percent:1,value:{resource:'target.hp.maximum'}}}]}}}]};
 assert.deepEqual(normalizeRelicDefinition(s).effects[0].mechanic.amount,{calc:'add',values:[{levels:[2,4]},{calc:'multiply',values:[{calc:'divide',values:[1,100]},{resource:{scope:'target',pool:'hp',measure:'maximum'}}]}]});
});
test('native conversion never reorders mixed legacy effects or loses bank definitions',()=>{
 for(const old of references)assert.deepEqual(normalizeRelicDefinition(createReadableRelicDraft(old)),old);
});

test('timed buff uses the existing refreshing stack engine, without inventing cooldown support',()=>{
 const s={...base(),behaviors:[{id:'buff',on:'spell.cast',action:{type:'grantBuff',buff:{id:'b',name:'B',durationSeconds:3,maxStacks:5,stats:{increasedMoveSpeed:1}}}}]};
 const m=normalizeRelicDefinition(s).effects[0].mechanic;assert.equal(m.kind,'grantTimedBuff');assert.deepEqual(m.durationSeconds,[3,3]);assert.deepEqual(m.maxLevels,[5,5]);
 s.behaviors[0].cooldownSeconds=1;assert.throws(()=>normalizeRelicDefinition(s),/no separate cooldown/);
});
