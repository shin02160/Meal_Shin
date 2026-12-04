import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {sleepManagement,caffeineManagement} from '../lib/wellness-management';
import {caffeineSummary} from '../lib/wellness-phase2';
import {CaffeineManagement} from '../app/review/caffeine-management';
import {SleepContent} from '../app/review/sleep-panel';
import {normalizeSleep} from '../lib/sleep-health-normalize';
import {sleepAutomaticProperties} from '../lib/sleep-health-properties';
import {projectSleep,sleepSummary} from '../lib/wellness-phase3';
import {sleepInput,healthNow} from './sleep-health-fixture';
import type {CaffeineRecord} from '../lib/wellness-contracts';import type {Page} from '../lib/notion';
const drink=(value:number|null,extra:Partial<CaffeineRecord>={}):CaffeineRecord=>({id:'synthetic',at:'2026-12-03T08:00:00+09:00',day:'2026-12-03',kind:'커피',name:'샘플 커피',amount:200,foodId:null,caffeine:value,accuracy:'추정값',basis:'샘플 근거',issues:[],...extra});
const props=(value:unknown):Page['properties']=>JSON.parse(JSON.stringify(value),(key,v)=>key==='rich_text'?v.map((p:{text:{content:string}})=>({plain_text:p.text.content})):v);
function sleep(){const m=normalizeSleep(sleepInput())!;return projectSleep([{id:'synthetic',properties:props(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}])[0];}
test('management: caffeine uses daily average instead of period sum; unknown and measured zero remain distinct',()=>{
 const rows=[drink(200),drink(300,{id:'second',day:'2026-12-04',at:'2026-12-04T09:00:00+09:00'}),drink(null,{id:'unknown'})];const m=caffeineManagement(caffeineSummary(rows));assert.equal(m.average,250);assert.equal(m.percent,62.5);assert.equal(m.overDays,0);
 assert.equal(caffeineManagement(caffeineSummary([])).percent,null);assert.equal(caffeineManagement(caffeineSummary([drink(null)])).average,null);assert.equal(caffeineManagement(caffeineSummary([drink(0)])).percent,0);assert.equal(caffeineManagement(caffeineSummary([drink(450)])).percent,112.5);
});
test('management: spread drinks and date-only records never invent a last sip',()=>{
 for(const extra of [{name:'샘플 하루 종일 나눠 마심'},{at:'2026-12-03'}]){const m=caffeineManagement(caffeineSummary([drink(100,extra)]));assert.equal(m.lastAt,null);assert.equal(m.spread,true);}
});
test('management: caffeine cards show comparison and missing coverage with no safe-dose promise',()=>{
 const html=renderToStaticMarkup(createElement(CaffeineManagement,{data:caffeineSummary([drink(265.9)])}));assert.match(html,/wellness-metric tone-caffeine/);assert.match(html,/66.5%/);assert.match(html,/권장 섭취 목표 아님/);assert.match(html,/FDA/);assert.doesNotMatch(html,/더 마셔도|안전합니다/);
});
test('management: longest sleep merges stages and breaks on awake or gap; pattern needs multiple days',()=>{
 const row=sleep(),m=sleepManagement(row,[row]);assert.equal(m.recordedDays,1);assert.equal(m.startSpread,null);assert.equal(m.delta,null);assert.equal(m.longest,180);
 const duplicate=sleepManagement(row,[row,{...row,id:'ambiguous'}]);assert.equal(duplicate.recordedDays,0);
 const gap=structuredClone(row);gap.measured!.timeline.segments[2].stage='gap';assert.ok(sleepManagement(gap,[gap]).longest!<=m.longest!);
});
test('management: selected sleep day hides removed manual cards and badges; previous days feed comparison only',()=>{
 const row=sleep(),previous={...structuredClone(row),id:'prior',day:'2026-12-02'};const data=sleepSummary([previous,row],'2026-12-01','2026-12-03');
 const html=renderToStaticMarkup(createElement(SleepContent,{data,date:'2026-12-03'}));assert.equal((html.match(/class="sleep-effective"/g)||[]).length,1);assert.match(html,/관측 각성/);assert.match(html,/가장 긴 연속 수면/);assert.match(html,/오늘 수면 살펴보기/);assert.doesNotMatch(html,/<h3>취침~기상<|<h3>실제 수면 · 직접 입력<|class="pill"/);assert.match(html,/수면 단계·측정 상세/);
});
