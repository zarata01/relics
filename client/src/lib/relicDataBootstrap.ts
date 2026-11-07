import { normalizeRelicDefinition } from "@shared/readableRelic.mjs";
import { ALL_RELICS, RELIC_TAGS } from "@/lib/relics";
import { validateRelicDefinition } from "@shared/relicEditorSchema";
/** Called once before mounting React or creating any creature/relic runtime. */
export async function loadServerRelicData() {
 const response=await fetch("/api/relic-data",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error(`Relic server returned ${response.status}`);
 const data=await response.json();
 if(!data.overrides || typeof data.overrides!=="object" || Array.isArray(data.overrides))throw new Error("Invalid relic server response");
 const updates:Array<{target:typeof ALL_RELICS[number];definition:Record<string,any>}>=[];
 for(const [id,definition] of Object.entries(data.overrides)){
  const target=ALL_RELICS.find(r=>r.id===id);
  if(!target)throw new Error(`Unknown saved relic: ${id}; align client and server builds`);
  const issues=validateRelicDefinition(definition,target);
  if(issues.length)throw new Error(`Saved relic ${id} is incompatible: ${issues[0].message}`);
  updates.push({target,definition:normalizeRelicDefinition(definition) as Record<string,any>});
 }
 // Validate the entire response before replacing any canonical definition. In-place
 // replacement keeps soul/body maps, ordinary arrays and imported objects aligned.
 for(const {target,definition} of updates){
  for(const key of Object.keys(target))delete (target as unknown as Record<string,unknown>)[key];
  Object.assign(target,definition);
 }
 for(const relic of ALL_RELICS)for(const tag of relic.tags)if(!RELIC_TAGS.includes(tag))RELIC_TAGS.push(tag);
}
