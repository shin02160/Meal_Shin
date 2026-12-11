// Real Next.js routing, local server, synthetic read-only API responses.
import {request as httpRequest,createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {todayKst,shiftDate} from '../lib/date.ts';
import {nutritionPeriod} from '../lib/nutrition-analysis.ts';
import {eatingRhythm,nutritionSubtotal} from '../lib/nutrition.ts';
import {feelingSummary,caffeineSummary} from '../lib/wellness-phase2.ts';
import {waterPeriodSummary} from '../lib/water-summary.ts';
import {sleepSummary} from '../lib/wellness-phase3.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const out=process.env.ENTRY_EVIDENCE_DIR||'/tmp/meal-entry-evidence';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const before=process.env.ENTRY_BASELINE==='true',today=todayKst(),past='2026-12-01',results=[],apiRequests=[],errors=[];
function nutrition(day){return {start:day,end:day,analysis:nutritionPeriod([],[],day,day),meals:[],subtotal:nutritionSubtotal([]),rhythm:eatingRhythm([],day,day),nutritionError:''};}
function phase(day){return {start:day,end:day,feelings:{data:{rows:[],summary:feelingSummary([],0)},error:''},caffeine:{data:caffeineSummary([]),error:''}};}
const proxy=createServer((request,response)=>{const forwarded=httpRequest({hostname:'127.0.0.1',port:process.env.ENTRY_PORT||3100,path:request.url,headers:{...request.headers,host:'mealshin-nine.vercel.app'}},incoming=>{response.writeHead(incoming.statusCode,incoming.headers);incoming.pipe(response);});forwarded.on('error',()=>response.end());request.pipe(forwarded);});await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+proxy.address().port;
const page=await browser.newPage({viewport:{width:Number(process.env.ENTRY_WIDTH||390),height:1000}});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',async route=>{const r=route.request(),u=new URL(r.url()),day=u.searchParams.get('date')||today;
 if(u.pathname.startsWith('/api/')){apiRequests.push({path:u.pathname,date:u.searchParams.get('date'),method:r.method()});assert.equal(r.method(),'GET','No operational writes allowed');
  if(u.pathname==='/api/meals')return route.fulfill({json:{date:day,meals:[]}});
  if(u.pathname.startsWith('/api/reviews/'))return route.fulfill({json:{date:u.pathname.split('/').at(-1),feedback:'',status:'missing'}});
  if(u.pathname==='/api/owner/session')return route.fulfill({json:{enabled:false,authenticated:false}});
  if(u.pathname.startsWith('/api/goals'))return route.fulfill({json:[]});
  if(u.pathname==='/api/nutrition/summary')return route.fulfill({json:nutrition(day)});
  if(u.pathname==='/api/wellness/phase2')return route.fulfill({json:phase(day)});
  if(u.pathname==='/api/wellness/summary'){const section=data=>({data,error:'',fetchedAt:new Date().toISOString()});return route.fulfill({json:{start:day,end:day,phase2:phase(day),nutrition:section(nutrition(day)),sleep:section(sleepSummary([],day,day)),water:section(waterPeriodSummary([],day,shiftDate(day,1)))}});}
  return route.fulfill({status:503,json:{error:'합성 테스트에서 사용하지 않는 자료'}});
 }
 if(r.method()!=='GET')return route.fulfill({status:405,body:'Read-only browser verification'});
 const headers={...r.headers(),host:'mealshin-nine.vercel.app'};delete headers['x-forwarded-host'];delete headers['content-length'];
 const res=await new Promise((resolve,reject)=>{const request=httpRequest({hostname:'127.0.0.1',port:process.env.ENTRY_PORT||3100,path:u.pathname+u.search,headers},response=>{const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks)}));});request.on('error',reject);request.end();});
 const h={...res.headers};for(const k of ['content-length','transfer-encoding','connection'])delete h[k];
 await route.fulfill({status:res.status,headers:h,body:res.body});
});
const input=page.getByLabel('리뷰 날짜',{exact:true});
async function waitDate(day){await page.waitForFunction(day=>document.querySelector('input[aria-label="리뷰 날짜"]')?.value===day,day);}
async function settled(){await page.waitForLoadState('networkidle');await input.waitFor();}
try{
 await page.goto(origin+'/');await settled();assert.equal(await input.inputValue(),today);results.push({case:'root opens KST today',pass:true});
 await input.fill(past);await page.waitForFunction(day=>document.querySelector('input[aria-label="리뷰 날짜"]').value===day,past);await settled();assert.equal(await input.inputValue(),past);
 await page.locator('.diary-nav').getByRole('link',{name:'오늘',exact:true}).click();if(!before)await waitDate(today);await settled();const afterToday=await input.inputValue();if(!before)assert.equal(afterToday,today);results.push({case:'Today tab resets historical selection',pass:afterToday===today});await page.screenshot({path:out+'/'+(before?'before':'after')+'-today.png',fullPage:true});
 await input.fill(past);await page.waitForFunction(day=>document.querySelector('input[aria-label="리뷰 날짜"]').value===day,past);await settled();await page.locator('.brand').click();if(!before)await waitDate(today);await settled();const afterBrand=await input.inputValue();if(!before)assert.equal(afterBrand,today);results.push({case:'bare home reentry resets reused date state',pass:afterBrand===today});
 await page.goto(origin+'/review/home?date='+past);await settled();assert.equal(await input.inputValue(),past);results.push({case:'explicit historical home link preserved',pass:true});
 await page.locator('.diary-nav').getByRole('link',{name:'기록',exact:true}).click();await settled();assert.equal(await input.inputValue(),past);results.push({case:'Records tab preserves selected date',pass:true});
 await page.locator('.brand').click();if(!before)await waitDate(today);await settled();if(!before)assert.equal(await input.inputValue(),today);
 await page.goBack();if(!before)await waitDate(past);await settled();const backDate=await input.inputValue();if(!before)assert.equal(backDate,past);results.push({case:'back navigation restores explicit historical record',pass:backDate===past});
 await page.goto(origin+'/review/home?date=bad');await settled();assert.equal(await input.inputValue(),today);results.push({case:'invalid date falls back to KST today',pass:true});
 assert.deepEqual(errors,[]);await writeFile(out+'/'+(before?'before':'after')+'.json',JSON.stringify({synthetic:true,realNextRouting:true,notionAccess:false,results,apiRequests,runtimeErrors:errors},null,2));console.log(JSON.stringify({baseline:before,results,runtimeErrors:errors,writes:apiRequests.filter(r=>r.method!=='GET').length}));
}catch(error){await writeFile(out+'/failure.html',await page.content());await page.screenshot({path:out+'/failure.png'});console.error({url:page.url(),state:await page.evaluate(()=>history.state),apiRequests,errors});throw error;}finally{await browser.close();await new Promise(resolve=>proxy.close(resolve));}
