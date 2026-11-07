/** Verification runner: schema + semantic checks for bundled and readable sources. */
import fs from 'node:fs';
import {validateRelicDefinition} from '../../shared/relicEditorSchema';
import {normalizeRelicDefinition} from '../../shared/readableRelic.mjs';
const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8'));
const catalog=read('shared/relicCatalogDefaults.json');
const sources=read('shared/relicAuthoringDefaults.json');
const starters=['scripts/fixtures/examples/readable-relics/starter-stats.json','scripts/fixtures/examples/readable-relics/starter-buff.json'];
let failures=0;
for(const [group,definitions] of [['canonical',catalog],['readable',sources],['starter',starters.map(read)]] as const){
 let bad=0;
 for(const definition of definitions){
  const issues=validateRelicDefinition(definition);
  if(issues.length){bad++;console.log(JSON.stringify({group,id:definition.id,issues}));}
  if(group==='readable'){
   const base=catalog.find((item:any)=>item.id===definition.id);
   const extra=validateRelicDefinition(normalizeRelicDefinition(definition),base);
   if(extra.length){bad++;console.log(JSON.stringify({group:'baseline',id:definition.id,issues:extra}));}
  }
 }
 console.log(`${group}: ${definitions.length} definitions checked; ${bad} failures`);failures+=bad;
}
process.exitCode=failures?1:0;
