/** Data-only authoring adapter. No combat imports, eval, scripts or game execution.
 * Readable JSON is compiled ONCE at the loading boundary, never on every hit.
 * Native engine JSON remains supported and retains its object identity.
 */
export const READABLE_RELIC_FORMAT = 'readable-relic/v1';
export const READABLE_EVENTS = Object.freeze({
  'equip':'onEquipe', 'spell.hit':'onSpellHit', 'spell.cast':'onSuccessfulSpellCast',
  'auto.performed':'onAutoAttack', 'auto.hit':'onAutoAttackHit', 'hit.landed':'onHitLanded',
  'hit.taken':'onHitTaken', 'damage.dealt':'onDamageDealt', 'damage.taken':'onDamageTaken',
  'ailment.applied':'onAilmentApplied', 'ailment.received':'onAilmentReceived',
  'enemy.killed':'onKill', 'elite.killed':'onEliteKill', 'dodge':'onDodge', 'block':'onBlock',
  'room.completed':'onRoomCompleted', 'shield.broken':'onShieldBroken',
  'healed':'onHeal', 'overhealed':'onOverheal', 'mana.gained':'onManaGained',
  'mana.spent':'onManaSpent', 'mana.regenerated':'onManaRegenerated',
});
const metadata = ['id','name','description','tier','type','maxLevel','image','tags','dropRestricted','statLabel','upgradeName','bodyLevelRequired','levelValues'];
const dangerous = new Set(['__proto__','constructor','prototype']);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function fail(path,message){ throw new Error(`${path}: ${message}`); }
function object(value,path){if(!value || typeof value!=='object' || Array.isArray(value))fail(path,'Expected an object');return value;}
function keys(value,allowed,path){object(value,path);for(const k of Object.keys(value))if(!allowed.includes(k))fail(`${path}.${k}`,'Unknown field (possible typo)');}
function list(value,path){if(!Array.isArray(value))fail(path,'Expected an array');return value;}
function text(value,path){if(typeof value!=='string' || !value.length)fail(path,'Expected a non-empty string');return value;}
function number(value,path){if(typeof value!=='number' || !Number.isFinite(value))fail(path,'Expected a finite number');return value;}
function safeTree(node,path='relic',depth=0,budget={left:20000}){
 if(--budget.left<0)fail(path,'Authoring payload exceeds 20000 nodes');
 if(depth>40)fail(path,'Maximum nesting depth is 40');
 if(node && typeof node==='object')for(const [k,v] of Object.entries(node)){
  if(dangerous.has(k))fail(`${path}.${k}`,'Unsafe object key');safeTree(v,`${path}.${k}`,depth+1,budget);
 }
}
export function isReadableRelic(value){return !!value && typeof value==='object' && value.format===READABLE_RELIC_FORMAT;}
export function readableStatPath(value){
 let path=text(value,'stat');
 path=path.replace(/^lightning\./,'elements.light.').replace(/^(fire|cold|chaos|physical)\./,'elements.$1.');
 const aliases={ 'burn.chance':'burnChance', 'burn.durationSeconds':'burnDurationSeconds', 'burn.tickIntervalSeconds':'burnTickIntervalSeconds', 'burn.damagePercent':'burnDamagePercent', 'burn.durationPercent':'increasedBurnDuration',
  'burn.tickSpeedPercent':'increasedBurnTickSpeed', 'burn.damageIncreasePercent':'increasedBurnDamage', 'burn.instantPercent':'instantBurnDamagePercent', 'burn.spreadChance':'burnSpreadChance',
  'bleed.chance':'bleedChance', 'bleed.durationSeconds':'bleedDurationSeconds', 'bleed.tickIntervalSeconds':'bleedTickIntervalSeconds', 'bleed.damagePercent':'bleedDamagePercent',
  'chill.chance':'chillChance', 'chill.effect':'chillEffect', 'chill.extraEffect':'additionalChillEffect', 'chill.effectiveness':'increasedChillEffectiveness', 'chill.durationSeconds':'chillDurationSeconds', 'chill.durationPercent':'increasedChillDuration',
  'freeze.chance':'freezeChance', 'freeze.durationSeconds':'freezeDurationSeconds', 'freeze.durationPercent':'increasedFreezeDuration',
  'shock.chance':'shockChance', 'shock.effect':'shockEffect', 'shock.effectiveness':'increasedShockEffect', 'shock.durationSeconds':'shockDurationSeconds', 'shock.extraDurationSeconds':'shockDurationSeconds',
  'thermalShatter.damagePercent':'increasedThermalShatterDamage', 'dot.tickSpeedPercent':'increasedDotTickSpeed' };
 path=own(aliases,path)?aliases[path]:path;
 if(path.split('.').some(k=>dangerous.has(k)))fail('stat','Unsafe property path');return path;
}
function ranks(value,rankCount,path){
 if(typeof value==='number')return Array(rankCount).fill(number(value,path));
 if(value && !Array.isArray(value) && own(value,'perRank')){keys(value,['perRank'],path);value=value.perRank;}
 const out=list(value,path).map((n,i)=>number(n,`${path}[${i}]`));
 if(out.length!==rankCount)fail(path,`Expected exactly ${rankCount} rank values, or a scalar constant`);return out;
}
function event(value,path){const name=text(value,path);if(!own(READABLE_EVENTS,name))fail(path,'Unknown event; use a documented readable event or advanced native effects');return READABLE_EVENTS[name];}
function formula(value,n,path){
 if(typeof value==='number'||typeof value==='string'||typeof value==='boolean')return value;
 object(value,path);
 const variants=Object.keys(value);if(variants.length!==1)fail(path,'A formula has exactly one operator');
 const [op]=variants,v=value[op];
 if(op==='perRank')return {levels:ranks(v,n,path+'.perRank')};
 if(op==='read'){
  const [scope,...parts]=text(v,path+'.read').split('.');
  if(!['event','caster','target'].includes(scope)||!parts.length)fail(path,'read must start event., caster. or target.');
  const prop=parts.join('.');if(prop.split('.').some(k=>dangerous.has(k)))fail(path,'Unsafe read path');
  return {scope,path:scope==='event'?prop:readableStatPath(prop)};
 }
 if(op==='resource'){
  const [scope,pool,measure,...extra]=text(v,path+'.resource').split('.');
  if(!['caster','target'].includes(scope)||!['hp','mana','shield','spellShields'].includes(pool)||!['current','maximum','missing','percent','missingPercent'].includes(measure)||extra.length)fail(path,'Use caster|target.hp|mana|shield|spellShields.current|maximum|missing|percent|missingPercent');
  return {resource:{scope,pool,measure}};
 }
 const operations={sum:'add',subtract:'subtract',product:'multiply',divide:'divide',min:'min',max:'max',modulo:'modulo'};
 if(own(operations,op)){
  const args=list(v,path+'.'+op);if(args.length<1||args.length>64 || (['subtract','divide','modulo'].includes(op)&&args.length!==2))fail(path,'Invalid operand count');
  return {calc:operations[op],values:args.map((x,i)=>formula(x,n,`${path}.${op}[${i}]`))};
 }
 if(op==='percentOf'){
  keys(v,['percent','value'],path+'.percentOf');
  // Engine `percent` means a ratio (value/of*100), NOT percent-of.
  return {calc:'multiply',values:[{calc:'divide',values:[formula(v.percent,n,path+'.percentOf.percent'),100]},formula(v.value,n,path+'.percentOf.value')]};
 }
 if(['floor','ceil','round','abs'].includes(op))return {round:op,value:formula(v,n,path+'.'+op)};
 if(op==='native')return v; // Explicit escape hatch; engine validator remains authoritative.
 fail(path,`Unknown formula operator: ${op}`);
}
function when(value,n,path){
 if(value===undefined)return undefined;
 object(value,path);
 // Compact field matching: every listed comparison must hold. A plain value
 // means equality; an object names one explicit comparison (includes, above...).
 const entries=Object.entries(value);
 if(entries.length && entries.every(([key])=>/^(event|caster|target)\./.test(key))){
  const rules=entries.map(([key,expected])=>{
   const comparison=expected && typeof expected==='object' && !Array.isArray(expected)?expected:{equals:expected};
   keys(comparison,['equals','notEquals','above','atLeast','below','atMost','includes','in'],path+'.'+key);
   return when({value:{read:key},...comparison},n,path+'.'+key);
  });return rules.length===1?rules[0]:{all:rules};
 }
 for(const op of ['all','any'])if(own(value,op)){keys(value,[op],path);return {[op]:list(value[op],path+'.'+op).map((v,i)=>when(v,n,`${path}.${op}[${i}]`))};}
 if(own(value,'not')){keys(value,['not'],path);return {not:when(value.not,n,path+'.not')};}
 if(own(value,'native')){keys(value,['native'],path);return value.native;}
 keys(value,['value','equals','notEquals','above','atLeast','below','atMost','includes','in'],path);
 const map={equals:'eq',notEquals:'ne',above:'gt',atLeast:'gte',below:'lt',atMost:'lte',includes:'includes',in:'in'};
 const ops=Object.keys(map).filter(k=>own(value,k));if(ops.length!==1 || !own(value,'value'))fail(path,'Use value plus exactly one comparison, or all/any/not');
 const op=ops[0];
 return {left:formula(value.value,n,path+'.value'),op:map[op],right:op==='in'?{list:list(value[op],path+'.in').map((x,i)=>formula(x,n,`${path}.in[${i}]`))}:formula(value[op],n,path+'.'+op)};
}
function spellAmount(value,n,path){
 if(typeof value==='number')return number(value,path);
 if(Array.isArray(value)||own(object(value,path),'perRank'))return ranks(value,n,path);
 keys(value,['native'],path);return value.native;
}
/** Reusable spell templates are JSON data, scoped to one relic; no file/network lookup. */
function compileSpell(value,n,path){
 object(value,path);
 if(own(value,'native')){keys(value,['native'],path);return value.native;}
 keys(value,['id','name','description','shape','damageClass','element','damage','components','cooldownSeconds','target','area','projectile','animation'],path);
 const shape=text(value.shape,path+'.shape');if(!['aoe','projectile'].includes(shape))fail(path+'.shape','Readable spells currently support aoe and projectile; use native for other engine shapes');
 const target=value.target??'eventTarget';if(!['eventTarget','nearestEnemy','self'].includes(target))fail(path+'.target','Use eventTarget, nearestEnemy or self');
 const out={id:text(value.id,path+'.id'),name:text(value.name,path+'.name'),type:shape,cooldown:ranks(value.cooldownSeconds??0,n,path+'.cooldownSeconds'),targeting:{mode:target}};
 if(value.description!==undefined)out.description=value.description;
 if(value.damageClass!==undefined)out.damageClass=value.damageClass;
 if(value.element!==undefined)out.element=value.element==='lightning'?'light':value.element;
 if(value.damage!==undefined)out.damage=spellAmount(value.damage,n,path+'.damage');
 if(value.components!==undefined)out.damages=list(value.components,path+'.components').map((v,i)=>{const p=`${path}.components[${i}]`;keys(v,['element','damage'],p);return {element:v.element==='lightning'?'light':v.element,amount:spellAmount(v.damage,n,p+'.damage')};});
 if(own(value,'area')){
  if(shape!=='aoe')fail(path+'.area','Only AoE spells have area');keys(value.area,['radiusMeters','center'],path+'.area');
  out.radius=number(value.area.radiusMeters,path+'.area.radiusMeters');out.distanceUnit='meters';out.center=value.area.center??'target';
 }
 if(own(value,'projectile')){
  if(shape!=='projectile')fail(path+'.projectile','Only projectile spells have projectile settings');const p=value.projectile;
  keys(p,['count','speed','flight','visual'],path+'.projectile');out.projectileCount=ranks(p.count??1,n,path+'.projectile.count');
  out.delivery={};for(const k of ['speed','flight','visual'])if(p[k]!==undefined)out.delivery[k]=p[k];
 }
 if(value.animation!==undefined)out.animation=value.animation;
 return out;
}
export function normalizeRelicDefinition(input){
 // Unknown versions must not silently become no-effect legacy relics.
 if(!input || typeof input!=='object')return input;
 if(own(input,'format') && input.format!==READABLE_RELIC_FORMAT)fail('relic.format','Unsupported readable format version');
 if(!isReadableRelic(input))return input;
 safeTree(input);
 keys(input,[...metadata,'format','notes','stats','spells','behaviors','objectives','advanced'],'relic');
 const n=input.maxLevel;if(!Number.isInteger(n)||n<1||n>100)fail('relic.maxLevel','Readable relics need an explicit rank count from 1 to 100');
 const out={};for(const k of metadata)if(own(input,k))out[k]=input[k];out.effects=[];
 const stats=(map,path,bank)=>{
  object(map,path);for(const [stat,amount] of Object.entries(map))out.effects.push(bank?{trigger:'onEquipe',act:'giveStatsBasedOnStack',parameters:{stackId:bank,statGiven:readableStatPath(stat),operation:'multiply'},values:ranks(amount,n,path+'.'+stat)}:{trigger:'onEquipe',act:'addFlatStat',parameters:{stat:readableStatPath(stat)},values:ranks(amount,n,path+'.'+stat)});
 };
 if(own(input,'stats'))stats(input.stats,'relic.stats');
 const spells=Object.create(null);
 if(own(input,'spells')){object(input.spells,'relic.spells');for(const [key,v] of Object.entries(input.spells))spells[key]=compileSpell(v,n,`relic.spells.${key}`);}
 const getSpell=(id,path)=>{if(!own(spells,text(id,path)))fail(path,'Unknown local spell reference');return structuredClone(spells[id]);};
 const behaviorIds=new Set();
 for(const [i,b] of (input.behaviors===undefined?[]:list(input.behaviors,'relic.behaviors')).entries()){
  const path=`relic.behaviors[${i}]`;keys(b,['id','on','when','cooldownSeconds','action'],path);
  const id=text(b.id,path+'.id');if(behaviorIds.has(id))fail(path+'.id','Duplicate behavior ID');behaviorIds.add(id);
  const trigger=event(b.on,path+'.on'),rules=when(b.when,n,path+'.when'),cooldown=ranks(b.cooldownSeconds??0,n,path+'.cooldownSeconds');
  const a=object(b.action,path+'.action');let effect;
  if(a.type==='gainResource'){
   keys(a,['type','resource','amount','element'],path+'.action');
   const mechanic={kind:'gainResourceByFormula',resource:a.resource,amount:formula(a.amount,n,path+'.action.amount'),cooldown};
   if(a.element!==undefined)mechanic.element=a.element==='lightning'?'light':a.element;
   effect={trigger,act:'structured',parameters:{},values:Array(n).fill(1),mechanic};
  }else if(a.type==='grantBuff'){
   keys(a,['type','buff'],path+'.action');
   if(b.cooldownSeconds!==undefined)fail(path+'.cooldownSeconds','grantBuff has no separate cooldown; use its duration/stack cap');
   const buff=a.buff;keys(buff,['id','name','durationSeconds','maxStacks','stacksPerApplication','stats'],path+'.action.buff');
   const buffStats=object(buff.stats,path+'.action.buff.stats');
   const mechanic={kind:'grantTimedBuff',id:text(buff.id,path+'.action.buff.id'),name:text(buff.name,path+'.action.buff.name'),
    durationSeconds:ranks(buff.durationSeconds,n,path+'.action.buff.durationSeconds'),maxLevels:ranks(buff.maxStacks??1,n,path+'.action.buff.maxStacks'),
    levelsPerApplication:ranks(buff.stacksPerApplication??1,n,path+'.action.buff.stacksPerApplication'),
    stats:Object.entries(buffStats).map(([stat,v])=>({stat:readableStatPath(stat),values:ranks(v,n,path+'.action.buff.stats.'+stat)}))};
   effect={trigger,act:'structured',parameters:{},values:Array(n).fill(1),mechanic};
  }else if(a.type==='castSpell'){
   keys(a,['type','spell','damageFormula'],path+'.action');const spell=getSpell(a.spell,path+'.action.spell');
   if(a.damageFormula!==undefined)effect={trigger,act:'structured',parameters:{},values:Array(n).fill(1),mechanic:{kind:'castFormulaSpell',amount:formula(a.damageFormula,n,path+'.action.damageFormula'),spell,cooldown:b.cooldownSeconds===undefined?spell.cooldown:cooldown}};
   else{if(b.cooldownSeconds!==undefined)spell.cooldown=cooldown;effect={trigger,act:'castSpell',parameters:{},values:spell.cooldown,spell};}
  }else if(a.type==='native'){
   keys(a,['type','effect'],path+'.action');if(b.cooldownSeconds!==undefined)fail(path+'.cooldownSeconds','Native effects define their own cooldown');effect={...object(a.effect,path+'.action.effect'),trigger};
  }else fail(path+'.action.type','Use gainResource, grantBuff, castSpell or native');
  if(rules)effect.rules=effect.rules?{all:[effect.rules,rules]}:rules;out.effects.push(effect);
 }
 const ids=new Set(),banks=new Set();
 for(const [i,o] of (input.objectives===undefined?[]:list(input.objectives,'relic.objectives')).entries()){
  const path=`relic.objectives[${i}]`;keys(o,['id','name','on','when','every','reset','progress','bank','rewards','maxCompletions'],path);
  const id=text(o.id,path+'.id');if(ids.has(id))fail(path+'.id','Duplicate objective ID');ids.add(id);
  const reset=o.reset??'run';if(!['run','room','never'].includes(reset))fail(path+'.reset','Use run, room or never');
  const threshold=typeof o.every==='number'?o.every:ranks(o.every,n,path+'.every');
  const rules=when(o.when,n,path+'.when');const generator={event:event(o.on,path+'.on')};if(rules)generator.rules=rules;
  const track={enabled:true,stackNameOrID:id,name:o.name??id,stacksNeedForObjectiv:threshold,maxStacks:threshold,stacksPerTrigger:1,currentStackScope:reset==='never'?'run':reset,stackResetCondition:reset==='never'?'never':reset+'_start',stackOverflowMode:'carry',stackRewardMode:'repeat',rewardResetCondition:reset==='never'?'never':reset+'_start',maxRewards:o.maxCompletions??1000000,generators:[generator],rewardPerObjective:[]};
  if(o.progress){const p=o.progress;keys(p,['metric','amount','windowSeconds','perTarget','retainExtra','completionsPerEvent'],path+'.progress');track.objective={metric:p.metric??'count',retainExtraProgress:p.retainExtra??true,progressBarLimit:p.completionsPerEvent??-1};for(const k of ['windowSeconds','perTarget'])if(p[k]!==undefined)track.objective[k]=p[k];if(p.amount!==undefined)track.objective.amount=formula(p.amount,n,path+'.progress.amount');}
  if(o.bank){const b=o.bank;keys(b,['id','name','cap','earn','perStack'],path+'.bank');const bank=text(b.id,path+'.bank.id');if(banks.has(bank))fail(path+'.bank.id','Duplicate bank ID');banks.add(bank);
   track.completedStack={id:bank,name:b.name??o.name??bank,maxStacks:typeof b.cap==='number'?b.cap:ranks(b.cap,n,path+'.bank.cap'),stacksPerObjective:b.earn??1};
   if(b.perStack)stats(b.perStack,path+'.bank.perStack',bank);
  }
  for(const [j,r] of (o.rewards===undefined?[]:list(o.rewards,path+'.rewards')).entries()){
   const p=`${path}.rewards[${j}]`;
   if(r.type==='castSpell'){keys(r,['id','type','spell'],p);track.rewardPerObjective.push({id:text(r.id,p+'.id'),kind:'spell',spell:getSpell(r.spell,p+'.spell')});}
   else if(r.type==='native'){keys(r,['type','reward'],p);track.rewardPerObjective.push(r.reward);}
   else fail(p+'.type','Use castSpell or native');
  }
  (out.stacking??=[]).push(track);
 }
 if(own(input,'advanced')){keys(input.advanced,['effects','stacking'],'relic.advanced');if(input.advanced.effects)out.effects.push(...list(input.advanced.effects,'relic.advanced.effects'));if(input.advanced.stacking)(out.stacking??=[]).push(...list(input.advanced.stacking,'relic.advanced.stacking'));}
 return out;
}
/** Conservative conversion: unsupported legacy structures stay visibly native.
 * No guessed semantics, renamed saved stack IDs or hidden editor-only sidecar.
 */
export function createReadableRelicDraft(input){
 if(isReadableRelic(input))return structuredClone(input);
 object(input,'relic');
 const allowed=[...metadata,'effects','stacking'];for(const k of Object.keys(input))if(!allowed.includes(k))fail(`relic.${k}`,'Cannot convert this extra metadata automatically; keep native JSON');
 const out={format:READABLE_RELIC_FORMAT};for(const k of metadata)if(own(input,k))out[k]=structuredClone(input[k]);
 if(!Number.isInteger(out.maxLevel))fail('relic.maxLevel','Set maxLevel before converting');
 const stats={},other=[];
 for(const e of input.effects??[]){
  if(e.trigger==='onEquipe'&&e.act==='addFlatStat'&&Object.keys(e).every(k=>['trigger','act','parameters','values'].includes(k))&&Object.keys(e.parameters??{}).length===1&&e.parameters.stat&&Array.isArray(e.values)&&e.values.length===input.maxLevel&&!own(stats,e.parameters.stat))stats[e.parameters.stat]=structuredClone(e.values);
  else other.push(structuredClone(e));
 }
 if(Object.keys(stats).length)out.stats=stats;
 // Keep ALL effects in original order if any non-stat effects exist. Order is
 // part of effect-node identity; never reorder an imported legacy definition.
 if(other.length){delete out.stats;out.advanced={effects:structuredClone(input.effects??[])};}
 if(input.stacking){out.advanced??={};out.advanced.stacking=structuredClone(input.stacking);}
 return out;
}
