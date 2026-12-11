import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {authenticate} from '../lib/auth';
import {HealthState} from '../app/review/health-access';
import {MealSummaryMetrics} from '../app/review/meal-summary-card';
import {nutritionPeriod} from '../lib/nutrition-analysis';
import {eatingRhythm,nutritionSubtotal} from '../lib/nutrition';
import type {NutritionView} from '../lib/food-store';

test('공개 접속: 쿠키·비밀번호·Redis 없이 허용, legacy 별도 호스트 제한 유지',async t=>{
 const original=global.fetch;t.after(()=>{global.fetch=original;});let requests=0;global.fetch=async()=>{requests++;throw Error('Public reads must not access auth storage');};
 await authenticate(new Request('https://mealshin-nine.vercel.app/api/meals?date=2026-12-02'));
 await authenticate(new Request('https://mealshin-nine.vercel.app/api/wellness/daily-ai-review?date=2026-12-02',{headers:{cookie:'meal_note_session=stale'}}));
 assert.equal(requests,0);await assert.rejects(()=>authenticate(new Request('https://instructor.test/api/meals')),/전용 링크/);
});
test('권한 오류도 비밀번호 입력 대신 조회 오류로 표시',()=>{
 const html=renderToStaticMarkup(createElement(HealthState,{locked:true,error:'저장소 접근 권한을 확인해 주세요.',retry:()=>{}}));assert.match(html,/role="alert"/);assert.ok(!html.includes('type="password"'));assert.ok(!html.includes('<form'));assert.match(html,/다시 불러오기/);
});
test('하루 식사 요약: 리듬·영양 즉시 노출, 0과 미확인 구분·소계 의미 유지',()=>{
 const view:NutritionView={analysis:nutritionPeriod([],[],'2026-12-02','2026-12-02'),start:'2026-12-02',end:'2026-12-02',rhythm:eatingRhythm([{id:'m',title:'샘플',category:'아침',startAt:'2026-12-02T05:16:00+09:00',endAt:'2026-12-02T05:30:00+09:00',durationMinutes:14,displayDuration:'14분',foods:'',sharedNote:'',images:[]}],'2026-12-02','2026-12-02'),meals:[],subtotal:nutritionSubtotal([]),nutritionError:''};
 view.subtotal!['열량(kcal)']={value:0,known:1,missing:0,estimated:0};
 const html=renderToStaticMarkup(createElement(MealSummaryMetrics,{view}));for(const label of ['식사 리듬','영양 정보','평균 식사시간','14분','15분 이상 식사','열량(kcal)','소계'])assert.match(html,new RegExp(label.replaceAll('(','\\(').replaceAll(')','\\)')));assert.match(html,/<dd>0<\/dd>/);assert.doesNotMatch(html,/<dd>—/);assert.ok(!html.includes('<details'));
});
test('영양 조회 실패가 식사 리듬을 숨기지 않음',()=>{
 const view:NutritionView={analysis:null,start:'2026-12-02',end:'2026-12-02',rhythm:eatingRhythm([],'2026-12-02','2026-12-02'),meals:[],subtotal:null,nutritionError:'샘플 영양 조회 실패'};
 const html=renderToStaticMarkup(createElement(MealSummaryMetrics,{view}));assert.match(html,/식사 리듬/);assert.match(html,/샘플 영양 조회 실패/);assert.match(html,/role="alert"/);assert.match(html,/미기록/);
});
