import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {GET,POST,PUT,PATCH,DELETE} from '../app/api/[...path]/route';
import {digest} from '../lib/auth';
import {sleepFields} from '../lib/wellness-overview';
import {caffeineFields} from '../lib/wellness-store';
import {mergeFeelingActivity,planCaffeineConnection} from '../lib/wellness-input';
import type {Page} from '../lib/notion';
const rich=(plain_text:string)=>[{plain_text}];
test('P2-11/20: 활동 병합 계획은 기존 평가 보존, 카페인은 기존 Water ID/과거 스냅샷 보존',()=>{
 const meal={id:'m',title:'샘플',category:'아침',startAt:'2026-12-01T05:00:00+09:00',endAt:'2026-12-01T05:20:00+09:00',durationMinutes:20,displayDuration:'20분',foods:'',sharedNote:'',images:[]};
 const existing:Page={id:'f',properties:{'관련 식단':{relation:[{id:'m'}]},'원본 키':{rich_text:rich('m:feeling:1')},'만족도':{number:5},'메모':{rich_text:rich('기존 평가')}}};
 const before=JSON.stringify(existing),merged=mergeFeelingActivity(existing,meal,{'식후 활동 여부':{select:{name:'활동함'}}});
 assert.equal(merged.id,'f');assert.equal(merged.properties['만족도'].number,5);assert.equal(JSON.stringify(existing),before);
 const water:Page={id:'w',properties:{'섭취량(mL)':{number:325.5}}};
 const food:Page={id:'product',properties:{'기준량':{number:651},'기준 단위':{select:{name:'mL'}},'브랜드':{rich_text:rich('샘플 브랜드')},'카페인(mg)':{number:265.9},'카페인 출처':{rich_text:rich('샘플 출처')}}};
 const plan=planCaffeineConnection(water,food,false);assert.equal(plan.id,'w');assert.equal(plan.properties['카페인(mg)'].number,132.95);assert.equal(plan.properties['카페인 정확도'].select?.name,'추정값');
 const saved={id:'w',properties:plan.properties};food.properties['카페인(mg)'].number=500;const next=planCaffeineConnection(saved,food,false);assert.equal(next.changed,false);assert.equal(next.properties['카페인(mg)'].number,132.95);
});
test('COM-01/02/03: 사이트/위조역할 차단·본인 세션 분리·부분 실패·건강 쓰기 거부',async t=>{
 const originalFetch=global.fetch;t.after(()=>{global.fetch=originalFetch;});
 const origin='https://mealshin-nine.vercel.app',publicHash='a'.repeat(32)+':'+'b'.repeat(64),salt='c'.repeat(32);
 const ownerHash=salt+':'+scryptSync('wellness-only',Buffer.from(salt,'hex'),32).toString('hex');
 Object.assign(process.env,{OWNER_PASSWORD_HASH:publicHash,WELLNESS_OWNER_PASSWORD_HASH:ownerHash,AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'test',NOTION_SLEEP_LOG_DATA_SOURCE_ID:'sleep',NOTION_TOKEN:'test',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_FOOD_LIBRARY_DATA_SOURCE_ID:'food',NOTION_MEAL_FEELING_DATA_SOURCE_ID:'feelings',NOTION_WATER_LOG_DATA_SOURCE_ID:'water'});
 const owners=new Map<string,string>();let reads=0,writes=0;
 global.fetch=async(input,options)=>{
 const url=new URL(String(input)),body=options?.body?JSON.parse(String(options.body)):{};
 if(url.hostname==='redis.test'){const [command,key,value]=body;let result:unknown=1;if(command==='GET')result=key.endsWith(':wellness-owner')?owners.get(key)??null:'site:'+digest(publicHash);if(command==='SET'){owners.set(key,value);result='OK';}return Response.json({result});}
 reads++;if(options?.method==='PATCH'||url.pathname==='/v1/pages')writes++;
 if(url.pathname==='/v1/data_sources/sleep')return Response.json({properties:Object.fromEntries(Object.entries(sleepFields).map(([name,type])=>[name,{type}]))});
 if(url.pathname==='/v1/data_sources/sleep/query')return Response.json({results:[{id:'sleep-record',properties:{'취침':{date:{start:'2026-11-30T15:00:00.000Z'}},'기상':{date:{start:'2026-11-30T20:10:00.000Z'}}}}],next_cursor:null});
 if(url.pathname==='/v1/data_sources/feelings')return new Response('',{status:503});
 if(url.pathname==='/v1/data_sources/water')return Response.json({properties:Object.fromEntries(Object.entries(caffeineFields).map(([name,type])=>[name,{type,relation:{data_source_id:'food'}}]))});
 if(url.pathname==='/v1/data_sources/water/query'){
 assert.equal(body.filter.and[0].date.on_or_after,'2026-12-01T00:00:00+09:00');
 assert.equal(body.filter.and[1].date.before,'2026-12-02T00:00:00+09:00');
 return Response.json({results:[{id:'coffee',properties:{'섭취 일시':{date:{start:'2026-11-30T23:00:00.000Z'}},'음료 종류':{select:{name:'커피'}}}}],next_cursor:null});
 }
 if(url.pathname.includes('/query'))return Response.json({results:[],next_cursor:null});
 throw new Error('Unexpected path');
 };
 const request=(path:string,method='GET',token='a',body?:unknown)=>new Request(origin+'/api/wellness/'+path,{method,headers:{cookie:'meal_note_session='+token.repeat(43),origin,'content-type':'application/json','x-role':'owner'},body:body===undefined?undefined:JSON.stringify(body)});
 const ctx=(area:string)=>({params:Promise.resolve({path:['wellness',area]})});
 assert.equal((await GET(new Request(origin+'/api/wellness/phase2?date=2026-12-01'),ctx('phase2'))).status,401);
 assert.equal((await GET(request('overview?date=2026-12-01'),ctx('overview'))).status,403);assert.equal(reads,0);
 assert.equal((await GET(request('sleep?date=2026-12-01'),ctx('sleep'))).status,200);
 assert.equal((await GET(request('phase2?date=2026-12-01'),ctx('phase2'))).status,200);
 const sharedSummary=await GET(request('summary?date=2026-12-01'),ctx('summary'));assert.equal(sharedSummary.status,200);const publicData=await sharedSummary.json();for(const key of ['exercise','body','suggestions','aiReview'])assert.ok(!(key in publicData));
 assert.equal((await GET(request('daily-ai-review?date=2026-12-01'),ctx('daily-ai-review'))).status,403);
 const publicCoffee=await GET(request('caffeine?date=2026-12-01'),ctx('caffeine'));
 assert.equal(publicCoffee.status,200);const coffeeData=await publicCoffee.json();
 assert.equal(coffeeData.feelings.data,null);assert.equal(coffeeData.caffeine.data.count,1);
 assert.equal(coffeeData.caffeine.data.rows[0].day,'2026-12-01');assert.equal(coffeeData.caffeine.data.rows[0].caffeine,null);
 assert.equal((await GET(new Request(origin+'/api/wellness/caffeine?date=2026-12-01'),ctx('caffeine'))).status,401);
 for(const area of ['caffeine','phase2','sleep','summary','daily-ai-review'])for(const handler of [POST,PUT,PATCH,DELETE]){
 const method=handler===POST?'POST':handler===PUT?'PUT':handler===PATCH?'PATCH':'DELETE';
 assert.equal((await handler(request(area,method),ctx(area))).status,405);
 }
 assert.equal((await POST(request('unlock','POST','a',{password:'wrong'}),ctx('unlock'))).status,403);
 assert.equal((await POST(request('unlock','POST','a',{password:'wellness-only'}),ctx('unlock'))).status,200);
 const unavailable=await GET(request('daily-ai-review?date=2026-12-01'),ctx('daily-ai-review'));assert.equal(unavailable.status,200);assert.equal((await unavailable.json()).status,'unavailable');
 assert.equal((await POST(request('daily-ai-review?date=2026-12-01','POST','a',{date:'2026-12-01'}),ctx('daily-ai-review'))).status,405);
 const sleepResponse=await GET(request('sleep?date=2026-12-01'),ctx('sleep'));assert.equal(sleepResponse.status,200);const sleepData=await sleepResponse.json();assert.equal(sleepData.data.rows.length,1);assert.equal(sleepData.data.rows[0].day,'2026-12-01');assert.equal(sleepData.data.intervalAverage,310);
 const good=await GET(request('phase2?date=2026-12-01'),ctx('phase2'));assert.equal(good.status,200);const data=await good.json();assert.ok(data.feelings.error);assert.equal(data.caffeine.data.count,1);
 assert.equal((await GET(request('phase2?date=2026-12-01','GET','b'),ctx('phase2'))).status,200);
 const before=reads;
 for(const [method,handler] of [['POST',POST],['PUT',PUT],['PATCH',PATCH],['DELETE',DELETE]] as const)assert.equal((await handler(request('overview',''+method),ctx('overview'))).status,405);
 assert.equal(reads,before);assert.equal(writes,0);assert.equal(good.headers.get('cache-control'),'private, no-store');
 owners.clear();assert.equal((await GET(request('overview?date=2026-12-01'),ctx('overview'))).status,403);
 for(const area of ['phase2','sleep'])assert.equal((await GET(new Request(origin+'/api/wellness/'+area+'?date=2026-12-01'),ctx(area))).status,401);
});

