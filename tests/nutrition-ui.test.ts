import {test} from 'node:test';import assert from 'node:assert/strict';import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {NutritionOverview} from '../app/review/nutrition-overview';import {nutritionPeriod} from '../lib/nutrition-analysis';import {nutritionSubtotal,eatingRhythm} from '../lib/nutrition';import type {NutritionView} from '../lib/food-store';
test('nutrition overview distinguishes an empty date from zero intake, with no invented target or fiber',()=>{
 const date='2026-12-04',view:NutritionView={analysis:nutritionPeriod([],[],date,date),start:date,end:date,rhythm:eatingRhythm([],date,date),meals:[],subtotal:nutritionSubtotal([]),nutritionError:''};
 const html=renderToStaticMarkup(createElement(NutritionOverview,{view,period:true}));assert.match(html,/식사 0건/);assert.match(html,/식사 기록 없음/);assert.match(html,/기록이 없는 날짜는 평균에서 제외/);assert.match(html,/식이섬유는 저장된 섭취 스냅샷이 없어/);assert.doesNotMatch(html,/wellness-value|is-missing/);assert.doesNotMatch(html,/<progress|0kcal|목표 달성률/);
});
test('nutrition read failure is shown independently of available meal records',()=>{
 const date='2026-12-04',view:NutritionView={analysis:null,start:date,end:date,rhythm:eatingRhythm([],date,date),meals:[],subtotal:null,nutritionError:'샘플 영양 조회 오류'};
 const html=renderToStaticMarkup(createElement(NutritionOverview,{view}));assert.match(html,/role="alert"/);assert.match(html,/샘플 영양 조회 오류/);
});
