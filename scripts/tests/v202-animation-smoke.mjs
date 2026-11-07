// Opt-in real Vite/Chromium test; fresh browser storage, never an existing profile.
// Requires external Playwright + a Chromium installation; no shipped debug API.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import fs from 'node:fs';
import path from 'node:path';
const base=process.env.GAME_TEST_URL ?? 'http://127.0.0.1:3000';
const output=process.env.GAME_TEST_OUTPUT ?? path.resolve('test-results/v202');
fs.mkdirSync(output,{recursive:true});
const results=[],errors=[];
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await b.newContext({viewport:{width:1365,height:900},reducedMotion:'reduce'});
const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
function check(name,condition,details){results.push({name,passed:!!condition,details});console.log(condition?'PASS':'FAIL',name,JSON.stringify(details??''));}
const sleep=ms=>p.waitForTimeout(ms);
async function actors(room=false){return p.evaluate(room=>{function find(selector){const el=document.querySelector(selector);if(!el)return;let f=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))];while(f){if(f.memoizedProps?.creature)return f.memoizedProps.creature;f=f.return;}}const player=find(room?'.room-player .combat-portrait-collider':'.test-placeholder-player .combat-portrait-collider');const enemy=find(room?'.room-enemy .combat-portrait-collider':'.test-placeholder-enemy .combat-portrait-collider');window.__actors={player,enemy};return !!player&&!!enemy;},room);}
async function cast(){return p.evaluate(async()=>{const {player,enemy}=window.__actors;const {castSpell}=await import('/src/lib/casting.ts');return castSpell(player,'fire-ring',enemy).success;});}
async function sample(){return p.locator('.periodic-aura-visual').first().evaluate(e=>{const o=e.querySelector('.periodic-aura-outer'),i=e.querySelector('.periodic-aura-inner'),s=e.querySelector('.periodic-aura-sparks i');return {outer:o.style.transform,inner:i.style.transform,outerComputed:getComputedStyle(o).transform,innerComputed:getComputedStyle(i).transform,brightness:getComputedStyle(o).filter,glow:e.querySelector('.periodic-aura-glow').style.opacity,spark:s?.getAttribute('style'),sparks:e.querySelectorAll('.periodic-aura-sparks i').length};});}
async function hit(dot=false,avoid){return p.evaluate(async({dot,avoid})=>{const {player,enemy}=window.__actors;const {createAutoAttackProjectile}=await import('/src/lib/autoAttackProjectile.ts');const {resolveCreatureHit}=await import('/src/lib/damage/resolveHit.ts');enemy.stats.dodgeChance=avoid==='dodge'?100:0;enemy.stats.blockChance=avoid==='block'?100:0;let q=createAutoAttackProjectile(player,enemy);q.damages=[{element:dot?'fire':'physical',amount:dot?.45:20}];q.totalDamage=dot?.45:20;q.hitPolicy={canDodge:!!avoid,canBlock:!!avoid};if(dot){q.hitCategory='damageOverTime';q.damageClass='secondary';}const result=resolveCreatureHit(q);return {status:result.status,hpDamage:result.hpDamage};},{dot,avoid});}
async function flash(room=false){return p.locator(room?'.room-enemy .creature-svg-portrait':'.test-placeholder-enemy .creature-svg-portrait').first().evaluate(e=>({animation:getComputedStyle(e).animationName,filter:getComputedStyle(e).filter,reaction:e.closest('.combat-creature-art').className,dot:!!e.closest('.combat-dot-pulse'),dotFilter:getComputedStyle(e.closest('.combat-dot-art')).filter}));}
try{
 await p.goto(base+'/',{waitUntil:'networkidle'});await p.getByRole('textbox').first().fill('Animation Test Only');await p.getByRole('button',{name:/bind this character/i}).click();await p.waitForURL('**/main');await p.evaluate(()=>localStorage.setItem('relics.developer-mode.v1','true'));
 await p.goto(base+'/test-area',{waitUntil:'networkidle'});await sleep(200);
 check('real Test Area actors discovered',await actors());check('Fire Ring activation through real castSpell',await cast());await p.locator('.periodic-aura-outer').waitFor();
 check('Animated is explicit default even with reduced-motion OS',await p.getByRole('combobox',{name:'Fire and hit effects motion'}).inputValue()==='full');
 const samples=[];for(let n=0;n<26;n++){samples.push(await sample());await sleep(240);}
 const values=(key,part)=>samples.map(s=>Number(s[key].match(part)[1]));
 const scales=values('outer',/scale\(([^)]+)/),innerScales=values('inner',/scale\(([^)]+)/);
 const oAngles=values('outer',/rotate\(([-\d.]+)/),iAngles=values('inner',/rotate\(([-\d.]+)/);
 const delta=(a,b)=>((b-a+540)%360)-180;
 check('outer ring visibly rotates under OS reduce + Animated',samples.every(s=>s.outerComputed!=='none')&&oAngles.slice(1).every((v,i)=>delta(oAngles[i],v)>0));
 check('inner ring rotates in opposite direction',iAngles.slice(1).every((v,i)=>delta(iAngles[i],v)<0));
 check('inner ring is faster than outer',Math.abs(delta(iAngles[0],iAngles[1]))>delta(oAngles[0],oAngles[1]));
 check('outer grows and shrinks across full breathing cycle',Math.max(...scales)-Math.min(...scales)>.09,{min:Math.min(...scales),max:Math.max(...scales)});
 check('inner grows and shrinks independently',Math.max(...innerScales)-Math.min(...innerScales)>.055);
 check('brightness and transparent glow change in live DOM',new Set(samples.map(s=>s.brightness)).size>20&&new Set(samples.map(s=>s.glow)).size>20);
 check('24 independently moving, fading sparks',samples[0].sparks===24&&samples[0].spark!==samples[1].spark);
 await p.keyboard.press('p');const pausedA=await sample();await sleep(600);const pausedB=await sample();check('P freezes ring motion, glow and sparks',JSON.stringify(pausedA)===JSON.stringify(pausedB));await p.getByRole('button',{name:'Resume · P',exact:true}).click();await sleep(200);check('resume restarts animation',(await sample()).outer!==pausedB.outer);
 await p.getByRole('combobox',{name:'Fire and hit effects motion'}).selectOption('system');await sleep(50);check('System mode honors OS reduced motion',(await sample()).outerComputed==='none');
 await p.emulateMedia({reducedMotion:'no-preference'});await sleep(50);check('System mode animates when OS permits',(await sample()).outerComputed!=='none');
 await p.getByRole('combobox',{name:'Fire and hit effects motion'}).selectOption('reduced');check('explicit Reduced works even if OS allows motion',(await sample()).outerComputed==='none');
 await p.getByRole('combobox',{name:'Fire and hit effects motion'}).selectOption('full');await p.emulateMedia({reducedMotion:'reduce'});await sleep(400);
 const h=await hit();await sleep(30);const f=await flash();check('real hit causes creature-image flash, not only border',h.hpDamage===20&&f.animation==='combat-body-flash'&&f.filter.includes('brightness('),{hit:h,flash:f});
 await sleep(400);await hit(false,'dodge');await sleep(25);check('dodged hit does not flash creature',(await flash()).animation!=='combat-body-flash');
 await sleep(400);await hit(false,'block');await sleep(25);check('blocked hit has guard response, not damage flash',(await flash()).reaction.includes('guarded')&&(await flash()).animation!=='combat-body-flash');
 await sleep(450);
 await p.evaluate(()=>{const root=document.querySelector('.test-placeholder-enemy');window.__dotCount=0;window.__brightDuringDot=false;window.__dotObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes){if(node.nodeType!==1)continue;if(node.matches?.('.combat-dot-pulse')||node.querySelector?.('.combat-dot-pulse'))window.__dotCount++;}if(root.querySelector('.combat-creature-struck'))window.__brightDuringDot=true;});window.__dotObserver.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});});
 const dotResult=await p.evaluate(async()=>{const {player,enemy}=window.__actors;enemy.stats.dodgeChance=0;enemy.stats.blockChance=0;const {createAutoAttackProjectile}=await import('/src/lib/autoAttackProjectile.ts');const {resolveCreatureHit}=await import('/src/lib/damage/resolveHit.ts');const before=enemy.stats.currentHp;for(let i=0;i<20;i++){const q=createAutoAttackProjectile(player,enemy);q.damages=[{element:'fire',amount:.45}];q.totalDamage=.45;q.hitCategory='damageOverTime';q.damageClass='secondary';resolveCreatureHit(q);await new Promise(r=>setTimeout(r,100));}window.__dotObserver.disconnect();return {pulses:window.__dotCount,bright:window.__brightDuringDot,loss:before-enemy.stats.currentHp};});
 check('20 rapid DoT ticks produce at most 2 gentle pulses, no hit flash',dotResult.pulses>=1&&dotResult.pulses<=2&&!dotResult.bright,dotResult);
 // A real hit during a DoT pulse takes priority immediately.
 await sleep(1100);await hit(true);await sleep(20);const dotFrame=await flash();await hit();await sleep(25);const priority=await flash();check('DoT is faint and has no recoil; normal hit overrides it',dotFrame.dot&&!dotFrame.reaction.includes('struck')&&priority.animation==='combat-body-flash'&&!priority.dot,{dotFrame,priority});
 await sleep(450);
 await p.getByRole('button',{name:/^auto attack$/i}).click();
 await p.locator('.projectile-wake').first().waitFor({state:'attached',timeout:3000});
 check('UI-fired projectile wake remains visible under OS reduce + Animated',await p.locator('.projectile-wake').first().evaluate(e=>getComputedStyle(e).display!=='none'));
 await p.locator('.combat-hit-sparks').first().waitFor({state:'attached',timeout:3000});
 check('UI collision renders visible hit sparks under OS reduce + Animated',await p.locator('.combat-hit-sparks').first().evaluate(e=>getComputedStyle(e).display!=='none'));
 const actualRecoil=await p.locator('.test-placeholder-player .combat-creature-art').evaluate(e=>getComputedStyle(e).animationName);
 check('real UI impact uses full body recoil rather than reduced guard',actualRecoil==='combat-body-recoil',actualRecoil);
 await p.reload({waitUntil:'networkidle'});check('motion preference survives reload',await p.getByRole('combobox',{name:'Fire and hit effects motion'}).inputValue()==='full');check('combat reset removes old aura',await p.locator('.periodic-aura-visual').count()===0);
 await p.goto(base+'/test-area/multi',{waitUntil:'networkidle'});await actors();await cast();await p.locator('.periodic-aura-outer').waitFor();const multiA=await sample();await sleep(300);const multiB=await sample();check('three-dummy Test Area renders animated fire',multiA.outerComputed!==multiB.outerComputed&&await p.locator('.test-placeholder-enemy .combat-portrait-collider').count()===3);
 await p.evaluate(()=>{const dt=new DataTransfer();dt.setData('text/relic-id','soul-fire-righteous-fire');document.querySelector('.test-creature-actor-player').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));});
 await sleep(1000);check('Righteous Fire and Fire Ring render together',await p.locator('.periodic-aura-visual').count()===2);
 const url=await p.evaluate(async()=>{const g=await import('/src/lib/gameStorage.ts');const s=await import('/src/lib/runStorage.ts');const run=s.createRun(g.getActiveCharacterId(),'fire');const room=run.layers[0].rooms.find(r=>r.type==='normal')??run.layers[0].rooms[0];s.enterRoom(run,room.id);return '/room/'+run.id+'/'+room.id;});
 await p.goto(base+url,{waitUntil:'networkidle'});await p.locator('.room-player .combat-portrait-collider').waitFor();await actors(true);await cast();await p.locator('.periodic-aura-outer').waitFor();const roomA=await sample();await sleep(300);const roomB=await sample();check('normal RoomPage world layer animates',roomA.outerComputed!==roomB.outerComputed);
 const rh=await hit();await sleep(30);const rf=await flash(true);check('normal RoomPage creature-image flash works',rh.hpDamage>0&&rf.animation==='combat-body-flash',{hit:rh,flash:rf});
 check('no page runtime exceptions',errors.length===0,errors);
}catch(e){results.push({name:'test execution',passed:false,error:String(e)});console.error(e);await p.screenshot({path:path.join(output,'failure.png')});fs.writeFileSync(path.join(output,'failure-body.txt'),await p.locator('body').innerText());}
finally{fs.writeFileSync(path.join(output,'animation-results.json'),JSON.stringify({results,errors},null,2));await b.close();if(results.some(r=>!r.passed))process.exitCode=1;}
