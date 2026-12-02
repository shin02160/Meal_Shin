import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {durationText} from '../lib/wellness-display';
import {feelingSummary,projectFeelings,caffeineSummary,projectCaffeine} from '../lib/wellness-phase2';
import {projectSleep,sleepSummary} from '../lib/wellness-phase3';
import {SleepContent,sleepClock} from '../app/review/sleep-panel';
import {MetricTrend} from '../app/review/wellness-ui';
import {DailyAIContent} from '../app/review/daily-ai-review';
import {dailyAIFingerprint,validateDailyAIResult,dailyAIReadState,type DailyAIInput} from '../lib/daily-ai-contract';
import {eatingRhythm} from '../lib/nutrition';
import type {Meal} from '../lib/contracts';
import type {Page} from '../lib/notion';
const meal=(id:string,category='아침',duration=14):Meal=>({id,title:'샘플',category,startAt:'2026-12-02T05:16:00+09:00',endAt:new Date(Date.parse('2026-12-02T05:16:00+09:00')+duration*60000).toISOString(),durationMinutes:duration,displayDuration:duration+'분',foods:'',sharedNote:'',images:[]});
const feeling=(id:string,props:Page['properties']={}):Page=>({id,properties:{'관련 식단':{relation:[{id:'m'}]},'원본 키':{rich_text:[{plain_text:'m'}]},...props}});
test('DQ-01: 컨디션은 유효 컨디션 선택만 응답이며 포만감/만족도/활동은 별도',()=>{
 const rows=projectFeelings([feeling('f',{'포만감':{select:{name:'배부름'}},'만족도':{number:5},'식후 활동 여부':{select:{name:'활동함'}}})],[meal('m')]);
 assert.equal(rows[0].issues.length,0);const s=feelingSummary(rows,1);assert.equal(s.responses,0);assert.equal(s.satisfaction,5);assert.equal(s.activityRate,1);
 rows[0].conditions=['알수없는 옵션'];assert.equal(feelingSummary(rows,1).responses,0);rows[0].conditions=['편안함'];assert.equal(feelingSummary(rows,1).responses,1);
});
test('DQ-02: 활동함/안함/미기록은 1/2 실천, 2/3 응답, 10분 평균',()=>{
 const row=projectFeelings([feeling('f',{'식후 활동 여부':{select:{name:'활동함'}},'식후 활동 시간(분)':{number:10}})],[meal('m')])[0];
 const s=feelingSummary([row,{...row,id:'n',activity:'활동 안 함',activityMinutes:null},{...row,id:'u',activity:'미기록',activityMinutes:null}],3);
 assert.equal(s.activityRate,.5);assert.equal(s.activityResponses,2);assert.equal(s.totalMeals,3);assert.equal(s.activityAverage,10);
});
test('AC-D12/P04: 기간 식사시간은 전체 식사 가중평균, 음료와 결식 제외',()=>{
 const rows=[meal('a','아침',12),meal('b','점심',17),meal('c','저녁',15),meal('coffee','간식',1),{...meal('skip'),title:'미섭취'}];
 const s=eatingRhythm(rows,'2026-12-02','2026-12-02');assert.equal(s.valid,3);assert.equal(s.average,44/3);assert.equal(s.fastRatio,1/3);
});
test('AC-R07/D03/D05: 310분 시각 KST, 실제 수면 null 및 전날 표기',()=>{
 const rows=projectSleep([{id:'s',properties:{'취침':{date:{start:'2026-12-01T15:00:00Z'}},'기상':{date:{start:'2026-12-01T20:10:00Z'}},'수면 만족도':{number:2}}}]);
 const s=sleepSummary(rows,'2026-12-02','2026-12-02');assert.equal(s.intervalAverage,310);assert.equal(durationText(s.intervalAverage),'5시간 10분');assert.equal(s.actualAverage,null);
 const html=renderToStaticMarkup(createElement(SleepContent,{data:s}));assert.match(html,/00:00/);assert.match(html,/05:10/);assert.match(html,/5시간 10분/);assert.match(html,/미기록/);assert.match(html,/2 \/ 5/);assert.ok(!html.includes('2026-12-02 수면 기록'));
 assert.equal(sleepClock('2026-12-01T23:30:00+09:00','2026-12-02'),'전날 23:30');assert.equal(durationText(null),'미기록');assert.equal(durationText(0),'0분');
});
test('AC-D05/P03: 비중복 수면 구간은 기상일별 합산 후 날짜 평균, 일부 실제 수면 누락 제외',()=>{
 const rows=projectSleep([{id:'a',properties:{'취침':{date:{start:'2026-12-02T00:00:00+09:00'}},'기상':{date:{start:'2026-12-02T02:00:00+09:00'}},'실제 수면(분)':{number:100}}},{id:'b',properties:{'취침':{date:{start:'2026-12-02T03:00:00+09:00'}},'기상':{date:{start:'2026-12-02T05:00:00+09:00'}}}},{id:'c',properties:{'취침':{date:{start:'2026-12-03T00:00:00+09:00'}},'기상':{date:{start:'2026-12-03T06:00:00+09:00'}},'실제 수면(분)':{number:300}}}]);
 const s=sleepSummary(rows,'2026-12-02','2026-12-03');assert.equal(s.intervalAverage,300);assert.equal(s.actualAverage,300);assert.equal(s.actualResponses,1);
});
test('AC-D09: 알려진 0은 평균 포함, 미확인/미기록은 평균 분모 제외, 마지막 카페인 시각 분리',()=>{
 const p=(id:string,at:string,n:number|null):Page=>({id,properties:{'기록명':{title:[{plain_text:'샘플 커피'}]},'섭취 일시':{date:{start:at}},'카페인(mg)':{number:n},'카페인 정확도':{select:{name:'확인값'}},'카페인 산정 근거':{rich_text:[{plain_text:'샘플 근거'}]}}});
 const c=caffeineSummary(projectCaffeine([p('a','2026-12-01T09:00:00+09:00',0),p('b','2026-12-02T08:00:00+09:00',100),p('c','2026-12-02T16:00:00+09:00',null)],new Set()));
 assert.equal(c.average,50);assert.equal(c.knownDays,2);assert.equal(c.unknown,1);assert.equal(c.lastCaffeineAt,'2026-12-02T08:00:00+09:00');assert.equal(c.lastAt,'2026-12-02T16:00:00+09:00');
});
test('AC-P03/X04: 추세 미기록은 gap, 0은 0이며 텍스트 대체와 기본 접힘',()=>{
 const html=renderToStaticMarkup(createElement(MetricTrend,{title:'샘플 추세',unit:'mg',rows:[{day:'2026-12-01',value:0},{day:'2026-12-02',value:null}]}));
 assert.match(html,/0mg/);assert.match(html,/미기록/);assert.match(html,/is-missing/);assert.match(html,/aria-expanded="false"/);
});
const input:DailyAIInput={date:'2026-12-02',version:'uiux-v1',complete:false,sourceIds:['a','b'],sources:[{id:'a',revision:'1'},{id:'b',revision:'1'}],metrics:{water:841,caffeine:null}};
const result={summary:'샘플 분석',strengths:['샘플 현황'],improvements:[],suggestions:['샘플 제안'],sourceIds:['a'],metrics:input.metrics};
test('AC-A01/03/04: AI 계약은 원본 근거·결정론 수치 검증, 빈 날 생성 거부',()=>{
 assert.equal(validateDailyAIResult(result,input),result);assert.throws(()=>dailyAIFingerprint({...input,sourceIds:[]}));assert.throws(()=>validateDailyAIResult({...result,sourceIds:['unrelated']},input));assert.throws(()=>validateDailyAIResult({...result,metrics:{water:999,caffeine:null}},input));assert.throws(()=>validateDailyAIResult({...result,suggestions:['1','2','3','4']},input));
});
test('AC-A02/06/07: 지문 정렬 안정성·중간/완료/stale, 성공본 보존 계약',()=>{
 const hash=dailyAIFingerprint(input);assert.equal(hash,dailyAIFingerprint({...input,sourceIds:['b','a'],sources:[...input.sources].reverse()}));
 assert.equal(dailyAIReadState(input,{fingerprint:hash,result}).status,'중간 분석');assert.equal(dailyAIReadState({...input,metrics:{water:842,caffeine:null}},{fingerprint:hash,result}).status,'재분석 필요');assert.equal(dailyAIReadState(input,null).status,'미생성');assert.equal(dailyAIReadState(input,{fingerprint:'old',result}).result,result);
});
test('AC-A08/09: DB 미연결 시 허위 본문·생성·자동 예약 제어 없음',()=>{
 const html=renderToStaticMarkup(createElement(DailyAIContent,{view:{date:'2026-12-02',status:'unavailable',result:null,notice:''}}));assert.match(html,/저장소 연결을 준비 중/);assert.ok(!html.includes('<button'));assert.ok(!html.includes('<textarea'));
});

test('AC-D01/D14: 실제 어댑터는 관계 기준 평가를 보존하고 커피를 주식사 분모에서 제외',async t=>{
 const {readFeelings,feelingFields}=await import('../lib/wellness-store');
 const original=global.fetch;t.after(()=>{global.fetch=original;});
 Object.assign(process.env,{NOTION_TOKEN:'fixture-only',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_MEAL_FEELING_DATA_SOURCE_ID:'feelings'});
 const rich=(plain_text:string)=>[{plain_text}];
 const m=(id:string,category:string,shared=true):Page=>({id,properties:{'공유 여부':{checkbox:shared},'식사 시작':{date:{start:'2026-12-02T05:16:00+09:00'}},'식사 구분':{select:{name:category}},'기록명':{title:rich('샘플')}}});
 global.fetch=async input=>{
 const url=new URL(String(input));
 if(url.pathname==='/v1/data_sources/feelings')return Response.json({properties:Object.fromEntries(Object.entries(feelingFields).map(([name,type])=>[name,{type,relation:{data_source_id:'meals'}}]))});
 if(url.pathname==='/v1/data_sources/meals/query')return Response.json({results:[m('m','아침'),m('coffee','간식'),m('private','점심',false)],next_cursor:null});
 if(url.pathname==='/v1/data_sources/feelings/query')return Response.json({results:[feeling('f',{'식후 컨디션':{multi_select:[{name:'편안함'}]},'식후 활동 여부':{select:{name:'활동함'}}})],next_cursor:null});
 throw Error('Unexpected '+url.pathname);
 };
 const data=await readFeelings('2026-12-02','2026-12-02');assert.equal(data.summary.totalMeals,1);assert.equal(data.summary.responses,1);assert.equal(data.summary.activityRate,1);assert.equal(data.summary.activityAverage,null);assert.equal(data.rows[0].issues.length,0);
});
