import {test} from 'node:test';import assert from 'node:assert/strict';
import {planNutrition} from '../lib/nutrition-planner';import {nutritionAnalysis,nutritionPeriod} from '../lib/nutrition-analysis';
import {nutrientNames,type Food,type Intake,type Nutrients} from '../lib/nutrition-contracts';import type {Meal} from '../lib/contracts';
import {foodFields,intakeFields} from '../lib/food-store';import {nutritionAutomationApi} from '../lib/nutrition-automation';import type {Page} from '../lib/notion';
const id={meal:'11111111-1111-4111-8111-111111111111',food:'22222222-2222-4222-8222-222222222222',meals:'33333333-3333-4333-8333-333333333333',foods:'44444444-4444-4444-8444-444444444444',intakes:'55555555-5555-4555-8555-555555555555'};
const ns=(values:Partial<Nutrients>={})=>Object.fromEntries(nutrientNames.map(n=>[n,values[n]??null])) as Nutrients;
const meal=(foods='샘플 두유 190mL'):Meal=>({id:id.meal,title:'샘플 식사',category:'아침',startAt:'2026-12-03T08:00:00+09:00',endAt:'2026-12-03T08:20:00+09:00',durationMinutes:20,displayDuration:'20분',foods,sharedNote:'',images:[]});
const food:Food={id:id.food,name:'샘플 두유',brand:'샘플',aliases:'가상 두유',basis:190,unit:'mL',description:'샘플 제품',accuracy:'제품 표시',source:'https://example.com/sample-label',checked:'2026-12-01',note:'샘플',nutrition:ns({'열량(kcal)':70,'탄수화물(g)':5,'단백질(g)':4,'지방(g)':3,'당류(g)':0,'나트륨(mg)':10})};
const item=(more:Partial<Intake>={}):Intake=>({id:'synthetic-intake',mealId:id.meal,foodId:id.food,name:'샘플 두유',amount:190,unit:'mL',accuracy:'확인값',nutritionAccuracy:'제품 표시 기반',basis:'샘플 제품 표시',key:id.meal+':'+id.food+':1',groups:[],nutrition:food.nutrition,...more});
test('NUT Q01/02/04/05: source matching and explicit compatible portion only; no meal end means queued',()=>{
 const plan=planNutrition(meal(),[food],[]);assert.equal(plan.items[0].nutrition?.['열량(kcal)'],70);assert.equal(plan.state,'complete');assert.equal(plan.items[0].action,'create');
 assert.equal(planNutrition({...meal(),endAt:null},[food],[]).state,'queued');
 assert.equal(planNutrition(meal('샘플 두유 -190mL'),[food],[]).items[0].action,'hold');
 assert.equal(planNutrition(meal('일반 두유 190mL'),[{...food,aliases:'일반 두유'}],[]).items[0].action,'hold');
 assert.equal(planNutrition(meal('샘플 두유 190g'),[food],[]).items[0].action,'hold');
 assert.equal(planNutrition(meal('샘플 두유 반 병'),[food],[]).items[0].action,'hold');
 assert.equal(planNutrition(meal('라멘 국물 두 숟가락'),[food],[]).state,'needs_review');
 assert.equal(planNutrition(meal(),[food,{...food,id:'second'}],[]).items[0].action,'hold');
 assert.equal(planNutrition({...meal(),title:'미섭취'},[food],[]).state,'not_applicable');
 assert.equal(planNutrition(meal(),[{...food,accuracy:'공식 자료'}],[]).items[0].nutritionAccuracy,'추정');
 assert.equal(planNutrition(meal(),[{...food,nutrition:ns({'열량(kcal)':70})}],[]).state,'partial');
});
test('NUT Q03: explicit equal sharing is an estimate with the original product base retained',()=>{
 const cake={...food,name:'샘플 바움쿠헨',aliases:'',basis:180,unit:'g',nutrition:ns({'열량(kcal)':761})};
 const plan=planNutrition(meal('샘플 바움쿠헨 180g 3인 균등 가정'),[cake],[]);assert.equal(plan.items[0].amount,60);assert.ok(Math.abs(plan.items[0].nutrition!['열량(kcal)']!-761/3)<1e-9);assert.equal(plan.items[0].accuracy,'추정값');assert.equal(plan.items[0].nutritionAccuracy,'추정');assert.match(plan.items[0].basis,/개인 실제 분량 미확인/);
});
test('NUT Q06/08: changed portions preserve legacy identity, snapshots, pending links and duplicates',()=>{
 const a=planNutrition(meal(),[food],[item()]);assert.equal(a.items[0].action,'existing');
 const b=planNutrition(meal('샘플 두유 95mL'),[food],[item()]);assert.equal(b.items[0].key,a.items[0].key);assert.equal(b.items[0].action,'update');assert.equal(b.items[0].nutrition?.['열량(kcal)'],35);
 assert.equal(planNutrition(meal(),[food],[item(),item({id:'duplicate'})]).conflicts,1);
 assert.equal(planNutrition(meal(),[food],[item({foodId:null,key:id.meal+':pending:sample:1'})]).items[0].action,'hold');
});
test('NUT Q05/09/10/11/15/17: coverage separates confirmed, estimated, unknown and missing dates',()=>{
 const rows=[item(),item({id:'estimated',accuracy:'추정값',nutrition:ns({'열량(kcal)':30})})];const analysis=nutritionAnalysis(meal('샘플 두유, 샘플 반찬'),rows);
 const energy=analysis.totals['열량(kcal)'];assert.equal(energy.knownSum,100);assert.equal(energy.confirmedSum,70);assert.equal(energy.estimatedSum,30);assert.equal(energy.confirmedItemCount,1);assert.equal(energy.estimatedItemCount,1);assert.equal(energy.unknownItemCount,0);assert.ok(energy.unlinkedMenuCandidates>0);assert.equal(energy.isPartial,true);
 assert.equal(nutritionAnalysis(meal(),[]).totals['열량(kcal)'].knownSum,null);assert.equal(nutritionAnalysis(meal(),[item({nutrition:ns({'열량(kcal)':0})})]).totals['열량(kcal)'].knownSum,0);
 const p=nutritionPeriod([meal()],rows,'2026-12-01','2026-12-04');assert.equal(p.totals['열량(kcal)'].average,100);assert.equal(p.totals['열량(kcal)'].validDays,1);assert.equal(p.days[0].totals['열량(kcal)'],null);
 assert.equal(nutritionPeriod([{...meal(),title:'미섭취'}],rows,'2026-12-03','2026-12-03').mealCount,0);
});
test('NUT automation API: dry-run writes zero; guarded apply, idempotence, uncertainty and protected originals',async t=>{
 const original=global.fetch,env={...process.env};t.after(()=>{global.fetch=original;process.env=env;});
 Object.assign(process.env,{AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'synthetic',NOTION_TOKEN:'synthetic',NOTION_MEAL_LOG_DATA_SOURCE_ID:id.meals,NOTION_FOOD_LIBRARY_DATA_SOURCE_ID:id.foods,NOTION_FOOD_INTAKE_DATA_SOURCE_ID:id.intakes,NUTRITION_AUTOMATION_TOKEN:'s'.repeat(43),NUTRITION_AUTO_ENABLED:'true'});
 const data=new Map<string,string>();let pages:Page[]=[],writes=0,redisWrites=0,portion=190,shared=true,unknown:'none'|'persist'|'absent'|'corrupt'|'rate'='none';
 const read=(properties:unknown)=>JSON.parse(JSON.stringify(properties),(k,v)=>k==='rich_text'||k==='title'?v.map((x:{text:{content:string}})=>({plain_text:x.text.content})):v);
 const mealPage=()=>({id:id.meal,parent:{data_source_id:id.meals},properties:{'기록명':{title:[{plain_text:'샘플 식사'}]},'식사 시작':{date:{start:meal().startAt}},'식사 종료':{date:{start:meal().endAt}},'음식 내용':{rich_text:[{plain_text:'샘플 두유 '+portion+'mL'}]},'공유 여부':{checkbox:shared},'식사 메모':{rich_text:[{plain_text:'PRIVATE MUST NOT LEAK'}]}}});
 global.fetch=async(input,options)=>{
  const url=new URL(String(input)),body=options?.body?JSON.parse(String(options.body)):{};
  if(url.hostname==='redis.test'){
   const [cmd,...args]=body;let result:unknown=1;
   if(cmd==='GET')result=data.get(args[0])??null;
   else if(cmd==='MGET')result=args.map((k:string)=>data.get(k)??null);
   else if(cmd==='SET'){redisWrites++;const [key,value,...flags]=args;result=flags.includes('NX')&&data.has(key)?null:'OK';if(result)data.set(key,value);}
   else if(cmd==='DEL'){redisWrites++;data.delete(args[0]);}
   else if(cmd==='EVAL'){
    redisWrites++;const [script,n,...rest]=args,keys=rest.slice(0,n),vals=rest.slice(n);
    if(script.includes("redis.call('SET',KEYS[2]")){result=data.get(keys[0])===vals[0]&&!data.has(keys[1])?1:0;if(result)data.set(keys[1],vals[0]);}
    else if(script.includes('PEXPIRE'))result=data.get(keys[0])===vals[0]?1:0;
    else if(script.includes('DEL')){result=data.get(keys[0])===vals[0]?1:0;if(result)data.delete(keys[0]);}
   }
   return Response.json({result});
  }
  if(url.pathname==='/v1/data_sources/'+id.foods)return Response.json({properties:Object.fromEntries(Object.entries(foodFields).map(([name,type])=>[name,{type}]))});
  if(url.pathname==='/v1/data_sources/'+id.intakes)return Response.json({properties:Object.fromEntries(Object.entries(intakeFields).map(([name,type])=>[name,{type,relation:{data_source_id:name==='관련 식단'?id.meals:id.foods}}]))});
  if(url.pathname==='/v1/pages/'+id.meal)return Response.json(mealPage());
  if(url.pathname==='/v1/data_sources/'+id.foods+'/query')return Response.json({results:[{id:id.food,properties:{'식품명':{title:[{plain_text:food.name}]},'기준량':{number:190},'기준 단위':{select:{name:'mL'}},'정보 정확도':{select:{name:'제품 표시'}},'정보 출처':{rich_text:[{plain_text:food.source}]},'확인일':{date:{start:food.checked}},...Object.fromEntries(nutrientNames.map(n=>[n,{number:food.nutrition[n]}]))}}],next_cursor:null});
  if(url.pathname==='/v1/data_sources/'+id.intakes+'/query')return Response.json({results:pages,next_cursor:null});
  if(url.pathname==='/v1/data_sources/'+id.meals+'/query')return Response.json({results:[mealPage()],next_cursor:null});
  if(url.pathname==='/v1/pages'||options?.method==='PATCH'){
   assert.notEqual(url.pathname,'/v1/pages/'+id.meal);writes++;if(unknown==='rate')return new Response('',{status:429,headers:{'retry-after':'0'}});
   const page={id:pages[0]?.id??'66666666-6666-4666-8666-666666666666',properties:read(body.properties)};
   if(unknown!=='absent')pages=[page];
   if(unknown==='corrupt')pages[0].properties['열량(kcal)'].number=999;
   if(unknown==='persist'||unknown==='absent')throw Error('synthetic response loss');
   return Response.json(page);
  }
  throw Error('Unexpected synthetic request '+url.pathname);
 };
 const path=['nutrition','meals',id.meal,'analyze'];
 const request=(body:unknown,auth=true)=>new Request('https://mealshin-nine.vercel.app/api/'+path.join('/'),{method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+'s'.repeat(43)}:{})},body:JSON.stringify(body)});
 const dry=async()=>{const res=await nutritionAutomationApi(request({mode:'dryRun'}),path);assert.equal(res.status,200);return (await res.json()).plan;};
 const apply=async(plan:ReturnType<typeof planNutrition>,rid:string)=>nutritionAutomationApi(request({mode:'apply',requestId:rid,expectedMealVersion:plan.expectedMealVersion,planFingerprint:plan.fingerprint}),path);
 await t.test('authorization and private ownership fail closed',async()=>{assert.equal((await nutritionAutomationApi(request({mode:'apply'},false),path)).status,401);assert.equal(writes,0);shared=false;assert.equal((await nutritionAutomationApi(request({mode:'dryRun'}),path)).status,404);shared=true;});
 await t.test('dry-run and backfill leave Notion and Redis unchanged',async()=>{const p=await dry();assert.equal(writes,0);assert.equal(redisWrites,0);assert.doesNotMatch(JSON.stringify(p),/PRIVATE MUST NOT LEAK/);const res=await nutritionAutomationApi(request({mode:'dryRun',start:'2026-12-01',end:'2026-12-04',limit:5}),['nutrition','backfill']);assert.equal(res.status,200);assert.equal((await res.json()).persisted,false);assert.equal(redisWrites,0);});
 await t.test('apply verifies one row and same request replays no write',async()=>{const p=await dry();let res=await apply(p,'synthetic-request-0001');assert.equal(res.status,200);assert.equal(writes,1);assert.equal(pages[0].properties['열량(kcal)'].number,70);res=await apply(p,'synthetic-request-0001');assert.equal(res.status,200);assert.equal((await res.json()).status,'unchanged');assert.equal(writes,1);});
 await t.test('portion changes patch only the matching intake and preserve identity',async()=>{portion=95;const p=await dry();assert.equal(p.items[0].action,'update');const before=pages[0].id;assert.equal((await apply(p,'synthetic-request-0002')).status,200);assert.equal(pages[0].id,before);assert.equal(pages[0].properties['열량(kcal)'].number,35);assert.equal(writes,2);});
 await t.test('uncertain successful create reconciles exact stored fields without re-POST',async()=>{pages=[];data.clear();portion=190;unknown='persist';const p=await dry(),before=writes;assert.equal((await apply(p,'synthetic-request-0003')).status,502);assert.equal(writes,before+1);unknown='none';assert.equal((await apply(p,'synthetic-request-0003')).status,200);assert.equal(writes,before+1);});
 await t.test('uncertain absent create never retries blindly',async()=>{pages=[];data.clear();unknown='absent';const p=await dry(),before=writes;assert.equal((await apply(p,'synthetic-request-0004')).status,502);unknown='none';assert.equal((await apply(p,'synthetic-request-0004')).status,409);assert.equal(writes,before+1);});
 await t.test('review fingerprints and Notion 429 preserve the existing plan',async()=>{pages=[];data.clear();unknown='none';const p=await dry(),before=writes;assert.equal((await apply({...p,fingerprint:'wrong'},'synthetic-request-0008')).status,409);assert.equal(writes,before);unknown='rate';const response=await apply(p,'synthetic-request-0008');assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'2');unknown='none';assert.equal((await apply(p,'synthetic-request-0008')).status,200);assert.equal(pages.length,1);});
 await t.test('authenticated external source events derive the authoritative plan and deduplicate event IDs',async()=>{pages=[];data.clear();unknown='none';const before=writes;const body={event:'consumption_confirmed',mealId:id.meal,requestId:'synthetic-event-00001'};const path=['nutrition','events'];assert.equal((await nutritionAutomationApi(request(body),path)).status,200);assert.equal((await nutritionAutomationApi(request(body),path)).status,200);assert.equal(writes,before+1);});
 await t.test('concurrent apply and bad readback do not create duplicates',async()=>{pages=[];data.clear();unknown='none';const p=await dry(),before=writes;const results=await Promise.all([apply(p,'synthetic-request-0005'),apply(p,'synthetic-request-0006')]);assert.equal(results.filter(r=>r.status===200).length,1);assert.equal(writes,before+1);pages=[];data.clear();unknown='corrupt';const bad=await dry();assert.equal((await apply(bad,'synthetic-request-0007')).status,503);unknown='none';assert.equal((await apply(bad,'synthetic-request-0007')).status,409);});
});
