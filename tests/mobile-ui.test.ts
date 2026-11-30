import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {timelineTitle,timelineCategory,fullDiaryDate} from '../lib/diary-display';
import {MealTimeline,MealDetail} from '../app/review/meal-diary';
import {DateBadge} from '../app/review/date-badge';
import type {Meal} from '../lib/contracts';
const meal:Meal={id:'qa',title:'2026-11-30 음료 · 샘플 커피',category:'간식',startAt:'2026-11-30T08:20:00+09:00',endAt:null,durationMinutes:null,displayDuration:'',foods:'샘플',sharedNote:'',images:[]};
test('display removes redundant date and matching category without mutating the meal',()=>{
 const original={...meal};assert.equal(timelineTitle(meal),'샘플 커피');assert.deepEqual(meal,original);
 assert.equal(timelineTitle({...meal,title:'2026-11-30 점심 · 샘플 도시락',category:'점심'}),'샘플 도시락');
 assert.equal(timelineTitle({...meal,title:'아침부터 생각난 커피'}),'아침부터 생각난 커피');
 assert.equal(timelineTitle({...meal,title:'2026-11-30 음료 · 점심 샌드위치'}),'점심 샌드위치');
 assert.equal(timelineTitle({...meal,title:'2026-11-30 저녁 · 기록',category:'점심'}),'저녁 · 기록');
 assert.equal(timelineTitle({...meal,title:'2026-11-30 간식 · '}),'식사 기록');
});
test('drink annotation requires an explicit title marker and preserves the source category',()=>{
 assert.equal(timelineCategory(meal),'간식 · 음료 기록');
 assert.equal(timelineCategory({...meal,title:'커피와 케이크'}),'간식');
 assert.equal(timelineCategory({...meal,category:'음료'}),'음료');
});
test('non-main meal has no missing end guidance while main meals retain it',()=>{
 const html=renderToStaticMarkup(createElement(MealTimeline,{meals:[meal],date:'2026-11-30'}));
 assert.doesNotMatch(html,/종료 시각 미입력/);assert.match(html,/간식 · 음료 기록/);assert.match(html,/>샘플 커피/);
 const detail=renderToStaticMarkup(createElement(MealDetail,{meal,date:'2026-11-30',fromHome:false}));assert.doesNotMatch(detail,/완료 시간 없음|미입력/);
 const main=renderToStaticMarkup(createElement(MealTimeline,{meals:[{...meal,category:'점심'}],date:'2026-11-30'}));assert.match(main,/종료 시각 미입력/);
 const completed=renderToStaticMarkup(createElement(MealTimeline,{meals:[{...meal,endAt:'2026-11-30T08:25:00+09:00',displayDuration:'5분'}],date:'2026-11-30'}));assert.match(completed,/08:25 종료 · 5분/);
});
test('date selector and reusable date badge format dates in KST',()=>{
 assert.equal(fullDiaryDate.format(new Date('2026-11-29T15:00:00Z')),'2026년 11월 30일 (월)');
 const html=renderToStaticMarkup(createElement(DateBadge,{date:'2026-11-30'}));assert.match(html,/>11월 30일<\/time>/);assert.match(html,/dateTime="2026-11-30"/);
});
