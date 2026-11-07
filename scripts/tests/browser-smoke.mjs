import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const reportDir=path.resolve(process.env.TEST_REPORT_DIR || 'test-results');
const baseUrl=process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
import fs from 'node:fs';
fs.mkdirSync(reportDir,{recursive:true});
if(process.env.TEST_ALLOW_WRITES!=='1')throw Error('Use an isolated RELIC_DATA_DIR server and set TEST_ALLOW_WRITES=1 explicitly.');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1365,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(baseUrl+'/',{waitUntil:'networkidle'});
 await page.getByRole('textbox').fill('Verification Only');
 await page.getByRole('button',{name:/bind this character/i}).click();
 await page.waitForURL('**/main');
 await page.evaluate(()=>localStorage.setItem('relics.developer-mode.v1','true'));
 await page.goto(baseUrl+'/developer/relics/shock-lab-refresh-ledger',{waitUntil:'networkidle'});
 await page.getByText('Readable relic source',{exact:false}).waitFor();
 const source=JSON.parse(await page.locator('textarea').inputValue());
 const checks={readableSource:source.format==='readable-relic/v1',ready:(await page.getByText('Structure validated',{exact:true}).count())===1};
 await page.getByText('Compiled engine JSON (read-only)').click();
 checks.compiledPreview=(await page.locator('details pre').innerText()).includes('gainResourceByFormula');
 const original=structuredClone(source);source.notes='Isolated browser verification';
 await page.locator('textarea').fill(JSON.stringify(source,null,2));
 await page.getByRole('button',{name:'Save to server',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Saved on the server'}).waitFor();
 await page.reload({waitUntil:'networkidle'});checks.savedReadable=JSON.parse(await page.locator('textarea').inputValue()).notes==='Isolated browser verification';
 const response=await page.request.get(baseUrl+'/api/relic-data');const runtime=await response.json();checks.publicOverlayReadable=runtime.overrides[source.id]?.format==='readable-relic/v1';
 // Put the unchanged source back into this isolated verification store.
 const cat=await(await page.request.get(baseUrl+'/api/developer/relics')).json();
 const restored=await page.request.put(baseUrl+'/api/developer/relics/'+source.id,{data:{revision:cat.revision,definition:original}});checks.restore=restored.ok();
 await page.goto(baseUrl+'/test-area',{waitUntil:'networkidle'});
 await page.waitForTimeout(1000);
 fs.writeFileSync(path.join(reportDir,'test-area-body.txt'),await page.locator('body').innerText());
 checks.testAreaLoaded=!(await page.locator('body').innerText()).includes('Something went wrong');
 await page.screenshot({path:path.join(reportDir,'test-area-smoke.png'),fullPage:false});
 console.log(JSON.stringify({checks,errors,testAreaExcerpt:(await page.locator('body').innerText()).slice(0,2000)},null,2));
 fs.writeFileSync(path.join(reportDir,'browser-result.json'),JSON.stringify({checks,errors},null,2));
}catch(e){console.error(e);await page.screenshot({path:path.join(reportDir,'browser-error.png')});fs.writeFileSync(path.join(reportDir,'browser-error-body.txt'),await page.locator('body').innerText());process.exitCode=1;}
finally{await browser.close();}
