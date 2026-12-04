import {test} from 'node:test';import assert from 'node:assert/strict';
import {syncAppleSleep} from '../lib/sleep-health-sync';
import {allSleepFields} from '../lib/sleep-health-properties';
import {sleepManualFields} from '../lib/sleep-health-contracts';
import type {Page} from '../lib/notion';
import {sleepInput,healthNow} from './sleep-health-fixture';
const origin='https://mealshin-nine.vercel.app',token='sample-sleep-token-abcdefghijklmnopqrstuvwxyz123456';
const rich=(plain_text:string)=>[{plain_text}];
const manual=():Page=>({id:'sample-existing',properties:{'기록명':{title:rich('2026-12-03 수면')},'취침':{date:{start:'2026-12-03T00:07:00+09:00'}},'기상':{date:{start:'2026-12-03T05:10:00+09:00'}},'실제 수면(분)':{number:303},'수면 만족도':{number:4},'메모':{rich_text:rich('샘플 직접 입력 메모')},'원본 키':{rich_text:rich('sample-manual-key')},'중간 각성 횟수':{number:2},'기록 정확도':{select:{name:'확인값'}}}});
function toRead(properties:Record<string,unknown>):Page['properties']{return JSON.parse(JSON.stringify(properties),(key,value)=>key==='rich_text'||key==='title'?value.map((p:{text:{content:string}})=>({plain_text:p.text.content})):value);}
test('SL API: authentication, size, locks, upsert, readback and manual preservation (isolated mock only)',async t=>{
 t.mock.method(Date,'now',()=>healthNow+5000);
 const oldEnv={...process.env},oldFetch=global.fetch;let pages:Page[]=[],mode='',creates=0,patches=0,notionCalls=0,patch429=0;const commands=new Map<string,unknown>(),writes:{method:string;properties:Record<string,unknown>}[]=[];
 Object.assign(process.env,{SLEEP_SYNC_ENABLED:'true',SLEEP_SYNC_ALLOW_UNVERIFIED:'false',SLEEP_SYNC_TOKEN:token,SLEEP_SYNC_REPROCESS_TOKEN:'historic-sample-token-abcdefghijklmnopqrstuvwxyz12345',AUTH_STORE_URL:'https://redis.sleep.test',AUTH_STORE_TOKEN:'sample',NOTION_TOKEN:'sample',NOTION_SLEEP_LOG_DATA_SOURCE_ID:'sample-sleep'});
 const savedProperties=(properties:Record<string,unknown>)=>{const p=toRead(properties);if(mode==='minute-dates')for(const value of Object.values(p))if(value.date?.start.includes('T'))value.date.start=new Date(Math.floor(Date.parse(value.date.start)/60000)*60000).toISOString();return p;};
 global.fetch=async(input,init)=>{
  const url=new URL(String(input)),method=init?.method||'GET';
  if(url.host==='redis.sleep.test'){
   const [op,...args]=JSON.parse(String(init?.body));let result:unknown=null;
   if(op==='GET')result=commands.get(args[0])??null;
   else if(op==='DEL')result=commands.delete(args[0])?1:0;
   else if(op==='SET'){if(args.includes('NX')&&commands.has(args[0]))result=null;else{commands.set(args[0],args[1]);result='OK';}}
   else if(op==='EVAL'){
    const [script,count,...rest]=args;const keys=rest.slice(0,count),values=rest.slice(count);
    if(script.includes("redis.call('INCR'"))result=1;
    else if(script.includes("redis.call('SET',KEYS[2]")){if(commands.get(keys[0])===values[0]&&!commands.has(keys[1])){commands.set(keys[1],values[0]);result=1;}else result=0;}
    else if(commands.get(keys[0])===values[0]){if(script.includes("redis.call('DEL'"))commands.delete(keys[0]);result=1;}else result=0;
   }return Response.json({result});
  }
  assert.equal(url.host,'api.notion.com');notionCalls++;
  if(url.pathname==='/v1/data_sources/sample-sleep')return Response.json({properties:Object.fromEntries(Object.entries(allSleepFields).map(([name,type])=>[name,{type}]))});
  if(url.pathname==='/v1/data_sources/sample-sleep/query'){
   const input=JSON.parse(String(init?.body));if(mode==='pagination'&&!input.start_cursor)return Response.json({results:[],has_more:true,next_cursor:'page-2'});
   return Response.json({results:structuredClone(pages),has_more:false,next_cursor:null});
  }
  if(method==='POST'&&url.pathname==='/v1/pages'){
   const body=JSON.parse(String(init?.body));creates++;writes.push({method,properties:body.properties});const page={id:'sample-new-'+creates,properties:savedProperties(body.properties)};pages.push(page);
   if(mode==='external-manual-race')pages.push(manual());
   if(mode==='lost-create')throw new Error('sample network interruption');return Response.json(page);
  }
  if(method==='PATCH'){
   if(mode==='patch-429'&&patch429++===0)return Response.json({error:'sample rate limit'},{status:429,headers:{'Retry-After':'0.05'}});
   if(mode==='patch-503')return Response.json({error:'sample unavailable'},{status:503});
   const body=JSON.parse(String(init?.body)),page=pages.find(p=>url.pathname.endsWith(p.id))!;patches++;writes.push({method,properties:body.properties});Object.assign(page.properties,savedProperties(body.properties));if(mode==='lost-patch')throw new Error('sample lost patch reply');if(mode==='concurrent-manual-edit')page.properties['메모']={rich_text:rich('샘플 동시 수동 수정')};return Response.json(page);
  }
  if(method==='GET'&&url.pathname.startsWith('/v1/pages/')){const p=structuredClone(pages.find(p=>url.pathname.endsWith(p.id))!);if(mode==='bad-readback')p.properties['측정 실제 수면(분)']={number:999};return Response.json(p);}
  throw new Error('Unexpected mock request '+url.pathname);
 };
 const payload=()=>{const p=sleepInput(),now=Date.now();p.collectedAt=new Date(now-500).toISOString();return p;};
 const send=(value:unknown=payload(),auth=token,raw=false)=>syncAppleSleep(new Request(origin+'/api/sleep/apple-health/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:raw?String(value):JSON.stringify(value)}));
 function reset(){pages=[];mode='';creates=patches=notionCalls=patch429=0;commands.clear();writes.length=0;}
 try{
  await t.test('SL07/12 unauthorized and disabled have zero Notion calls, no sensitive errors',async()=>{
   assert.equal((await send(undefined,'wrong-token')).status,401);assert.equal(notionCalls,0);process.env.SLEEP_SYNC_ENABLED='false';assert.equal((await send()).status,503);process.env.SLEEP_SYNC_ENABLED='true';assert.equal(notionCalls,0);
  });
  await t.test('SL24 400/413/422; no Notion write',async()=>{
   assert.equal((await send('{broken',token,true)).status,400);assert.equal((await send('x'.repeat(512*1024+1),token,true)).status,413);assert.equal((await send({...payload(),schemaVersion:2})).status,422);assert.equal(creates+patches,0);
  });
  await t.test('V1.1 dry-run authenticates while disabled, validates unknown with zero external calls',async()=>{
   reset();process.env.SLEEP_SYNC_ENABLED='false';const p=payload();const q={...p,samples:p.samples.map(s=>({...s,sourceKind:'unknown'}))};
   const request=(auth=token,value:unknown=q)=>new Request(origin+'/api/sleep/apple-health/sync?dryRun=true',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify(value)});
   assert.equal((await syncAppleSleep(request('wrong'))).status,401);
   const r=await syncAppleSleep(request());assert.equal(r.status,200);const b=await r.json();assert.equal(b.status,'validated');assert.equal(b.validationState,'pending');assert.equal(b.measurement.syncState,'partial');assert.equal(b.measurement.deviceVerification,'unverified');assert.equal(b.persisted,false);
   assert.equal((await syncAppleSleep(request(token,{...q,targetSleepDate:'bad'}))).status,422);
   assert.equal((await syncAppleSleep(request(token,{...q,dryRun:true}))).status,422);
   assert.equal((await syncAppleSleep(new Request(origin+'/api/sleep/apple-health/sync?dryRun=TRUE',{method:'POST',body:JSON.stringify(q)}))).status,422);
   assert.equal((await(await syncAppleSleep(request(token,{...q,samples:[]}))).json()).status,'no_data');
   const overlap={...q,samples:[...q.samples,{...q.samples[1],stage:'deep'}]};assert.equal((await syncAppleSleep(request(token,overlap))).status,409);
   assert.equal(notionCalls,0);assert.equal(commands.size,0);assert.equal(creates+patches,0);process.env.SLEEP_SYNC_ENABLED='true';
  });
  await t.test('V1.1 repeated unverified submission never updates complete measurement or manual fields',async()=>{
   reset();pages=[manual()];const p=payload();await send(p);const before=structuredClone(pages),beforePatches=patches;const q={...p,requestId:'unknown-source-request',samples:p.samples.map(s=>({...s,sourceKind:'unknown'}))};
   for(let n=0;n<2;n++){const b=await(await send(q)).json();assert.equal(b.status,'validation_pending');assert.equal(b.persisted,false);}
   assert.deepEqual(pages,before);assert.equal(creates,0);assert.equal(patches,beforePatches);
  });
  await t.test('pending policy: missing flag stays disabled with zero external calls',async()=>{
   reset();delete process.env.SLEEP_SYNC_ALLOW_UNVERIFIED;const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));
   const b=await(await send({...p,allowUnverified:true})).json();assert.equal(b.status,'validation_pending');assert.equal(b.persisted,false);assert.equal(notionCalls,0);assert.equal(creates+patches,0);
   process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';
  });
  await t.test('pending policy: opt-in creates once, round-trips pending warnings, retries unchanged',async()=>{
   reset();process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';
   try{
    const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));
    const b=await(await send(p)).json();assert.equal(b.status,'created');assert.equal(b.persisted,true);assert.equal(b.validationState,'pending');assert.equal(b.syncState,'partial');
    assert.ok(b.warnings.includes('DEVICE_UNVERIFIED'));assert.ok(b.warnings.includes('VALIDATION_PENDING'));
    assert.equal(pages[0].properties['수집 출처'].select?.name,'Apple 건강');assert.equal(pages[0].properties['동기화 상태'].select?.name,'부분 측정');
    for(const field of Object.keys(sleepManualFields).filter(f=>f!=='기록명'))assert.equal(pages[0].properties[field],undefined);
    const retry=await(await send({...p,requestId:'pending-repeat-request'})).json();assert.equal(retry.status,'unchanged');assert.equal(retry.persisted,true);assert.equal(retry.validationState,'pending');assert.ok(retry.warnings.includes('VALIDATION_PENDING'));assert.equal(creates,1);assert.equal(patches,0);
    const before=structuredClone(pages);const changed={...p,requestId:'pending-conflict-request',samples:p.samples.filter(s=>s.stage!=='awake')};assert.equal((await send(changed)).status,409);assert.deepEqual(pages,before);assert.equal(patches,0);
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('pending policy: identified measurements protected against pending writes',async()=>{
   process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';
   try{
    for(const kind of ['complete','partial'] as const){
     reset();const p=payload();pages=[manual()];
     const known={...p,samples:kind==='partial'?p.samples.filter(s=>s.stage!=='awake'):p.samples};assert.equal((await send(known)).status,200);
     const before=structuredClone(pages),beforeWrites=writes.length;
     const unknown={...p,requestId:'pending-protected-'+kind,samples:p.samples.map(s=>({...s,sourceKind:'unknown'}))};
     assert.equal((await send(unknown)).status,409);assert.deepEqual(pages,before);assert.equal(writes.length,beforeWrites);
    }
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('pending manual attach: same ID, only automatic fields, all manual fields preserved, replay unchanged',async()=>{
   process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';
   try{
    for(const populated of [false,true]){
     reset();pages=[populated?manual():{id:'sample-empty-manual',properties:{'기록명':{title:rich('2026-12-03 수면')},'수면 날짜':{date:{start:'2026-12-03'}},'수집 출처':{select:{name:'직접 입력'}}}}];
     const before=structuredClone(pages[0]),p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));
     const b=await(await send(p)).json();assert.equal(b.status,'updated');assert.equal(b.persisted,true);assert.equal(b.validationState,'pending');assert.equal(creates,0);assert.equal(patches,1);assert.equal(pages[0].id,before.id);
     for(const name of Object.keys(sleepManualFields))assert.deepEqual(pages[0].properties[name],before.properties[name]);
     assert.equal(Object.keys(writes[0].properties).length,17);assert.equal(pages[0].properties['수집 출처'].select?.name,'Apple 건강');assert.equal(pages[0].properties['동기화 상태'].select?.name,'부분 측정');
     assert.equal((await(await send({...p,requestId:'manual-pending-repeat'})).json()).status,'unchanged');assert.equal(patches,1);assert.equal(creates,0);
    }
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('pending manual attach: residual measurement, duplicate day and conflicting wake remain blocked',async()=>{
   process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';
   try{
    for(const properties of [{'측정 실제 수면(분)':{number:0}},{'수면 구간 JSON':{rich_text:rich('{broken')}},{'동기화 상태':{select:{name:'완료'}}},{'측정 수면 시작':{date:{start:'2026-12-03T00:05:00+09:00'}}},{'측정 시간대':{rich_text:rich('Asia/Seoul')}},{'기상':{date:{start:'2026-12-03T12:00:00+09:00'}}}]){
     reset();pages=[manual()];Object.assign(pages[0].properties,properties);const before=structuredClone(pages),p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));assert.equal((await send(p)).status,409);assert.deepEqual(pages,before);assert.equal(creates+patches,0);
    }
    reset();pages=[manual(),{...manual(),id:'sample-duplicate'}];const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));assert.equal((await send(p)).status,409);assert.equal(creates+patches,0);
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('pending manual attach: lost patch reply recovers once and concurrent manual edits survive',async()=>{
   process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';
   try{
    for(const testMode of ['lost-patch','concurrent-manual-edit']){
     reset();mode=testMode;pages=[manual()];const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));assert.equal((await send(p)).status,200);assert.equal(patches,1);assert.equal(creates,0);
     if(testMode==='concurrent-manual-edit')assert.equal(pages[0].properties['메모'].rich_text![0].plain_text,'샘플 동시 수동 수정');
     assert.equal((await(await send(p)).json()).status,'unchanged');assert.equal(patches,1);
    }
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('pending policy: dry-run and master switch still prevent writes when opted in',async()=>{
   reset();process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';process.env.SLEEP_SYNC_ENABLED='false';
   try{
    const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));
    assert.equal((await send(p)).status,503);
    const request=new Request(origin+'/api/sleep/apple-health/sync?dryRun=true',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(p)});
    const b=await(await syncAppleSleep(request)).json();assert.equal(b.persisted,false);assert.equal(b.validationState,'pending');assert.equal(notionCalls,0);assert.equal(commands.size,0);
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';process.env.SLEEP_SYNC_ENABLED='true';}
  });
  await t.test('pending policy: lost create reply recovers without duplicate pending records',async()=>{
   reset();process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';mode='lost-create';
   try{const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown'}));assert.equal((await send(p)).status,200);assert.equal((await(await send(p)).json()).status,'unchanged');assert.equal(creates,1);assert.equal(patches,0);}
   finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('Notion minute dates: second-precision samples persist and retry without another PATCH',async()=>{
   reset();process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';mode='minute-dates';pages=[manual()];
   try{
    const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown',start:new Date(Date.parse(s.start)+9*3600000+16000).toISOString().replace('Z','+09:00'),end:new Date(Date.parse(s.end)+9*3600000+16000).toISOString().replace('Z','+09:00')}));
    const b=await(await send(p)).json();assert.equal(b.status,'updated');assert.equal(b.persisted,true);assert.equal(patches,1);
    const retry=await(await send({...p,requestId:'minute-dates-repeat'})).json();assert.equal(retry.status,'unchanged');assert.equal(retry.validationState,'pending');assert.equal(patches,1);assert.equal(creates,0);
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('legacy pending recovery: minute-indexed saved timeline resolves without replaying PATCH',async()=>{
   reset();process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='true';pages=[manual()];mode='bad-readback';
   try{
    const p=payload();p.samples=p.samples.map(s=>({...s,sourceKind:'unknown',start:new Date(Date.parse(s.start)+9*3600000+16000).toISOString().replace('Z','+09:00'),end:new Date(Date.parse(s.end)+9*3600000+16000).toISOString().replace('Z','+09:00')}));
    assert.equal((await send(p)).status,503);assert.equal(patches,1);
    const stored=JSON.parse(pages[0].properties['수면 구간 JSON'].rich_text!.map(t=>t.plain_text).join(''));delete stored.syncedAt;pages[0].properties['수면 구간 JSON']={rich_text:rich(JSON.stringify(stored))};mode='';
    assert.ok([...commands.keys()].some(k=>k.startsWith('meal:sleep:pending:')));
    const b=await(await send({...p,requestId:'legacy-pending-recovery'})).json();assert.equal(b.status,'unchanged');assert.equal(b.persisted,true);assert.equal(b.validationState,'pending');assert.equal(patches,1);assert.equal(creates,0);assert.equal([...commands.keys()].some(k=>k.startsWith('meal:sleep:pending:')),false);
   }finally{process.env.SLEEP_SYNC_ALLOW_UNVERIFIED='false';}
  });
  await t.test('SL02/26 existing ID and 9 manual properties unchanged; only 17 automatic PATCH fields',async()=>{
   reset();pages=[manual()];const before=structuredClone(pages[0].properties);const response=await send();assert.equal(response.status,200);assert.equal((await response.json()).status,'updated');assert.equal(creates,0);assert.equal(pages[0].id,'sample-existing');for(const name of Object.keys(sleepManualFields))assert.deepEqual(pages[0].properties[name],before[name]);assert.equal(Object.keys(writes[0].properties).length,17);assert.equal(writes[0].properties['동기화 키']!==undefined,true);
  });
  await t.test('SL03/04 new record, three identical requests => one create and unchanged',async()=>{
   reset();const p=payload();const a=await(await send(p)).json(),b=await(await send(p)).json(),c=await(await send(p)).json();assert.deepEqual([a.status,b.status,c.status],['created','unchanged','unchanged']);assert.equal(creates,1);assert.equal(patches,0);assert.equal(pages[0].properties['실제 수면(분)'],undefined);assert.equal(pages[0].properties['수면 만족도'],undefined);
  });
  await t.test('SL05 concurrent API creates serialize, contention is explicit 409',async()=>{
   reset();const p=payload();const responses=await Promise.all([send(p),send({...p,requestId:'second-sample-request'})]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(creates,1);
  });
  await t.test('SL06 duplicate candidates, no arbitrary merge or mutation',async()=>{
   reset();pages=[manual(),{...manual(),id:'sample-second'}];assert.equal((await send()).status,409);assert.equal(creates+patches,0);
  });
  await t.test('SL08 lost create reply is recovered by requery; repeat does not create',async()=>{
   reset();mode='lost-create';const p=payload();assert.equal((await send(p)).status,200);assert.equal(creates,1);assert.equal((await(await send(p)).json()).status,'unchanged');assert.equal(creates,1);
  });
  await t.test('SL09 empty and unknown source do not create zero-minute records',async()=>{
   reset();assert.equal((await(await send({...payload(),samples:[]})).json()).status,'no_data');assert.equal((await(await send({...payload(),samples:payload().samples.map(s=>({...s,sourceKind:'unknown'}))})).json()).status,'validation_pending');assert.equal(creates+patches,0);
  });
  await t.test('SL10 complete data preserved against partial, shortened or stale inputs',async()=>{
   reset();const p=payload();await send(p);const shorter={...p,requestId:'partial-sample-request',samples:p.samples.filter(s=>s.stage!=='awake')};const response=await send(shorter);assert.equal((await response.json()).status,'kept_existing');assert.equal(patches,0);
   const correction={...p,requestId:'sample-confirmed-correction',confirmReduction:true,samples:[p.samples[0],{...p.samples[1],end:'2026-12-03T04:05:00+09:00'}]};
   assert.equal((await send(correction)).status,403);
   const previousSync=new Date(Date.now()-2000).toISOString();pages[0].properties['최종 동기화 일시']={date:{start:previousSync}};
   const timeline=JSON.parse(pages[0].properties['수면 구간 JSON'].rich_text!.map(t=>t.plain_text).join(''));timeline.syncedAt=previousSync;pages[0].properties['수면 구간 JSON']={rich_text:rich(JSON.stringify(timeline))};
   assert.equal((await(await send(correction,'historic-sample-token-abcdefghijklmnopqrstuvwxyz12345')).json()).status,'updated');assert.equal(pages[0].properties['측정 실제 수면(분)'].number,240);
  });
  await t.test('SL11 Retry-After honored on patch; failure never returns false success',async()=>{
   reset();pages=[manual()];mode='patch-429';const start=performance.now();assert.equal((await send()).status,200);assert.ok(performance.now()-start>=45);assert.equal(patches,1);
   reset();pages=[manual()];mode='patch-503';const before=structuredClone(pages);assert.equal((await send()).status,503);assert.deepEqual(pages,before);mode='full';assert.equal((await send()).status,503);assert.equal(patches,0);
   reset();pages=[manual()];mode='lost-patch';assert.equal((await send()).status,200);assert.equal(patches,1);
  });
  await t.test('SL pagination/readback/request ID conflict and manual concurrent edits',async()=>{
   reset();mode='pagination';const other=manual();other.id='sample-prior-day';other.properties['기록명']={title:rich('2026-12-02 수면')};other.properties['취침']={date:{start:'2026-12-02T00:07:00+09:00'}};other.properties['기상']={date:{start:'2026-12-02T05:10:00+09:00'}};const otherBefore=structuredClone(other);pages=[other,manual()];assert.equal((await send()).status,200);assert.equal(creates,0);assert.deepEqual(pages[0],otherBefore);
   reset();const first=payload();await send(first);assert.equal((await send({...first,collectedAt:new Date(Date.now()-400).toISOString()})).status,409);
   reset();mode='bad-readback';assert.equal((await send()).status,503);
   reset();mode='concurrent-manual-edit';pages=[manual()];assert.equal((await send()).status,200);assert.equal(pages[0].properties['메모'].rich_text![0].plain_text,'샘플 동시 수동 수정');
  });
  await t.test('SL05 external Notion manual-create race is detected, never deleted (integration limitation)',async()=>{
   reset();mode='external-manual-race';assert.equal((await send()).status,409);assert.equal(pages.length,2);assert.equal(pages[1].id,'sample-existing');
  });
 }finally{global.fetch=oldFetch;for(const key of Object.keys(process.env))if(!(key in oldEnv))delete process.env[key];Object.assign(process.env,oldEnv);}
});
