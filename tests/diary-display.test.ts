import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { completedMealStats,diaryClock } from '../lib/diary-display';
import { MealDetail,mealHref,MealNotes } from '../app/review/meal-diary';
import { MealThumbnail } from '../app/review/meal-photo';
import type { Meal } from '../lib/contracts';

const meal=(changes:Partial<Meal>={}):Meal=>({
  id:'shared-meal',title:'샘플 식사',category:'점심',startAt:'2026-11-30T12:00:00+09:00',
  endAt:'2026-11-30T12:15:00+09:00',durationMinutes:15,displayDuration:'15분',
  foods:'입력된 음식 원문',sharedNote:'입력된 공유 메모',mealNote:'실제 섭취량 2/3 · 국물 미섭취',images:[],...changes,
});
test('diary averages only valid completed main meals without replacing missing times with zero',()=>{
  assert.deepEqual(completedMealStats([]),{count:0,average:null});
  assert.deepEqual(completedMealStats([meal({endAt:null}),meal({endAt:'invalid'}),
    meal({endAt:'2026-11-30T11:59:00+09:00'}),meal({category:'간식/음료'})]),{count:0,average:null});
  assert.deepEqual(completedMealStats([meal(),meal({endAt:'2026-11-30T12:25:00+09:00'})]),{count:2,average:20});
});
test('duration boundaries preserve 14m59s, 15m and 15m1s and actual midnight transitions',()=>{
  const records=['14:59','15:00','15:01'].map(time=>meal({endAt:'2026-11-30T12:'+time+'+09:00'}));
  assert.deepEqual(completedMealStats(records),{count:3,average:15});
  assert.deepEqual(completedMealStats([meal({startAt:'2026-11-30T23:55:00+09:00',endAt:'2026-12-01T00:10:00+09:00'})]),{count:1,average:15});
  assert.equal(diaryClock.format(new Date('2026-11-29T15:01:00Z')),'00:01');
});
test('meal detail keeps raw notes without fabricating nutritional values or consumption percentages',()=>{
  const html=renderToStaticMarkup(createElement(MealDetail,{meal:meal(),date:'2026-11-30',fromHome:true}));
  assert.match(html,/입력된 음식 원문/);assert.match(html,/실제 섭취량 2\/3 · 국물 미섭취/);
  assert.doesNotMatch(html,/kcal|칼로리|건강 점수|100%/);
  assert.match(html,/\/review\/home\?date=2026-11-30/);
});
test('meal notes remain collapsed and escape untrusted original text',()=>{
  const html=renderToStaticMarkup(createElement(MealNotes,{meal:meal({mealNote:'<script>bad</script>'})}));
  assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(html,/<details[^>]*\bopen/);
  assert.equal(renderToStaticMarkup(createElement(MealNotes,{meal:meal({sharedNote:'',mealNote:' '})})),'');
});
test('missing photos remain visible and direct links preserve the date and encode the meal ID',()=>{
  const html=renderToStaticMarkup(createElement(MealThumbnail,{meal:meal()}));
  assert.match(html,/사진 없는 기록/);
  assert.equal(mealHref(meal({id:'a&b'}),'2026-11-30',true),'/review?date=2026-11-30&meal=a%26b&from=home');
});
