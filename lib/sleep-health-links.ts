import type {SleepEpisode,CaffeineRecord,ExerciseEvent,Feeling} from './wellness-contracts';
import type {WaterRecord} from './water-contracts';
import type {Meal} from './contracts';
import {countsForWaterGoal} from './water-summary';
import {shiftDate} from './date';
import {sleepLocalDay} from './sleep-health-normalize';
export function sleepDayLinks(sleep:SleepEpisode[],drinks:CaffeineRecord[],water:WaterRecord[],exercise:ExerciseEvent[],feelings:Feeling[],meals:Meal[]){
 const day=(at:string,zone:string)=>at.includes('T')&&Number.isFinite(Date.parse(at))?sleepLocalDay(Date.parse(at),zone):null;
 return sleep.filter(r=>!r.nap&&!r.overlap&&(r.sleepDate!=null||!!r.wake)).map(row=>{
  const zone=row.measured?.timeZone??'Asia/Seoul',previousDay=shiftDate(row.day,-1),priorDrinks=drinks.filter(r=>day(r.at,zone)===previousDay),known=priorDrinks.filter(r=>r.caffeine!==null),untimed=drinks.filter(r=>!r.at.includes('T')&&r.day===previousDay);
  const spread=known.some(r=>/하루\s*종일|종일|나눠/.test((r.name??'')+' '+r.basis));
  const priorWater=water.filter(r=>day(r.at,zone)===previousDay&&countsForWaterGoal(r)),measuredWater=priorWater.filter(r=>r.amount!==null&&r.accuracy!=='미확인');
  const wake=row.measured?.measuredEnd??row.wake;
  const afterWake=feelings.filter(r=>{const m=meals.find(m=>m.id===r.mealId);return m&&day(m.startAt,zone)===row.day&&wake&&Date.parse(m.startAt)>=Date.parse(wake);});
  return {sleepId:row.id,sleepDate:row.day,previousDay,timeZone:zone,caffeine:{knownTotal:known.length?known.reduce((n,r)=>n+r.caffeine!,0):null,unknown:priorDrinks.length-known.length+untimed.length,lastRecordedAt:spread?null:known.filter(r=>r.caffeine!>0).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).at(-1)?.at??null,spreadAcrossDay:spread},water:{knownTotal:measuredWater.length?measuredWater.reduce((n,r)=>n+r.amount!,0):null,unknown:priorWater.length-measuredWater.length},exercise:{scheduledCount:exercise.filter(r=>day(r.start,zone)===previousDay).length,performedCount:null},afterWake:{responses:afterWake.length,conditions:afterWake.flatMap(r=>r.conditions),satisfaction:afterWake.flatMap(r=>r.satisfaction===null?[]:[r.satisfaction])},notice:'이전 현지 날짜의 카페인·수분·운동 일정과 기상 후 식사 컨디션을 연결한 관찰 자료입니다. 미기록은 0이 아니며 운동 일정은 수행 증명이 아닙니다. 섭취 종료시각이나 인과관계를 추정하지 않습니다.'};
 });
}
