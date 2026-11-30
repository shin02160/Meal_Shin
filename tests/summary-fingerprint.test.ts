import assert from 'node:assert/strict';
import { test,type TestContext } from 'node:test';
import { collectPeriod } from '../lib/analysis-input';
import { inputSignature,saveProgress,syncGoalEvaluation } from '../lib/goal-progress';
import { selectConfirmedEvaluation } from '../lib/goal-evaluation-policy';
import { notionDay } from '../lib/date';
import { mealsFor,type Page } from '../lib/notion';
import { collectExpandedFingerprint,expandedFingerprint } from '../lib/period-fingerprint';
import { periodFor } from '../lib/period';
import { publicGoals,readPeriod } from '../lib/period-reviews';
import { getGoal,updateReport } from '../lib/report-storage';
import type { Progress } from '../lib/progress-contracts';
import type { Draft } from '../lib/report-contracts';
import { hydrationGoalId } from '../lib/water-config';

const id=(n:number)=>'11111111-1111-1111-1111-'+String(n).padStart(12,'0');
const rich=(s:string)=>({rich_text:[{plain_text:s}]});
const period=periodFor('weekly','2026-W48');
type Row=Page & {parent:{data_source_id:string};archived?:boolean};
type Filter={and?:Filter[];or?:Filter[];property?:string;relation?:{contains:string};checkbox?:{equals:boolean};select?:{equals:string};rich_text?:{equals:string};date?:Record<string,string>};
function fixture(t:TestContext) {
  const env={...process.env},fetch=global.fetch;
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-30T12:00:00Z')});
  Object.assign(process.env,{NOTION_TOKEN:'fixture',NOTION_IMPROVEMENT_TRACKER_DATA_SOURCE_ID:'goals',NOTION_GOAL_PROGRESS_DATA_SOURCE_ID:'progress',
    NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily',NOTION_WATER_LOG_DATA_SOURCE_ID:'water',NOTION_PERIOD_REVIEW_DATA_SOURCE_ID:'reports',
    AUTH_STORE_URL:'https://redis.test',AUTH_STORE_TOKEN:'fixture'});
  t.after(()=>{process.env=env;global.fetch=fetch;});
  const row=(n:number,source:string,properties:Page['properties']):Row=>({id:id(n),last_edited_time:'2026-11-30T00:00:00Z',parent:{data_source_id:source},properties});
  const goal=row(1,'goals',{'개선 목표':{title:[{plain_text:'격리 샘플 목표'}]},'목표 ID':rich('SAMPLE-1'),'목표 상태':{select:{name:'진행중'}},'실천 기준':rich('시간을 기록합니다.'),'강사 확정 여부':{checkbox:false},'최근 평가':rich(''),'관련 리포트':{relation:[]}});
  const meal=row(2,'meals',{'기록명':{title:[{plain_text:'격리 샘플 식사'}]},'식사 시작':{date:{start:'2026-11-29T12:00:00+09:00'}},'식사 종료':{date:{start:'2026-11-29T12:20:00+09:00'}},'식사 구분':{select:{name:'점심'}},'공유 여부':{checkbox:true},'음식 내용':rich('두부'),'식단 사진':{files:[{type:'file',file:{url:'https://prod-files-secure.s3.us-west-2.amazonaws.com/stable-file/photo.jpg?signature=old'}}]}});
  const progress=row(3,'progress',{'개선 목표':{relation:[{id:goal.id}]},'평가 날짜':{date:{start:'2026-11-29'}},'달성 상태':{select:{name:'달성'}},'사용자 확인':{checkbox:false},'강사 확정':{checkbox:false},'평가 출처':{select:{name:'사용자 입력'}},'관련 식단':{relation:[{id:meal.id}]},'평가 기준 버전':rich('legacy-v1'),'사용자 메모':rich('개인 원문'),'강사 의견':rich('의견 원문')});
  const water=row(4,'water',{'섭취 일시':{date:{start:'2026-11-29T09:00:00+09:00'}},'음료 종류':{select:{name:'물'}},'섭취량(mL)':{number:180},'기록 정확도':{select:{name:'추정값'}},'목표 집계 여부':{checkbox:true},'관련 식단':{relation:[]},'메모':rich('PRIVATE-WATER-MEMO')});
  const daily=row(5,'daily',{'리뷰 날짜':{date:{start:'2026-11-29'}},'리뷰 상태':{select:{name:'완료'}},'강사 총평':rich('원문 의견')});
  const rows:Record<string,Row[]>={goals:[goal],meals:[meal],progress:[progress],water:[water],daily:[daily],reports:[]};
  const writes:{id:string;properties:Page['properties']}[]=[],store=new Map<string,string>();
  const state={failGoalWrite:false,failGoalReadback:false,failWater:false};
  let pendingReadback=false;
  const matches=(row:Row,f?:Filter):boolean=>{
    if(!f)return true;if(f.and)return f.and.every(x=>matches(row,x));if(f.or)return f.or.some(x=>matches(row,x));
    const p=row.properties[f.property??''];
    if(f.relation)return !!p?.relation?.some(x=>x.id===f.relation!.contains);
    if(f.checkbox)return p?.checkbox===f.checkbox.equals;
    if(f.select)return p?.select?.name===f.select.equals;
    if(f.rich_text)return p?.rich_text?.map(x=>x.plain_text).join('')===f.rich_text.equals;
    if(f.date){const v=p?.date?.start??'';return !!v&&Object.entries(f.date).every(([op,x])=>op==='before'?Date.parse(v)<Date.parse(x):op==='on_or_after'?Date.parse(v)>=Date.parse(x):notionDay(v)===x);}
    return true;
  };
  global.fetch=async(input,init)=>{
    const url=new URL(String(input)),body=JSON.parse(String(init?.body??'{}'));
    if(url.hostname==='redis.test'){
      const [command,key,value,option,arg]=body;let result:unknown;
      if(command==='SET'){result=option==='NX'&&store.has(key)?null:'OK';if(result)store.set(key,value);}
      else if(command==='EVAL'){result=Number(store.get(option)===arg);if(result&&!key.includes('PEXPIRE'))store.delete(option);}
      else throw Error('Unexpected Redis command');
      return Response.json({result});
    }
    const query=url.pathname.match(/^\/v1\/data_sources\/([^/]+)\/query$/);
    if(query){if(state.failWater&&query[1]==='water')return Response.json({}, {status:503});return Response.json({results:(rows[query[1]]??[]).filter(r=>matches(r,body.filter)),next_cursor:null,has_more:false});}
    const page=Object.values(rows).flat().find(r=>url.pathname==='/v1/pages/'+r.id);
    if(!page)return Response.json({}, {status:404});
    if(init?.method==='PATCH'){
      if(page.id===goal.id&&state.failGoalWrite)return Response.json({}, {status:503});
      const properties=Object.fromEntries(Object.entries(body.properties).map(([k,v])=>{const p=v as {rich_text?:{text:{content:string}}[]};return [k,p.rich_text?rich(p.rich_text.map(x=>x.text.content).join('')):v];})) as Page['properties'];
      writes.push({id:page.id,properties});Object.assign(page.properties,properties);
      if(page.id===goal.id && state.failGoalReadback) pendingReadback=true;
    } else if(pendingReadback && page.id===goal.id){pendingReadback=false;return Response.json({}, {status:503});}
    return Response.json(page);
  };
  async function addReport() {
    const input=await collectPeriod(period),expanded=await collectExpandedFingerprint(period,input);
    const draft:Draft={summary:{text:'격리 샘플 분석',evidence:[meal.id]},observations:[],strengths:[],interpretations:[],improvements:[],goalAssessments:[],proposedGoals:[],limitations:[]};
    const report=row(6,'reports',{'기간 키':rich(period.key),'분석 단위':{select:{name:'주간'}},'분석 버전':{number:1},'분석 상태':{select:{name:'AI 초안'}},'생성 일시':{date:{start:'2026-11-30T00:00:00Z'}},'데이터 지문':rich(expanded.fingerprint),'AI 분석 초안':rich(JSON.stringify(draft)),'분석 근거':rich(JSON.stringify({revision:'r1',sources:input.refs,stats:input.stats,weeklyRefs:[],actor:'anonymous',fingerprintScope:expanded.scope}))});
    rows.reports.push(report);return report;
  }
  return {goal,meal,progress,water,daily,rows,writes,state,addReport};
}

test('B-06: unconfirmed AI drafts and instructor opinion alone never synchronize',async t=>{
  const f=fixture(t);f.progress.properties['평가 출처']={select:{name:'AI 초안'}};
  const before=JSON.stringify(f.rows);assert.equal((await syncGoalEvaluation(f.goal.id)).state,'ineligible');assert.equal(JSON.stringify(f.rows),before);assert.equal(f.writes.length,0);
});
test('B-06: explicit user confirmation appends provenance and evaluation day; repeated sync is idempotent',async t=>{
  const f=fixture(t),before=structuredClone(f.progress.properties);
  const result=await saveProgress(f.goal.id,{day:'2026-11-29',action:'confirm',expectedRevision:f.progress.last_edited_time});
  assert.ok('summarySync' in result);
  assert.equal(result.summarySync?.state,'synced');const goal=await getGoal(f.goal.id);
  assert.equal(goal.evaluatedAt,'2026-11-29');assert.match(goal.evaluation,/사용자 확인 \(사용자 입력\)/);assert.equal(goal.approved,false);
  assert.equal(goal.history[0].sync?.progressId,f.progress.id);assert.equal(goal.history[0].sync?.source,'사용자 입력');
  const summaryWrite=f.writes.find(w=>w.id===goal.id)!;assert.deepEqual(Object.keys(summaryWrite.properties).sort(),['최근 평가','최종 평가일']);
  assert.equal(f.progress.properties['사용자 메모'].rich_text?.[0].plain_text,before['사용자 메모'].rich_text?.[0].plain_text);
  const count=f.writes.length;assert.equal((await syncGoalEvaluation(goal.id)).state,'unchanged');assert.equal(f.writes.length,count);
  const meta=JSON.parse(f.progress.properties['평가 기준 버전'].rich_text![0].plain_text);assert.equal(meta.history.length,1);assert.equal(meta.history[0].confirmed,false);
});
test('B-06: latest evaluation day wins; instructor confirmation retains its separate meaning',async t=>{
  const f=fixture(t);f.progress.properties['강사 확정']={checkbox:true};f.progress.properties['평가 출처']={select:{name:'강사 평가'}};
  const original=JSON.stringify(f.progress);assert.equal((await syncGoalEvaluation(f.goal.id)).state,'synced');
  const goal=await getGoal(f.goal.id);assert.match(goal.evaluation,/강사 확정 \(강사 평가\)/);assert.equal(JSON.stringify(f.progress),original);assert.equal(goal.approved,false);
  const base={id:'a',goalId:'g',day:'2026-11-29',revision:'r',status:'달성',mealIds:[],memo:'',evidence:'',opinion:'',source:'사용자 입력',confirmed:true,historyCount:0} as Progress;
  assert.equal(selectConfirmedEvaluation([{...base,instructorConfirmed:true},{...base,id:'b',day:'2026-11-30'}],'2026-11-30')?.id,'b');
  assert.equal(selectConfirmedEvaluation([base,{...base,id:'teacher',instructorConfirmed:true}],'2026-11-30')?.id,'teacher');
});
test('B-06: legacy/manual summaries, dates, corrupt history and duplicate relations are protected',async t=>{
  const f=fixture(t);f.progress.properties['사용자 확인']={checkbox:true};
  for(const value of ['수동 평가 원문','[broken']){f.goal.properties['최근 평가']=rich(value);const before=JSON.stringify(f.goal);assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');assert.equal(JSON.stringify(f.goal),before);}
  f.goal.properties['최근 평가']=rich('');f.goal.properties['최종 평가일']={date:{start:'2026-11-20'}};assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');
  delete f.goal.properties['최종 평가일'];f.rows.progress.push({...f.progress,id:id(20)});assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');assert.equal(f.writes.length,0);
});
test('B-06: automatic summaries append history, preserve unknown event keys and ignore draft-only changes',async t=>{
  const f=fixture(t);f.progress.properties['사용자 확인']={checkbox:true};await syncGoalEvaluation(f.goal.id);
  const events=JSON.parse(f.goal.properties['최근 평가'].rich_text![0].plain_text);events[0].customLegacy={keep:'exact'};f.goal.properties['최근 평가']=rich(JSON.stringify(events));
  f.progress.last_edited_time='2026-11-30T01:00:00Z';f.progress.properties['달성 상태']={select:{name:'부분달성'}};
  await syncGoalEvaluation(f.goal.id);const goal=await getGoal(f.goal.id);assert.equal(goal.history.length,2);assert.deepEqual(goal.history[0],events[0]);
  const before=JSON.stringify(f.goal);f.progress.properties['사용자 확인']={checkbox:false};assert.equal((await syncGoalEvaluation(f.goal.id)).state,'ineligible');assert.equal(JSON.stringify(f.goal),before);
});
test('B-06: hidden sources, changed criteria and restarted evaluations hide derived summaries without writes',async t=>{
  const f=fixture(t);f.progress.properties['사용자 확인']={checkbox:true};await syncGoalEvaluation(f.goal.id);
  const before=JSON.stringify(f.rows),count=f.writes.length;assert.match((await publicGoals())[0].evaluation,/달성/);
  f.meal.properties['공유 여부']={checkbox:false};let goal=(await publicGoals())[0];assert.equal(goal.evaluation,'');assert.equal(goal.evaluatedAt,'');assert.equal(goal.history.length,0);
  f.meal.properties['공유 여부']={checkbox:true};f.progress.properties['사용자 확인']={checkbox:false};goal=(await publicGoals())[0];assert.equal(goal.evaluation,'');
  f.progress.properties['사용자 확인']={checkbox:true};assert.equal(f.writes.length,count);assert.equal(JSON.stringify(f.rows),before);
  const meals=await mealsFor('2026-11-29');f.progress.properties['평가 기준 버전']=rich(JSON.stringify({criterion:'v2',revision:'new',criterionSnapshot:'과거 기준',input:inputSignature(meals,'과거 기준'),deleted:false,history:[]}));
  assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');
});
test('B-06: failed summary save preserves confirmed progress and explicit retry does not confirm again',async t=>{
  const f=fixture(t);f.state.failGoalWrite=true;
  const result=await saveProgress(f.goal.id,{day:'2026-11-29',action:'confirm',expectedRevision:f.progress.last_edited_time});assert.ok('summarySync' in result && 'record' in result);assert.equal(result.summarySync?.state,'pending');
  assert.equal(f.progress.properties['사용자 확인'].checkbox,true);const before=JSON.stringify(f.progress);
  f.state.failGoalWrite=false;const retry=await saveProgress(f.goal.id,{day:'2026-11-29',action:'sync',expectedRevision:result.record?.revision});
  assert.ok('summarySync' in retry);
  assert.equal(retry.summarySync?.state,'synced');assert.equal(JSON.stringify(f.progress),before);
});
test('B-06: concurrent summary requests serialize and post-write verification failures remain failures',async t=>{
  const f=fixture(t);f.progress.properties['사용자 확인']={checkbox:true};
  const results=await Promise.allSettled([syncGoalEvaluation(f.goal.id),syncGoalEvaluation(f.goal.id)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.writes.length,1);
  f.progress.last_edited_time='new-revision';f.state.failGoalReadback=true;await assert.rejects(syncGoalEvaluation(f.goal.id));assert.equal(f.writes.length,2);
});
test('B-06: pre-application/future evaluations and manual edits to synchronized text or date never auto-replace',async t=>{
  const f=fixture(t);f.progress.properties['사용자 확인']={checkbox:true};
  f.goal.id=hydrationGoalId;f.progress.properties['개선 목표']={relation:[{id:hydrationGoalId}]};f.progress.properties['평가 날짜']={date:{start:'2026-11-28'}};
  assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');
  f.progress.properties['평가 날짜']={date:{start:'2026-12-01'}};assert.equal((await syncGoalEvaluation(f.goal.id)).state,'ineligible');
  f.progress.properties['평가 날짜']={date:{start:'2026-11-29'}};await syncGoalEvaluation(f.goal.id);
  const events=JSON.parse(f.goal.properties['최근 평가'].rich_text![0].plain_text);events[0].evaluation='수동으로 수정한 요약';f.goal.properties['최근 평가']=rich(JSON.stringify(events));
  const before=JSON.stringify(f.goal);assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');assert.equal(JSON.stringify(f.goal),before);
  f.goal.properties['최종 평가일']={date:{start:'2026-11-20'}};assert.equal((await syncGoalEvaluation(f.goal.id)).state,'protected');
});
test('B-05: expanded hashes ignore query order, timestamps, signed URL expiry and evaluation-summary edits',async t=>{
  const f=fixture(t),input=await collectPeriod(period),before=await collectExpandedFingerprint(period,input);
  f.meal.last_edited_time='2026-11-30T05:00:00Z';f.daily.last_edited_time='2026-11-30T05:00:00Z';f.water.last_edited_time='new-time';
  f.meal.properties['식단 사진'].files![0].file!.url='https://prod-files-secure.s3.us-west-2.amazonaws.com/stable-file/photo.jpg?signature=new';
  f.goal.properties['최근 평가']=rich('수동 요약 변경');const after=await collectExpandedFingerprint(period,await collectPeriod(period));assert.equal(after.fingerprint,before.fingerprint);
  const goal=await getGoal(f.goal.id),many={...input,meals:[...input.meals,{...input.meals[0],id:'second'}],daily:[...input.daily,{...input.daily[0],id:'second-review'}],photos:[...input.photos,{...input.photos[0],id:'second'}]};
  const goals=[goal,{...goal,id:'second-goal'}];assert.equal(expandedFingerprint(period,many,[],goals),expandedFingerprint(period,{...many,meals:[...many.meals].reverse(),daily:[...many.daily].reverse(),photos:[...many.photos].reverse()},[],[...goals].reverse()));
  assert.match(before.fingerprint,/^period-v2:[a-f0-9]{64}$/);
});
test('B-05: normalized timestamps match; original notes are excluded and report dependency contents are included',async t=>{
  const f=fixture(t);await f.addReport();const view=await readPeriod(period),dependency=view.current!,input=await collectPeriod(period),goal=await getGoal(f.goal.id);
  const hash=expandedFingerprint(period,input,[],[goal],[dependency]);
  const equivalent={...input,meals:input.meals.map(meal=>({...meal,start:new Date(meal.start).toISOString(),end:meal.end?new Date(meal.end).toISOString():null}))};
  assert.equal(expandedFingerprint(period,equivalent,[],[goal],[dependency]),hash);
  assert.notEqual(expandedFingerprint(period,input,[],[goal],[{...dependency,feedback:'변경된 참고 보고서 총평'}]),hash);
  f.meal.properties['식사 메모']=rich('PRIVATE-MEAL-NOTE');const after=await collectPeriod(period);assert.equal(expandedFingerprint(period,after,[],[goal],[dependency]),hash);
});
test('B-05: actual meal, photo, daily feedback, water and criterion changes request review without changing reports',async t=>{
  const f=fixture(t),report=await f.addReport(),original=JSON.stringify(report);assert.equal((await readPeriod(period)).validation,'matched');
  const mutations:[Row,string,Page['properties'][string]][]=[[f.meal,'음식 내용',rich('계란')],[f.meal,'식단 사진',{files:[]}],[f.daily,'강사 총평',rich('변경 의견')],[f.water,'섭취량(mL)',{number:350}],[f.goal,'실천 기준',rich('새 기준')]];
  for(const [row,key,next] of mutations){
    const prior=row.properties[key];row.properties[key]=next;const view=await readPeriod(period);assert.equal(view.validation,'changed',key);assert.equal(view.needsReview,true);row.properties[key]=prior;
  }
  assert.equal(JSON.stringify(report),original);assert.equal(f.writes.length,0);
});
test('B-05: new hash metadata survives report review/confirmation and legacy hashes remain unchanged',async t=>{
  const f=fixture(t),report=await f.addReport(),view=await readPeriod(period),hash=view.current!.fingerprint;
  const saved=await updateReport(view.current!,'수동 확인 총평',true);assert.equal(saved.fingerprint,hash);assert.deepEqual(saved.fingerprintScope,view.current!.fingerprintScope);
  report.properties['데이터 지문']=rich((await collectPeriod(period)).fingerprint);assert.equal((await readPeriod(period)).validation,'matched');
  report.properties['데이터 지문']=rich('');const before=JSON.stringify(report);assert.equal((await readPeriod(period)).validation,'unverified');assert.equal((await readPeriod(period)).needsReview,false);assert.equal(JSON.stringify(report),before);
});
test('B-05: inaccessible water and partial/API failure cannot become a confirmed content-change warning',async t=>{
  const f=fixture(t);await f.addReport();f.state.failWater=true;
  await assert.rejects(readPeriod(period));f.state.failWater=false;
  f.water.properties['관련 식단']={relation:[{id:id(999)}]};const view=await readPeriod(period);assert.equal(view.validation,'unavailable');assert.equal(view.needsReview,false);assert.equal(view.analysis,null);assert.equal(f.writes.length,0);
});
