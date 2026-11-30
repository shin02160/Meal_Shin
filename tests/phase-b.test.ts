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
 assert.equal(JSON.stringify(record),corrupt);
 record.properties['개선 목표']={relation:[{id:gid},{id:pid}]};
 await assert.rejects(readProgress(gid,range.start),/목표 관계가 불명확/);
 await assert.rejects(saveProgress(gid,{day:range.start,action:'save',status:'달성'}));
 assert.equal(writes,0);assert.ok(before.includes('legacy-v1'));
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

test('QA-15: v2 fingerprint ignores query order, changes with content; legacy inputs remain readable',async()=>{
 const {inputSignature,matchesInput}=await import('../lib/goal-progress');
 const rows=[{id:'b',title:'sample',category:'점심',startAt:'2026-11-23T12:00:00Z',endAt:null,foods:'두부',durationMinutes:null,displayDuration:'',sharedNote:'',images:[]},{id:'a',title:'sample',category:'저녁',startAt:'2026-11-23T13:00:00Z',endAt:null,foods:'채소',durationMinutes:null,displayDuration:'',sharedNote:'',images:[]}];
 assert.equal(inputSignature(rows,'기준'),inputSignature([...rows].reverse(),'기준'));
 assert.notEqual(inputSignature(rows,'기준'),inputSignature([{...rows[0],foods:'계란'},rows[1]],'기준'));
 const legacy=JSON.stringify({criterion:'기준',meals:rows.map(({id,startAt,endAt,category,foods})=>({id,startAt,endAt,category,foods}))});
 assert.equal(matchesInput(legacy,[...rows].reverse(),'기준'),true);
 assert.equal(matchesInput(legacy,rows,'다른 기준'),false);
});

test('QA-16: status-only goal updates append history without changing final evaluation date',async t=>{
 const {updateGoal}=await import('../lib/report-storage');const env={...process.env},fetch=global.fetch;process.env.NOTION_TOKEN='fake';t.after(()=>{process.env=env;global.fetch=fetch;});
 let properties:Record<string,unknown>={};
 global.fetch=async(_input,options)=>{properties=JSON.parse(String(options?.body)).properties;return Response.json({id:gid,properties:{'목표 상태':{select:{name:'유지'}},'최근 평가':rich('[]'),'최종 평가일':{date:{start:'2026-11-20'}}}})};
 const goal={id:gid,key:'SAMPLE',title:'샘플',kind:'기타',criteria:'기준',source:'',status:'진행중',approved:false,reportId:'',proposedAt:'',revision:'r',evaluation:'원문',evaluatedAt:'2026-11-20',history:[]};
 const saved=await updateGoal(goal,{status:'유지',evaluation:'',reportId:'',approved:false,at:'2026-11-30',actor:'anonymous'});
 assert.equal('최종 평가일' in properties,false);assert.equal(saved.evaluatedAt,'2026-11-20');
});
test('QA-19: six daily instructor originals, missing day and duplicates distinguished',async t=>{
 const {collectPeriod}=await import('../lib/analysis-input');const env={...process.env},fetch=global.fetch;t.after(()=>{process.env=env;global.fetch=fetch;});Object.assign(process.env,{NOTION_TOKEN:'fake',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily'});
 const meals=Array.from({length:7},(_,i)=>({id:'m'+i,properties:{'식사 시작':{date:{start:'2026-11-'+(23+i)+'T12:00:00+09:00'}},'공유 여부':{checkbox:true}}}));
 const reviews=Array.from({length:6},(_,i)=>({id:'r'+i,properties:{'리뷰 날짜':{date:{start:'2026-11-'+(23+i)}},'강사 총평':rich('원문 '+i),'리뷰 상태':{select:{name:'완료'}}}}));
 global.fetch=async input=>Response.json({results:String(input).includes('/meals/')?meals:reviews,next_cursor:null});
 const snapshot=JSON.stringify(reviews);const input=await collectPeriod(range);assert.equal(input.daily.length,6);assert.deepEqual(input.stats.quality.missingReviewDays,['2026-11-29']);assert.equal(JSON.stringify(reviews),snapshot);
 reviews.push({...reviews[0],id:'duplicate'});assert.deepEqual((await collectPeriod(range)).stats.quality.duplicateReviewDays,['2026-11-23']);
});
