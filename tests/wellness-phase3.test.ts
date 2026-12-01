import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectSleep,sleepSummary,projectExercise,caffeineBeforeSleep,compareGroups,activityPatterns} from '../lib/wellness-phase3';
import {bodyFeedback} from '../lib/wellness-overview';
import {projectFeelings} from '../lib/wellness-phase2';
import type {Page} from '../lib/notion';
import type {CaffeineRecord} from '../lib/wellness-contracts';
const rich=(plain_text:string)=>[{plain_text}];
const sleep=(id:string,bed:string|null='2026-11-30T23:30:00+09:00',wake:string|null='2026-12-01T06:30:00+09:00',props:Page['properties']={}):Page=>({id,properties:{'취침':{date:bed?{start:bed}:null},'기상':{date:wake?{start:wake}:null},'원본 키':{rich_text:rich(id)},...props}});
test('P3-01/02: 자정 통과 구간 420분·기상일 KST·실제 수면 null/0 구분',()=>{
 const rows=projectSleep([sleep('a')]);assert.equal(rows[0].interval,420);assert.equal(rows[0].day,'2026-12-01');assert.equal(rows[0].actual,null);
 const summary=sleepSummary(rows,'2026-12-01','2026-12-01');assert.equal(summary.intervalAverage,420);assert.equal(summary.actualAverage,null);assert.equal(summary.missingDays,0);
 assert.equal(projectSleep([sleep('b',undefined,undefined,{'실제 수면(분)':{number:0}})])[0].actual,0);
});
test('P3-03/04/05: 불완전·날짜만·역전·겹침·중복키·낮잠의 통계 제외',()=>{
 const rows=projectSleep([sleep('no',undefined,null),sleep('date','2026-12-01','2026-12-01'),sleep('reverse','2026-12-01T08:00:00+09:00','2026-12-01T07:00:00+09:00'),sleep('nap','2026-12-01T13:00:00+09:00','2026-12-01T13:30:00+09:00',{'메모':{rich_text:rich('낮잠')}})]);
 assert.equal(sleepSummary(rows,'2026-12-01','2026-12-01').nightCount,0);assert.equal(sleepSummary(rows,'2026-12-01','2026-12-01').napCount,1);
 const overlapping=projectSleep([sleep('a'),sleep('b','2026-12-01T05:00:00+09:00','2026-12-01T08:00:00+09:00')]);assert.ok(overlapping.every(row=>row.overlap));assert.equal(sleepSummary(overlapping,'2026-12-01','2026-12-01').intervalAverage,null);
 assert.throws(()=>projectSleep([sleep('a'),sleep('b',undefined,undefined,{'원본 키':{rich_text:rich('a')}})]),/중복/);
 const invalid=projectSleep([sleep('x',undefined,undefined,{'실제 수면(분)':{number:500},'수면 만족도':{number:6},'중간 각성 횟수':{number:1.5}})])[0];assert.equal(invalid.issues.length,3);
});
test('P3-06/07: 운동 달력과 명시 일정만 연결하며 완료도 수행 증명으로 취급하지 않음',()=>{
 const event=(id:string,name:string,status:string,allDay=false):Page=>({id,properties:{Name:{title:rich(name)},Status:{select:{name:status}},Start:{date:{start:'2026-12-01T20:00:00+09:00'}},End:{date:{start:'2026-12-01T21:00:00+09:00'}},'All Day':{checkbox:allDay},'Source Calendar Name':{rich_text:rich('내캘린더')}}});
 const rows=projectExercise([event('a','필라테스','완료'),event('b','운동','예정'),event('c','운동','cancelled',true),event('d','저녁 약속','완료')],'2026-12-01','2026-12-01');
 assert.equal(rows.length,3);assert.ok(rows.every(row=>row.performed===false));assert.equal(rows[0].scheduledMinutes,60);assert.equal(rows[2].scheduledMinutes,null);
});
test('P3-08: 회차별 강사 원문과 운동 방향만 추출하고 정리일을 촬영일로 추정하지 않음',()=>{
 const result=bodyFeedback([{id:'h',type:'heading_2',text:'회차별 옆라인 피드백',children:[]},{id:'t',type:'table',text:'',children:[{id:'r',type:'table_row',text:'',cells:['**27회차**','샘플 강사 의견'],children:[]}]},{id:'h2',type:'heading_2',text:'앞으로의 운동 방향',children:[]},{id:'d',type:'numbered_list_item',text:'샘플 기존 강사 방향',children:[]}]);
 assert.equal(result.sessions[0].session,27);assert.equal(result.sessions[0].feedback[0].text,'샘플 강사 의견');assert.deepEqual(result.directions,['샘플 기존 강사 방향']);assert.equal('date' in result.sessions[0],false);
});
test('P3-09/10: 각 그룹 4건은 축적 중, 각각5건 이상만 관찰 평균과 원본 제공',()=>{
 const rows=Array.from({length:5},(_,i)=>({value:i,day:'2026-12-01',sourceIds:['source-'+i],estimated:i===0}));
 assert.equal(compareGroups('샘플',rows.slice(0,4),rows,1,'A','B').status,'기록 축적 중');assert.equal(compareGroups('샘플',rows.slice(0,4),rows,1,'A','B').averageA,null);
 const result=compareGroups('샘플',rows,rows,0,'A','B');assert.equal(result.status,'관찰');assert.equal(result.averageA,2);assert.equal(result.estimatedRatio,.2);assert.match(result.limitation,/인과관계/);
});
test('P3-11: 취침 전 실제24h 연결, 경계·날짜만 시각·취침 이후 음료 제외',()=>{
 const row=(id:string,at:string):CaffeineRecord=>({id,at,day:'2026-12-01',kind:'커피',amount:1,foodId:null,caffeine:10,accuracy:'확인값',basis:'샘플',issues:[]});
 const episodes=projectSleep([sleep('a',undefined,undefined,{'수면 만족도':{number:4}})]);
 const result=caffeineBeforeSleep([row('before','2026-11-29T23:29:59+09:00'),row('edge','2026-11-29T23:30:00+09:00'),row('next','2026-11-30T23:30:00+09:00'),row('date','2026-11-30')],episodes);
 assert.deepEqual(result[0].matchedIds,['edge']);assert.equal(result[0].total,10);
});
test('P3-12: 미기록 컨디션 제외·활동 그룹별 표본·평가와 활동 선후 해석 금지',()=>{
 const meals=Array.from({length:10},(_,i)=>({id:'m'+i,title:'샘플',category:'아침',startAt:'2026-12-01T05:00:00+09:00',endAt:'2026-12-01T05:20:00+09:00',durationMinutes:20,displayDuration:'20분',foods:'샘플',sharedNote:'',images:[]}));
 const pages=meals.map((meal,i)=>({id:'f'+i,properties:{'관련 식단':{relation:[{id:meal.id}]},'식후 활동 여부':{select:{name:i<5?'활동함':'활동 안 함'}},'만족도':{number:4},'식후 컨디션':{multi_select:[{name:i<5?'졸림':'편안함'}]}}}));
 const patterns=activityPatterns(projectFeelings(pages,meals));assert.ok(patterns.every(row=>row.status==='관찰'));assert.match(patterns[0].orderNotice,/선후/);
});

