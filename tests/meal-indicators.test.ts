import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mealIndicators, sugarEvidence } from '../lib/meal-indicators';
import { dashboardPeriods } from '../lib/goal-dashboard';
import { kstDate } from '../lib/period';

const range = {start:'2026-11-23',until:'2026-11-27'};
function meal(index:number,minutes:number|null,category='점심') {
  return {id:'sample-'+index,date:'2026-11-23',category,start:'2026-11-23T12:00:00+09:00',
    end:minutes===null ? null : new Date(Date.parse('2026-11-23T12:00:00+09:00')+minutes*60000).toISOString(),
    title:'샘플 식단',foods:'두부, 샐러드'};
}
test('only valid main meals are in speed denominator and exactly 15 minutes is not fast',()=>{
  const result=mealIndicators([meal(1,14),meal(2,15),meal(3,20),meal(4,null),meal(5,-1),meal(6,2,'간식')],range);
  assert.deepEqual(result.speed,{fast:1,valid:3,main:5,rate:33.3,recordingRate:60,invalid:2,target:25});
  assert.equal(result.days[1].records,0);
  assert.equal(result.sugar.candidateDays,1);
  assert.equal(result.sugar.unrecordedDays,3);
  assert.equal(result.sugar.provisional,true);
  assert.equal(mealIndicators([],range).speed.rate,null);
});
test('reference meal regression is 3/10 fast and 10/11 recorded',()=>{
  const meals=Array.from({length:10},(_,index)=>meal(index,index<3 ? 14 : 15+index));
  meals.push(meal(10,null));
  const {speed}=mealIndicators(meals,range);
  assert.equal(speed.rate,30);
  assert.equal(speed.recordingRate,90.9);
});
test('sugar separates known desserts, low sugar and excluded drinks without assuming a completed day',()=>{
  assert.deepEqual(sugarEvidence('저당 두유'),{confirmed:0,uncertain:1});
  assert.deepEqual(sugarEvidence('사과, 기본 아메리카노, 시럽 미첨가 라떼'),{confirmed:0,uncertain:0});
  assert.deepEqual(sugarEvidence('에그타르트, 롤케이크'),{confirmed:2,uncertain:0});
  assert.equal(sugarEvidence('제로콜라').confirmed,0);
  assert.equal(mealIndicators([meal(1,22,'저녁')],range).speed.fast,0);
});
test('historical periods stop at period end and KST Monday belongs to the new week',()=>{
  assert.equal(kstDate(Date.parse('2026-11-22T20:00:00Z')),'2026-11-23');
  assert.deepEqual(dashboardPeriods('week','2026-11-18','2026-11-26').selection,{start:'2026-11-16',until:'2026-11-23'});
  assert.deepEqual(dashboardPeriods('month','2026-10-12','2026-11-26').selection,{start:'2026-10-01',until:'2026-11-01'});
});
