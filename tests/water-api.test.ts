import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { GET, POST, PATCH, DELETE } from '../app/api/[...path]/route';
import { digest } from '../lib/auth';
import { hydrationGoalId } from '../lib/water-config';
import type { Page, Property } from '../lib/notion';

type Row=Page & {parent:{data_source_id:string};archived?:boolean;in_trash?:boolean};
const text=(plain_text:string)=>[{plain_text}];
const goalSource='water-goals';
const progressSource='water-progress';
const source='water-log';
const mealSource='water-meals';
const reviewSource='water-reviews';
const mealId='11111111-1111-1111-1111-000000000001';
const progressId='11111111-1111-1111-1111-000000000002';
const origin='https://mealshin-nine.vercel.app';

test('water API persists records once, resumes partial sync and protects private and confirmed evaluations',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-30T12:00:00Z')});
  const verifier='a'.repeat(32)+':'+ 'b'.repeat(64);
  Object.assign(process.env,{OWNER_PASSWORD_HASH:verifier,AUTH_STORE_URL:'https://water-redis.test',AUTH_STORE_TOKEN:'fake',
    NOTION_TOKEN:'fake',NOTION_WATER_LOG_DATA_SOURCE_ID:source,NOTION_IMPROVEMENT_TRACKER_DATA_SOURCE_ID:goalSource,
    NOTION_GOAL_PROGRESS_DATA_SOURCE_ID:progressSource,NOTION_MEAL_LOG_DATA_SOURCE_ID:mealSource,
    NOTION_DAILY_REVIEW_DATA_SOURCE_ID:reviewSource});
  const rows:Row[]=[
    {id:hydrationGoalId,last_edited_time:'2026-11-29T00:00:00Z',parent:{data_source_id:goalSource},properties:{
      '개선 목표':{title:text('샘플 수분 목표')},'목표 ID':{rich_text:text('HYDRATION-20261129')},
      '목표 상태':{select:{name:'진행중'}},'실천 기준':{rich_text:text('하루 1000mL')},'최초 제안일':{date:{start:'2026-11-29'}},
    }},
    {id:progressId,last_edited_time:'2026-11-29T00:00:00Z',parent:{data_source_id:progressSource},properties:{
      '평가 날짜':{date:{start:'2026-11-29'}},'개선 목표':{relation:[{id:hydrationGoalId}]},
      '달성 상태':{select:{name:'판단불가'}},'평가 출처':{select:{name:'AI 초안'}},
      '평가 기준 버전':{rich_text:text('hydration-v1-2026-11-29')},'강사 의견':{rich_text:text('보존할 강사 의견')},
      '사용자 메모':{rich_text:text('보존할 메모')},
    }},
    {id:mealId,last_edited_time:'2026-11-29T00:00:00Z',parent:{data_source_id:mealSource},properties:{
      '기록명':{title:text('샘플 커피 식단')},'식사 시작':{date:{start:'2026-11-29T10:00:00+09:00'}},
      '공유 여부':{checkbox:true},'음식 내용':{rich_text:text('샘플 커피')},
    }},
  ];
  const store=new Map<string,string>();
  let sequence=10,failProgress=false,failWaterRead=false,failWaterPermission=false,loseCreateResponse=false,losePatchResponse=false;
  const originalFetch=global.fetch;
  t.after(()=>{global.fetch=originalFetch;});
  const rowById=(id:string)=>rows.find(row=>row.id===id)!;
  const activeWater=()=>rows.filter(row=>row.parent.data_source_id===source && !row.archived);
  const properties=(input:Record<string,unknown>):Record<string,Property> =>
    Object.fromEntries(Object.entries(input).map(([name,value])=>{
      const field=value as {rich_text?:{text:{content:string}}[];title?:{text:{content:string}}[]};
      if(field.rich_text) return [name,{rich_text:field.rich_text.map(item=>({plain_text:item.text.content}))}];
      if(field.title) return [name,{title:field.title.map(item=>({plain_text:item.text.content}))}];
      return [name,value as Property];
    }));
  global.fetch=async(input,options)=>{
    const url=new URL(input.toString());
    const body=options?.body ? JSON.parse(String(options.body)) : {};
    if(url.hostname==='water-redis.test') {
      const [command,a,b,c,d,e]=body;
      let result:unknown=null;
      if(command==='GET') result=String(a).startsWith('meal:session:') ? 'site:'+digest(verifier) : store.get(a) ?? null;
      else if(command==='SET') {
        result=c==='NX' && store.has(a) ? null : 'OK';
        if(result) store.set(a,String(b));
      } else if(command==='EVAL' && String(a).includes('INCR')) result=1;
      else if(command==='EVAL' && b===2) {
        result=Number(store.get(c)===e && !store.has(d));
        if(result) store.set(d,e);
      } else if(command==='EVAL' && String(a).includes('PEXPIRE')) result=Number(store.get(c)===d);
      else if(command==='EVAL') {
        result=Number(store.get(c)===d);
        if(result) store.delete(c);
      }
      return Response.json({result});
    }
    assert.equal(url.hostname,'api.notion.com','No model calls or other services');
    const query=url.pathname.match(/^\/v1\/data_sources\/([^/]+)\/query$/);
    if(query) {
      if(query[1]===source && failWaterRead) return new Response(null,{status:403});
      let result=rows.filter(row=>row.parent.data_source_id===query[1] && !row.archived);
      const filters=body.filter?.and ?? [];
      for(const filter of filters) {
        if(filter.date) result=result.filter(row=>{
          const value=row.properties[filter.property]?.date?.start ?? '';
          if(filter.date.equals) return value===filter.date.equals;
          const actual=Date.parse(value);
          return (filter.date.on_or_after===undefined || actual>=Date.parse(filter.date.on_or_after)) &&
            (filter.date.before===undefined || actual<Date.parse(filter.date.before));
        });
        if(filter.checkbox) result=result.filter(row=>row.properties[filter.property]?.checkbox===filter.checkbox.equals);
        if(filter.relation) result=result.filter(row=>row.properties[filter.property]?.relation?.some(item=>item.id===filter.relation.contains));
      }
      return Response.json({results:result,next_cursor:null});
    }
    if(url.pathname==='/v1/pages' && options?.method==='POST') {
      const parent=body.parent.data_source_id;
      assert(parent===source || parent===progressSource,'Meal Log must never be written');
      if(parent===source && failWaterPermission) return new Response(null,{status:403});
      if(parent===progressSource && failProgress) return new Response(null,{status:503});
      const id='11111111-1111-1111-1111-'+String(++sequence).padStart(12,'0');
      const row:Row={id,parent:{data_source_id:parent},last_edited_time:new Date(Date.now()+sequence*1000).toISOString(),properties:properties(body.properties)};
      rows.push(row);
      if(parent===source && loseCreateResponse) {loseCreateResponse=false;return new Response(null,{status:503});}
      return Response.json(row);
    }
    const id=url.pathname.split('/').at(-1)!;
    const row=rows.find(row=>row.id===id);
    if(!row) return new Response(null,{status:404});
    if(options?.method==='PATCH') {
      assert(row.parent.data_source_id===source || row.parent.data_source_id===progressSource,'Original meals and goals are read only');
      if(row.parent.data_source_id===progressSource && failProgress) return new Response(null,{status:503});
      assert(!('강사 확정' in (body.properties ?? {})),'No instructor approval writes');
      if(body.properties) row.properties={...row.properties,...properties(body.properties)};
      if(body.archived!==undefined) row.archived=body.archived;
      row.last_edited_time=new Date(Date.now()+(++sequence)*1000).toISOString();
      if(row.parent.data_source_id===source && losePatchResponse) {losePatchResponse=false;return new Response(null,{status:503});}
    }
    return Response.json(row);
  };
  async function api(path:string,method='GET',body?:unknown,authorized=true,requestOrigin=origin) {
    const request=new Request(origin+'/api/'+path,{method,headers:{
      origin:requestOrigin,...(authorized ? {cookie:'meal_note_session='+'a'.repeat(43)} : {}),
    },...(body===undefined ? {} : {body:JSON.stringify(body)})});
    const context={params:Promise.resolve({path:path.split('?')[0].split('/')})};
    return ({GET,POST,PATCH,DELETE}[method as 'GET'])(request,context);
  }
  const create=(extra:Record<string,unknown>={})=>({
    requestId:randomUUID(),at:'2026-11-29T12:00:00+09:00',kind:'물',amount:180,
    accuracy:'추정값',include:true,mealIds:[],memo:'',...extra,
  });
  const daily=async(day='2026-11-29')=>(await api('water?date='+day)).json();
  const progress=(day:string)=>rows.find(row=>row.parent.data_source_id===progressSource && row.properties['평가 날짜']?.date?.start===day)!;

  assert.equal((await api('water?date=2026-11-29','GET',undefined,false)).status,200);
  assert.equal((await api('water','POST',create(),true,'https://other.test')).status,403);
  assert.equal((await api('water','POST',create({amount:-1}))).status,400);
  assert.equal((await api('water/'+mealId,'DELETE',{requestId:randomUUID(),expectedRevision:'x',confirmDelete:true})).status,404);
  const first=create();
  const result=await (await api('water','POST',first)).json();
  assert.equal(result.saved,true);
  assert.equal(result.syncPending,false);
  assert.equal(activeWater().length,1);
  assert.equal((await (await api('water','POST',first)).json()).recordId,result.recordId);
  assert.equal(activeWater().length,1);
  assert.equal(progress('2026-11-29').properties['강사 의견']?.rich_text?.[0].plain_text,'보존할 강사 의견');
  assert.equal(progress('2026-11-29').properties['사용자 메모']?.rich_text?.[0].plain_text,'보존할 메모');
  assert.equal((await api('water','POST',{...first,amount:999})).status,409);
  const duplicate=create();
  assert.equal((await api('water','POST',duplicate)).status,409);
  assert.equal((await api('water','POST',{...duplicate,allowDuplicate:true})).status,200);
  assert.equal(activeWater().length,2);
  const second=(await daily()).records.find((row:{id:string})=>row.id!==result.recordId);
  const deleteRequest={requestId:randomUUID(),expectedRevision:second.revision,confirmDelete:true};
  losePatchResponse=true;
  assert.equal((await api('water/'+second.id,'DELETE',deleteRequest)).status,502);
  assert.equal((await api('water/'+second.id,'DELETE',deleteRequest)).status,200);
  let original=(await daily()).records[0];
  const update={...first,amount:150,accuracy:'확인값',requestId:randomUUID(),expectedRevision:original.revision};
  losePatchResponse=true;
  assert.equal((await api('water/'+original.id,'PATCH',update)).status,502);
  assert.equal((await api('water/'+original.id,'PATCH',update)).status,200);
  assert.equal((await daily()).summary.total,150);
  assert.equal(activeWater().length,1);
  assert.equal((await api('water/'+original.id,'PATCH',update)).status,200);
  assert.equal((await api('water/'+original.id,'PATCH',{...update,amount:160,requestId:randomUUID()})).status,409);
  original=(await daily()).records[0];
  assert.equal((await api('water/'+original.id,'PATCH',{...update,at:'2026-11-30T08:00:00+09:00',expectedRevision:original.revision,requestId:randomUUID()})).status,200);
  assert.equal((await daily()).summary.total,null);
  assert.equal((await daily('2026-11-30')).summary.total,150);
  assert.equal(progress('2026-11-29').properties['관련 수분 기록']?.relation?.length,0);
  assert.equal(progress('2026-11-30').properties['관련 수분 기록']?.relation?.[0].id,original.id);
  original=(await daily('2026-11-30')).records[0];
  assert.equal((await api('water/'+original.id,'DELETE',{requestId:randomUUID(),expectedRevision:original.revision})).status,400);
  assert.equal((await api('water/'+original.id,'DELETE',{requestId:randomUUID(),expectedRevision:original.revision,confirmDelete:true})).status,200);
  assert.equal((await daily('2026-11-30')).summary.total,null);

  const coffee=await (await api('water','POST',create({at:'2026-11-29T10:00:00+09:00',kind:'커피',amount:350,accuracy:'확인값',mealIds:[mealId],memo:'PRIVATE WATER NOTE'}))).json();
  assert.equal(coffee.syncPending,false);
  await api('water','POST',create({amount:236.5,at:'2026-11-29T12:01:00+09:00'}));
  assert.equal((await daily()).summary.estimated,236.5);
  assert.equal(rowById(coffee.recordId).properties['관련 식단']?.relation?.[0].id,mealId);
  await api('water','POST',create({amount:null,accuracy:'미확인',at:'2026-11-29T12:02:00+09:00'}));
  await api('water','POST',create({kind:'주류',amount:1500,accuracy:'확인값',at:'2026-11-29T12:03:00+09:00'}));
  assert.equal((await daily()).summary.unknown,1);
  assert.equal((await daily()).summary.excluded,1);
  await api('water','POST',create({amount:1000,accuracy:'확인값',at:'2026-11-29T12:04:00+09:00'}));
  assert.equal(progress('2026-11-29').properties['달성 상태']?.select?.name,'달성');
  assert.equal((await daily()).summary.remaining,0);

  failProgress=true;
  const partial=create({at:'2026-11-29T12:05:00+09:00'});
  const count=activeWater().length;
  const partialResult=await (await api('water','POST',partial)).json();
  assert.equal(partialResult.saved,true);
  assert.equal(partialResult.syncPending,true);
  assert.ok(partialResult.recordId);
  assert.equal(activeWater().length,count+1);
  failProgress=false;
  const retried=await (await api('water','POST',partial)).json();
  assert.equal(retried.syncPending,false);
  assert.equal(retried.recordId,partialResult.recordId);
  assert.equal(activeWater().length,count+1);

  progress('2026-11-29').properties['사용자 확인']={checkbox:true};
  progress('2026-11-29').properties['달성 상태']={select:{name:'부분달성'}};
  const protectedResult=await (await api('water','POST',create({at:'2026-11-29T12:06:00+09:00'}))).json();
  assert.equal(protectedResult.syncPending,false);
  assert.ok(protectedResult.warnings.length);
  assert.equal(progress('2026-11-29').properties['달성 상태']?.select?.name,'부분달성');
  assert.equal((await (await api('goals/'+hydrationGoalId+'/progress?day=2026-11-29')).json()).record.needsReview,true);
  progress('2026-11-29').properties['사용자 확인']={checkbox:false};

  rowById(mealId).properties['공유 여부']={checkbox:false};
  const hiddenWater=await daily();
  assert(!JSON.stringify(hiddenWater).includes('PRIVATE WATER NOTE'));
  assert(!hiddenWater.records.some((row:{id:string})=>row.id===coffee.recordId));
  const hiddenProgress=await (await api('goals/'+hydrationGoalId+'/progress?day=2026-11-29')).json();
  assert.equal(hiddenProgress.record,null);
  assert.equal(hiddenProgress.hidden,true);
  rowById(mealId).properties['공유 여부']={checkbox:true};

  failWaterPermission=true;
  const permission=create({at:'2026-11-29T12:07:00+09:00'});
  const beforePermission=activeWater().length;
  assert.equal((await api('water','POST',permission)).status,502);
  assert.equal(activeWater().length,beforePermission);
  failWaterPermission=false;
  assert.equal((await api('water','POST',permission)).status,200);
  loseCreateResponse=true;
  const uncertain=create({at:'2026-11-29T12:08:00+09:00'});
  const beforeUncertain=activeWater().length;
  assert.equal((await api('water','POST',uncertain)).status,502);
  assert.equal(activeWater().length,beforeUncertain+1);
  assert.equal((await api('water','POST',uncertain)).status,409);
  assert.equal(activeWater().length,beforeUncertain+1);
  const parallel=create({at:'2026-11-29T12:09:00+09:00'});
  const beforeParallel=activeWater().length;
  const responses=await Promise.all([api('water','POST',parallel),api('water','POST',parallel)]);
  assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);
  assert.equal((await api('water','POST',parallel)).status,200);
  assert.equal(activeWater().length,beforeParallel+1);
  failWaterRead=true;
  assert.equal((await api('water?date=2026-11-29')).status,502);
  failWaterRead=false;
  const beforeUnclassified=await daily();
  const unclassifiedId=randomUUID();
  rows.push({
    ...rowById(coffee.recordId),id:unclassifiedId,
    properties:{...rowById(coffee.recordId).properties,'음료 종류':{select:null},'섭취량(mL)':{number:500}},
  });
  assert.deepEqual(await daily(),beforeUnclassified);
  const period=await (await api('water/summary?type=monthly&key=2026-11')).json();
  assert.equal(period.current.eligibleDays,2);
  assert.equal(period.previous.average,null);
  assert.equal(period.averageChange,null);
  const goalDashboard=await (await api('goals/dashboard?range=month')).json();
  assert.equal(goalDashboard.coverage.expected,2);
  assert.equal(goalDashboard.entries[0].activeFrom,'2026-11-29');
  assert.equal((await api('goals/'+hydrationGoalId+'/progress','POST',{
    day:'2026-11-28',action:'save',status:'미달성',
  })).status,400);
  assert.equal((await api('water/summary?range=bad')).status,400);
  assert.equal((await api('water/summary?range=week&date=2099-01-01')).status,400);
});
