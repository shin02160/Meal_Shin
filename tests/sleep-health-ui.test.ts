import {test} from 'node:test';import assert from 'node:assert/strict';import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {SleepContent} from '../app/review/sleep-panel';import {SleepHealthPeriod,sleepDuration} from '../app/review/sleep-health';
import {normalizeSleep} from '../lib/sleep-health-normalize';import {sleepAutomaticProperties} from '../lib/sleep-health-properties';import {projectSleep,sleepSummary} from '../lib/wellness-phase3';import {sleepInput,healthNow} from './sleep-health-fixture';import {sleepDayLinks} from '../lib/sleep-health-links';
import type {Page} from '../lib/notion';
const read=(value:unknown):Page['properties']=>JSON.parse(JSON.stringify(value),(key,v)=>key==='rich_text'?v.map((p:{text:{content:string}})=>({plain_text:p.text.content})):v);
function data(){const row=normalizeSleep(sleepInput())!,p={id:'sample',properties:{...read(sleepAutomaticProperties(row,new Date(healthNow).toISOString())),'실제 수면(분)':{number:303},'수면 만족도':{number:4},'메모':{rich_text:[{plain_text:'샘플 사용자 메모'}]}}};return sleepSummary(projectSleep([p]),'2026-12-03','2026-12-03');}
test('SL UI complete measured290 vs manual303/score4/memo retain distinct labels and timeline text',()=>{
 const html=renderToStaticMarkup(createElement(SleepContent,{data:data()}));assert.match(html,/4시간 50분/);assert.match(html,/5시간 3분/);assert.match(html,/직접 입력/);assert.match(html,/샘플 사용자 메모/);assert.match(html,/4 \/ 5/);assert.match(html,/Apple Watch/);assert.match(html,/92.1%/);assert.match(html,/수면 단계 구간 선택/);assert.doesNotMatch(html,/type="password"/);
});
test('SL UI partial observation is primary without changing confirmed actual/score; rounded minutes and null',()=>{
 const d=data();d.rows[0].measured!.syncState='partial';d.rows[0].actual=null;d.rows[0].effective={actual:null,source:'직접 입력'};const html=renderToStaticMarkup(createElement(SleepContent,{data:d}));assert.match(html,/부분 측정/);assert.match(html,/Apple 건강 · 관측 수면 · 부분 측정/);assert.match(html,/관측 소계/);assert.equal(sleepDuration(60.9),'1시간 1분');assert.equal(sleepDuration(null),'미측정');
});
test('SL UI period coverage and target rate use separate denominators, proposed target label',()=>{
 const d=data();const html=renderToStaticMarkup(createElement(SleepHealthPeriod,{data:d.health}));assert.match(html,/기록률/);assert.match(html,/제안 목표/);assert.match(html,/기록률과 별개/);assert.match(html,/미기록은|취침~기상/);assert.match(html,/3일 이상/);
});
test('SL day-link: previous local date, spread-all-day caffeine has no guessed last time, no fake exercise',()=>{
 const d=data(),links=sleepDayLinks(d.rows,[{id:'c',at:'2026-12-02T10:00:00+09:00',day:'2026-12-02',name:'샘플 하루 종일 커피',kind:'커피',amount:300,foodId:null,caffeine:80,accuracy:'확인값',basis:'샘플 제품',issues:[]}],[],[],[],[]);assert.equal(links[0].previousDay,'2026-12-02');assert.equal(links[0].caffeine.knownTotal,80);assert.equal(links[0].caffeine.lastRecordedAt,null);assert.equal(links[0].water.knownTotal,null);assert.equal(links[0].exercise.performedCount,null);
});


test('V1.1 daily and period UI distinguish collection path from unidentified device',()=>{
 const d=data();const m=d.rows[0].measured!;m.deviceVerification='unverified';m.source='Apple 건강';m.syncState='partial';const daily=renderToStaticMarkup(createElement(SleepContent,{data:d}));assert.match(daily,/수집 경로: Apple 건강/);assert.match(daily,/측정 기기 미확인/);
 const period=sleepSummary(d.rows,'2026-12-03','2026-12-03');const html=renderToStaticMarkup(createElement(SleepHealthPeriod,{data:period.health}));assert.match(html,/기기 미확인 1일/);assert.match(html,/검증 대기/);
});


test('persisted pending row renders unverified labels after database projection and stays out of period totals',()=>{
 const input=sleepInput();input.samples=input.samples.map(s=>({...s,sourceKind:'unknown'}));const m=normalizeSleep(input)!;
 const rows=projectSleep([{id:'sample-pending-roundtrip',properties:read(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}]);const d=sleepSummary(rows,'2026-12-03','2026-12-03');
 const daily=renderToStaticMarkup(createElement(SleepContent,{data:d}));assert.match(daily,/측정 기기 미확인/);assert.match(daily,/검증 대기/);assert.match(daily,/관측 소계/);assert.match(daily,/Apple 건강 · 관측 수면 · 부분 측정/);
 assert.equal(d.health.average,null);assert.equal(d.health.stageRatios,null);assert.equal(d.health.unverifiedDays,1);
});


test('pending Health values appear in observed analysis while confirmed average remains missing',()=>{
 const input=sleepInput();input.samples=input.samples.filter(s=>s.stage!=='inBed').map(s=>({...s,sourceKind:'unknown'}));const m=normalizeSleep(input)!;
 const rows=projectSleep([{id:'synthetic-observed-ui',properties:read(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}]);const d=sleepSummary(rows,'2026-12-01','2026-12-07');
 const html=renderToStaticMarkup(createElement(SleepHealthPeriod,{data:d.health}));
 assert.match(html,/Apple 건강 관측 분석/);assert.match(html,/4시간 50분/);assert.match(html,/측정 1\/7일/);assert.match(html,/기기 미확인 1일/);assert.match(html,/inBed 기반 측정 0일/);assert.match(html,/완료 측정·직접 입력/);
 assert.equal(d.health.average,null);assert.equal(d.health.achievementRate,null);
});
