import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scryptSync } from 'node:crypto';
import { eatingRhythm,nutritionSubtotal,scaleNutrition,estimated } from '../lib/nutrition';
import { nutrientNames,type Nutrients,type Intake } from '../lib/nutrition-contracts';
import { projectIntakes,foodFields,intakeFields } from '../lib/food-store';
import { sourceKey,upsertFoodIntake,type IntakeInput } from '../lib/food-intake-writer';
import { requireNutritionOwner,unlockNutrition } from '../lib/nutrition-access';
import { notion,type Page } from '../lib/notion';
import type { Meal } from '../lib/contracts';
const nutrition=(values:Partial<Nutrients>={})=>Object.fromEntries(nutrientNames.map(name=>[name,values[name]??null])) as Nutrients;
const item=(values:Partial<Intake>={}):Intake=>({id:'i',mealId:'m',foodId:'f',name:'가상 식품',amount:8,unit:'g',accuracy:'확인값',nutritionAccuracy:'제품 표시 기반',basis:'제품 표시',key:'key',groups:[],nutrition:nutrition(),...values});
const meal=(id:string,startAt:string,endAt:string|null,category='아침'):Meal=>({id,startAt,endAt,category,title:'샘플',durationMinutes:null,displayDuration:'',foods:'',sharedNote:'',images:[]});
test('영양 계산: 전량·절반·두유, 표시 열량과 원본 정밀도, 0/null 보존',()=>{
 const soup={basis:8,unit:'g',nutrition:nutrition({'열량(kcal)':29,'나트륨(mg)':547,'당류(g)':0})};
 assert.equal(scaleNutrition(soup,8,'g')['열량(kcal)'],29);
 assert.equal(scaleNutrition(soup,4,'g')['열량(kcal)'],14.5);
 assert.equal(scaleNutrition(soup,4,'g')['나트륨(mg)'],273.5);
 assert.equal(scaleNutrition(soup,4,'g')['당류(g)'],0);
 assert.equal(scaleNutrition(soup,4,'g')['식이섬유(g)'],null);
 const soy={basis:190,unit:'mL',nutrition:nutrition({'열량(kcal)':70,'단백질(g)':4.6})};
 assert.equal(scaleNutrition(soy,190,'mL')['단백질(g)'],4.6);
 assert.equal(soy.nutrition['열량(kcal)'],70);
 assert.throws(()=>scaleNutrition({...soup,basis:0},8,'g'));
 assert.throws(()=>scaleNutrition(soup,-1,'g'));
 assert.throws(()=>scaleNutrition(soup,8,'mL'));
});
test('영양 소계: 전부 null/부분 누락/추정 섭취/실제 0 구분',()=>{
 assert.equal(nutritionSubtotal([])['열량(kcal)'].value,null);
 const result=nutritionSubtotal([item({nutrition:nutrition({'열량(kcal)':70,'당류(g)':0})}),item({id:'2',accuracy:'추정값',nutrition:nutrition({'단백질(g)':1.2345})})]);
 assert.deepEqual(result['열량(kcal)'],{value:70,known:1,missing:1,estimated:0});
 assert.equal(result['단백질(g)'].value,1.2345);
 assert.equal(result['단백질(g)'].estimated,1);
 assert.equal(result['당류(g)'].value,0);
 assert.equal(estimated(item({accuracy:'추정값'})),true);
});
test('식사 리듬: 20/20/35 평균25, 15분 정확히 충족, 누락/역전/간식 제외',()=>{
 const rows=[meal('a','2026-11-30T05:00:00+09:00','2026-11-30T05:20:00+09:00'),meal('b','2026-11-30T12:00:00+09:00','2026-11-30T12:20:00+09:00','점심'),meal('c','2026-11-30T19:00:00+09:00','2026-11-30T19:35:00+09:00','저녁')];
 assert.equal(eatingRhythm(rows,'2026-11-30','2026-11-30').average,25);
 const result=eatingRhythm([...rows,meal('d','2026-11-30T08:00:00+09:00','2026-11-30T08:15:00+09:00'),meal('e','2026-11-30T09:00:00+09:00',null),meal('f','2026-11-30T10:00:00+09:00','2026-11-30T09:59:00+09:00'),meal('g','2026-11-30T11:00:00+09:00',null,'간식')],'2026-11-30','2026-11-30');
 assert.equal(result.valid,4);assert.equal(result.fast,0);assert.equal(result.missing,1);assert.equal(result.invalid,1);assert.equal(result.excluded,1);
 assert.equal(eatingRhythm([],'2026-11-30','2026-11-30').average,null);
});
test('KST 경계·전날 조회·자정 통과·야간 간식은 실제 공복으로 해석하지 않음',()=>{
 const dinner=meal('d','2026-11-30T19:00:00+09:00','2026-11-30T19:26:00+09:00','저녁');
 const breakfast=meal('b','2026-11-30T20:14:00Z','2026-12-01T05:26:00+09:00');
 let result=eatingRhythm([dinner,breakfast,breakfast],'2026-12-01','2026-12-01');
 assert.equal(result.valid,1);assert.equal(result.average,12);assert.equal(result.fastRatio,1);assert.equal(result.intervals[0].minutes,588);
 assert.match(result.intervals[0].label,/저녁~아침/);
 result=eatingRhythm([dinner,meal('snack','2026-11-30T22:00:00+09:00','2026-11-30T22:05:00+09:00','간식'),breakfast],'2026-12-01','2026-12-01');
 assert.doesNotMatch(result.intervals[0].label,/저녁~아침/);
 assert.match(result.notice,/실제 공복 시간을 뜻하지/);
 assert.equal(eatingRhythm([dinner,meal('next','2026-12-02T05:00:00+09:00',null)],'2026-12-02','2026-12-02').intervals[0].minutes,null);
 assert.equal(eatingRhythm([meal('n','2026-12-01T23:55:00+09:00','2026-12-02T00:10:00+09:00','저녁')],'2026-12-01','2026-12-01').average,15);
});
test('식단 관계 ID allowlist, 비공유 관계/복수 관계/중복 페이지 차단',()=>{
 const page:Page={id:'i',properties:{'관련 식단':{relation:[{id:'m'}]},'관련 식품':{relation:[]},'열량(kcal)':{number:0}}};
 assert.equal(projectIntakes([page],['private']).length,0);
 assert.equal(projectIntakes([page,page],['m']).length,1);
 assert.equal(projectIntakes([page],['m'])[0].nutrition['열량(kcal)'],0);
 assert.throws(()=>projectIntakes([{...page,properties:{...page.properties,'관련 식품':{relation:[{id:'a'},{id:'b'}]}}}],['m']));
});
test('개인용 권한은 공용 세션으로 열리지 않고 별도 본인 확인·만료·비밀번호 회전 적용',async t=>{
 const old=global.fetch;t.after(()=>{global.fetch=old;});
 const map=new Map<string,string>();
 Object.assign(process.env,{AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'test',NUTRITION_OWNER_PASSWORD_HASH:'a'.repeat(32)+':'+scryptSync('owner-test',Buffer.from('a'.repeat(32),'hex'),32).toString('hex')});
 global.fetch=async(_url,options)=>{const [command,a,b]=JSON.parse(String(options?.body));if(command==='GET')return Response.json({result:map.get(a)??null});if(command==='SET'){map.set(a,b);return Response.json({result:'OK'});}return Response.json({result:1});};
 const request=new Request('https://mealshin-nine.vercel.app/api/nutrition/library',{headers:{cookie:'meal_note_session='+'a'.repeat(43)}});
 await assert.rejects(()=>requireNutritionOwner(request),/본인 확인/);
 await assert.rejects(()=>unlockNutrition(request,'wrong'),/비밀번호/);
 await unlockNutrition(request,'owner-test');await requireNutritionOwner(request);
 map.clear();await assert.rejects(()=>requireNutritionOwner(request));
 process.env.NUTRITION_OWNER_PASSWORD_HASH=process.env.OWNER_PASSWORD_HASH='b'.repeat(32)+':'+'c'.repeat(64);
 await assert.rejects(()=>requireNutritionOwner(request),/다르게 설정/);
});
test('읽기 전용 429 Retry-After 재시도, 쓰기 요청 자동 재시도 금지',async t=>{
 const old=global.fetch;t.after(()=>{global.fetch=old;});process.env.NOTION_TOKEN='test';let count=0;
 global.fetch=async()=>++count===1?new Response('',{status:429,headers:{'retry-after':'0'}}):Response.json({ok:true});
 assert.deepEqual(await notion('/data_sources/test'),{ok:true});assert.equal(count,2);
 count=0;await assert.rejects(()=>notion('/pages','POST',{}));assert.equal(count,1);
});
test('섭취 upsert는 동일 키/동시 생성 중복 방지 및 식품 수정 후 과거 스냅샷 보존',async t=>{
 const old=global.fetch;t.after(()=>{global.fetch=old;});
 const ids={meal:'11111111-1111-1111-1111-111111111111',food:'22222222-2222-2222-2222-222222222222',intake:'33333333-3333-3333-3333-333333333333',mealSource:'44444444-4444-4444-4444-444444444444',foodSource:'55555555-5555-5555-5555-555555555555',intakeSource:'66666666-6666-6666-6666-666666666666'};
 Object.assign(process.env,{AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'test',NOTION_TOKEN:'test',NOTION_MEAL_LOG_DATA_SOURCE_ID:ids.mealSource,NOTION_FOOD_LIBRARY_DATA_SOURCE_ID:ids.foodSource,NOTION_FOOD_INTAKE_DATA_SOURCE_ID:ids.intakeSource});
 const lock=new Map<string,string>();let pages:Page[]=[];let writes=0;let duplicate=false;let foodEnergy=70;
 global.fetch=async(input,options)=>{
 const url=new URL(String(input));const body=options?.body?JSON.parse(String(options.body)):{};
 if(url.hostname==='redis.test'){const [cmd,a,b,c,d]=body;let result:unknown=1;if(cmd==='SET'){result=lock.has(a)?null:'OK';if(result)lock.set(a,b);}else if(cmd==='EVAL'&&a.includes('PEXPIRE'))result=lock.get(c)===d?1:0;else if(cmd==='EVAL'&&a.includes("redis.call('SET',KEYS[2]")){const marker=body[4],owner=body[5];result=lock.has(marker)?0:1;if(result)lock.set(marker,owner);}else if(cmd==='EVAL'&&a.includes('DEL')){if(lock.get(c)===d)lock.delete(c);}return Response.json({result});}
 if(url.pathname==='/v1/data_sources/'+ids.intakeSource)return Response.json({properties:Object.fromEntries(Object.entries(intakeFields).map(([name,type])=>[name,{type,relation:{data_source_id:name==='관련 식단'?ids.mealSource:ids.foodSource}}]))});
 if(url.pathname==='/v1/data_sources/'+ids.foodSource)return Response.json({properties:Object.fromEntries(Object.entries(foodFields).map(([name,type])=>[name,{type}]))});
 if(url.pathname==='/v1/pages/'+ids.meal)return Response.json({id:ids.meal,parent:{data_source_id:ids.mealSource},properties:{}});
 if(url.pathname==='/v1/pages/'+ids.food)return Response.json({id:ids.food,parent:{data_source_id:ids.foodSource},properties:{'기준량':{number:190},'기준 단위':{select:{name:'mL'}},'정보 정확도':{select:{name:'제품 표시'}},'열량(kcal)':{number:foodEnergy}}});
 if(url.pathname.includes('/query')){const filtered=body.filter.property==='원본 키'?pages.filter(page=>page.properties['원본 키'].rich_text?.[0]?.plain_text===body.filter.rich_text.equals):pages;return Response.json({results:duplicate?[...filtered,...filtered]:filtered,next_cursor:null});}
 if(options?.method==='POST'||options?.method==='PATCH'){writes++;const properties=JSON.parse(JSON.stringify(body.properties));properties['원본 키'].rich_text=[{plain_text:properties['원본 키'].rich_text[0].text.content}];const page={id:ids.intake,properties};pages=[page];return Response.json(page);}
 throw new Error('Unexpected mock URL '+url.pathname);
 };
 const input:IntakeInput={mealId:ids.meal,foodId:ids.food,name:'샘플 두유',amount:190,unit:'mL',accuracy:'확인값',groups:[],basis:'제품 표시'};
 assert.throws(()=>sourceKey({...input,foodId:undefined}),/UUID/);
 const results=await Promise.allSettled([upsertFoodIntake(input),upsertFoodIntake(input)]);
 assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(writes,1);
 foodEnergy=200;await upsertFoodIntake(input);assert.equal(writes,1);assert.equal(pages[0].properties['열량(kcal)'].number,70);
 await upsertFoodIntake({...input,amount:95,basis:'절반, 균일 분포 가정'});assert.equal(writes,2);assert.equal(pages[0].properties['열량(kcal)'].number,100);
 duplicate=true;await assert.rejects(()=>upsertFoodIntake(input),/중복/);assert.equal(writes,2);
});


test('영양·식품 API는 사이트 접속자에게 추가 본인 확인 없이 조회를 허용하고 모든 쓰기를 거부',async t=>{
 const {GET,POST,PUT,PATCH,DELETE}=await import('../app/api/[...path]/route');
 const {digest}=await import('../lib/auth');
 const old=global.fetch;t.after(()=>{global.fetch=old;});
 const verifier='a'.repeat(32)+':'+'b'.repeat(64);
 Object.assign(process.env,{OWNER_PASSWORD_HASH:verifier,AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'test',NOTION_TOKEN:'test',NOTION_FOOD_LIBRARY_DATA_SOURCE_ID:'food',NOTION_FOOD_INTAKE_DATA_SOURCE_ID:'intake',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meal'});
 delete process.env.NUTRITION_OWNER_PASSWORD_HASH;
 let notionRequests=0,writes=0;
 global.fetch=async(input,options)=>{
 const url=new URL(String(input));
 if(url.hostname==='redis.test')return Response.json({result:'site:'+digest(verifier)});
 notionRequests++;
 if(options?.method==='PATCH'||url.pathname==='/v1/pages')writes++;
 if(url.pathname==='/v1/data_sources/food')return Response.json({properties:Object.fromEntries(Object.entries(foodFields).map(([name,type])=>[name,{type}]))});
 if(url.pathname.includes('/data_sources/food/query'))return Response.json({results:[{id:'f',properties:{'식품명':{title:[{plain_text:'샘플 식품'}]}}}],next_cursor:null});
 if(url.pathname.includes('/query'))return Response.json({results:[],next_cursor:null});
 throw new Error('unexpected read');
 };
 const context={params:Promise.resolve({path:['nutrition','library']})};
 const origin='https://mealshin-nine.vercel.app';
 const headers={cookie:'meal_note_session='+'a'.repeat(43),origin};
 const denied=await GET(new Request(origin+'/api/nutrition/library'),context);
 assert.equal(denied.status,401);assert.equal(notionRequests,0);
 const shared=await GET(new Request(origin+'/api/nutrition/library',{headers}),context);
 assert.equal(shared.status,200);assert.equal((await shared.json()).foods[0].name,'샘플 식품');
 assert.equal(shared.headers.get('cache-control'),'private, no-store');
 const summary=await GET(new Request(origin+'/api/nutrition/summary?date=2026-12-01',{headers}),{params:Promise.resolve({path:['nutrition','summary']})});
 assert.equal(summary.status,200);assert.equal((await summary.json()).rhythm.valid,0);
 const reads=notionRequests;
 for(const path of ['library','summary','unlock'])for(const [method,handler] of [['POST',POST],['PUT',PUT],['PATCH',PATCH],['DELETE',DELETE]] as const){
 const response=await handler(new Request(origin+'/api/nutrition/'+path,{method,headers}),{params:Promise.resolve({path:['nutrition',path]})});
 assert.equal(response.status,405);assert.equal(response.headers.get('allow'),'GET');
 }
 assert.equal(writes,0);assert.equal(notionRequests,reads);
});
test('식품 DB는 섭취 DB 설정 실패와 독립적으로 목록을 유지하며 스키마 오류는 진단',async t=>{
 const {foodLibrary,validateFoodSchema}=await import('../lib/food-store');
 const old=global.fetch;t.after(()=>{global.fetch=old;});
 Object.assign(process.env,{NOTION_TOKEN:'test',NOTION_FOOD_LIBRARY_DATA_SOURCE_ID:'food'});
 delete process.env.NOTION_FOOD_INTAKE_DATA_SOURCE_ID;
 let schemaBad=false,queryCount=0;
 global.fetch=async(input)=>{
  const url=new URL(String(input));
  if(url.pathname==='/v1/data_sources/food')return Response.json({properties:schemaBad?{}:Object.fromEntries(Object.entries(foodFields).map(([name,type])=>[name,{type}]))});
  if(url.pathname.includes('/data_sources/food/query')){queryCount++;return Response.json({results:[{id:'f',properties:{'식품명':{title:[{plain_text:'샘플'}]}}}],next_cursor:null});}
  throw new Error('usage query unavailable');
 };
 const result=await foodLibrary();assert.equal(result.foods.length,1);assert.ok(result.usageError);assert.equal(queryCount,1);
 schemaBad=true;await assert.rejects(()=>validateFoodSchema('food',foodFields),/스키마.*식품명/);
});

