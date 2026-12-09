// Optional local Vite/browser check; use a fresh browser profile and isolated test data.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,args:['--no-sandbox']});
const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
 const baseUrl=process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
 await page.goto(baseUrl+'/',{waitUntil:'networkidle'});
 const result=await page.evaluate(async()=>{
  const {Creature}=await import('/src/lib/creature.ts');
  const stats=await import('/src/lib/statSystem.ts');
  const a=new Creature('test',{attackDamage:7}), b=new Creature('test',{attackDamage:7});
  a.changeStat('attackDamage',3);b.ChangeStat('attackDamage',3);
  const bucketsA={flat:{},percent:{}},bucketsB={flat:{},percent:{}};
  stats.changeStat('attackDamage',3,bucketsA);stats.ChangeStat('attackDamage',3,bucketsB);
  return {canonical:a.stats.attackDamage,legacy:b.stats.attackDamage,bucketsMatch:JSON.stringify(bucketsA)===JSON.stringify(bucketsB)};
 });
 if(result.canonical!==10||result.legacy!==10||!result.bucketsMatch)throw Error('Stat method aliases do not agree: '+JSON.stringify(result));
 await page.goto(baseUrl+'/test-area',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'Open player stats'}).click();
 const panel=page.locator('.test-stats-panel-right');
 for(const label of ['Shock Chance','Shock Effect','Increased Shock Effect','Shock Duration (s)','Burn Chance']){
  const row=panel.locator('.stat-row').filter({hasText:label}).first();
  if(!await row.count())throw Error('Missing base stat row: '+label);
  const value=await row.locator('strong').innerText();if(!/^[-\d.]+%?$/.test(value))throw Error('Invalid '+label+': '+value);
 }
 await panel.getByRole('tab',{name:'Elements'}).click();
 if(await panel.getByText('Shock Chance',{exact:true}).count()||await panel.getByText('Burn Chance',{exact:true}).count())throw Error('Creature-wide ailment fields remain in element bucket');
 if(errors.length)throw Error('Browser errors: '+errors.join('; '));
 console.log(JSON.stringify({aliasCompatibility:result,creatureWideAilmentRows:'passed',elementBucket:'passed',errors}));
} finally {await browser.close()}
