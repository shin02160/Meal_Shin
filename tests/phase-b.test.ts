import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notionDay } from '../lib/date';
import { completedWeek,periodFor,periodKey } from '../lib/period';
import { mealIndicators } from '../lib/meal-indicators';
import { publicGoals } from '../lib/period-reviews';
import { readProgress,saveProgress } from '../lib/goal-progress';
import { queryNotion,type Page } from '../lib/notion';
import { verifyReportWrite } from '../lib/report-storage';
const gid='11111111-1111-1111-1111-000000000001';
const pid='11111111-1111-1111-1111-000000000002';
const rich=(s:string)=>({rich_text:[{plain_text:s}]});
const range=periodFor('weekly','2026-W48');
function meal(i:number,minutes:number|null,category='점심',title='샘플 식사') {
 return {id:String(i),date:range.start,category,title,foods:'두부, 사과, 쿠키',start:range.start+'T12:00:00+09:00',end:minutes===null?null:new Date(Date.parse(range.start+'T12:00:00+09:00')+minutes*60000).toISOString()};
}
test('QA-07/08: KST half-open boundary, ISO year, dates, last completed week',()=>{
 assert.deepEqual(['2026-11-22T14:59Z','2026-11-22T15:00Z','2026-11-29T14:59Z','2026-11-29T15:00Z'].map(notionDay),['2026-11-22','2026-11-23','2026-11-29','2026-11-30']);
 assert.equal(periodKey('weekly',notionDay('2026-12-31T15:00Z')),'2026-W53');
 assert.equal(periodKey('monthly',notionDay('2026-11-30T15:00Z')),'2026-12');
 assert.equal(notionDay('2026-11-30'),'2026-11-30');
 assert.equal(completedWeek('2026-11-30').key,'2026-W48');
});
test('QA-09/10: 27 sample records, 20 main, six other, explicit skipped, speed exclusions',()=>{
 const rows=[...Array.from({length:20},(_,i)=>meal(i,i<6?14:15)),...Array.from({length:6},(_,i)=>meal(20+i,1,'간식')),meal(27,null,'저녁','미섭취')];
 const result=mealIndicators(rows,range);
 assert.deepEqual(result.counts,{main:20,other:6,skipped:1});
 assert.equal(result.speed.fast,6);assert.equal(result.speed.valid,20);assert.equal(result.speed.rate,30);
 const edge=mealIndicators([meal(1,14),meal(2,15),meal(3,16),meal(4,null),meal(5,180,'저녁','코스 식사'),meal(6,-1)],range);
 assert.equal(edge.speed.fast,1);assert.equal(edge.speed.valid,3);assert.equal(edge.exclusions.length,3);
});
test('QA-01~06/14/20: six goals, diagnostic IDs, legacy relation, corrupt history and instructor protection; no writes',async t=>{
 const env={...process.env};const fetch=global.fetch;
 Object.assign(process.env,{NOTION_TOKEN:'fake',NOTION_IMPROVEMENT_TRACKER_DATA_SOURCE_ID:'goals',NOTION_GOAL_PROGRESS_DATA_SOURCE_ID:'progress',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'fake'});
 t.after(()=>{process.env=env;global.fetch=fetch;});
 const goals:Page[]=Array.from({length:6},(_,i)=>({id:i?gid.slice(0,-1)+String(i+1):gid,properties:{'목표 ID':rich(i===0?'':i<3?'DUP':'GOAL-'+i),'개선 목표':{title:[{plain_text:'샘플 목표 '+i}]},'목표 상태':{select:{name:'진행중'}},'목표 유형':{select:{name:i?'식사 시간':'레거시 유형'}}}}));
 const record:Page={id:pid,properties:{'개선 목표':{relation:[{id:gid}]},'평가 날짜':{date:{start:range.start}},'평가 기준 버전':rich('legacy-v1'),'달성 상태':{select:{name:'달성'}},'평가 출처':{select:{name:'사용자 입력'}},'강사 확정':{checkbox:false}}};
 let writes=0;
 global.fetch=async(input,options)=>{
  const url=new URL(String(input));
  if(url.hostname==='redis.test') return Response.json({result:1});
  if(options?.method && options.method!=='POST') {writes++;throw new Error('writes disabled');}
  if(url.pathname.includes('/query')) return Response.json({results:url.pathname.includes('/goals/')?goals:url.pathname.includes('/progress/')?[record]:[],next_cursor:null,has_more:false});
  writes++;throw new Error('writes disabled');
 };
 const list=await publicGoals();assert.equal(list.length,6);assert.equal(list[0].key,'');assert.ok(list[0].diagnostics?.length);assert.ok(list[1].diagnostics?.some(s=>s.includes('중복')));
 const before=JSON.stringify(record);
 const view=await readProgress(gid,range.start);assert.equal(view.record?.goalId,gid);assert.equal(view.record?.criterion,'legacy-v1');
 await assert.rejects(saveProgress(gid,{day:range.start,action:'draft'}));
 record.properties['평가 출처']={select:{name:'AI 초안'}};record.properties['강사 확정']={checkbox:true};
 await assert.rejects(saveProgress(gid,{day:range.start,action:'draft'}));
 await assert.rejects(saveProgress(gid,{day:range.start,action:'save',status:'미달성'}));
 record.properties['강사 확정']={checkbox:false};record.properties['평가 기준 버전']=rich('{broken history');
 const corrupt=JSON.stringify(record);
 assert.ok((await readProgress(gid,range.start)).record?.diagnostic);
 await assert.rejects(saveProgress(gid,{day:range.start,action:'save',status:'미달성'}));
 assert.equal(JSON.stringify(record),corrupt);assert.equal(writes,0);assert.ok(before.includes('legacy-v1'));
});
test('QA-13: failed readback remains verification pending',async t=>{
 const env={...process.env},fetch=global.fetch;t.after(()=>{process.env=env;global.fetch=fetch;});process.env.NOTION_TOKEN='fake';
 global.fetch=async()=>Response.json({}, {status:503});
 await assert.rejects(verifyReportWrite(pid,{},range,null),/재조회 검증 대기/);
});
test('QA-20: paginated fetch and partial/API failures never become empty success',async t=>{
 const fetch=global.fetch,env={...process.env};process.env.NOTION_TOKEN='fake';t.after(()=>{global.fetch=fetch;process.env=env;});
 let n=0;
 global.fetch=async()=>Response.json({results:[{id:String(++n),properties:{}}],has_more:n===1,next_cursor:n===1?'next':null});
 assert.equal((await queryNotion('sample',{},undefined)).length,2);
 global.fetch=async()=>Response.json({results:[],has_more:true,next_cursor:null});
 await assert.rejects(queryNotion('sample',{},undefined));
 global.fetch=async()=>Response.json({}, {status:403});await assert.rejects(queryNotion('sample',{},undefined));
});
