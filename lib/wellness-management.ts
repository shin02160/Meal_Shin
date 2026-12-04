import type {SleepEpisode} from './wellness-contracts';
import type {caffeineSummary} from './wellness-phase2';
import {sleepLocalISO} from './sleep-health-normalize';
export const caffeineReference={mg:400,url:'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much'};
export const sleepGuidanceUrl='https://www.cdc.gov/sleep/about/index.html';
export function caffeineManagement(data:ReturnType<typeof caffeineSummary>){
 const average=data.average,percent=average===null?null:average/caffeineReference.mg*100;
 // A drink spread over a day or a date-only record does not establish the last sip.
 const spread=data.rows.some(r=>r.caffeine!==null&&r.caffeine>0&&(/하루\s*종일|종일|나눠/.test(r.name+' '+r.basis)||!r.at.includes('T')));
 const lastAt=spread?null:data.lastCaffeineAt;
 return {average,percent,lastAt,spread,overDays:data.days.filter(d=>d.total!==null&&d.total>caffeineReference.mg).length,
  guidance:average===null?'카페인 함량이 확인된 음료를 기록하면 하루 기준과 비교할 수 있어요.':percent!>100?'기록된 하루 평균이 일반 성인 비교 기준을 넘었어요. 음료별 함량과 섭취량을 살펴보세요.':'섭취 목표가 아닌 비교 기준입니다. 수면이 불편하다면 오후·저녁 카페인부터 살펴보세요.'};
}
export function sleepManagement(row:SleepEpisode,rows:SleepEpisode[]){
 const m=row.measured;let longest:number|null=null,run=0;
 for(const segment of m?.timeline.segments??[]){
  if(['core','deep','rem','asleepUnspecified'].includes(segment.stage)){run+=(Date.parse(segment.end)-Date.parse(segment.start))/60000;longest=Math.max(longest??0,run);}else run=0;
 }
 const candidates=rows.filter(r=>!r.nap&&!r.overlap&&r.measured&&r.day<=row.day);
 const recent=candidates.filter(r=>candidates.filter(other=>other.day===r.day).length===1);
 const previous=recent.filter(r=>r.day<row.day);
 const baseline=previous.length?previous.reduce((n,r)=>n+r.measured!.metrics.asleepMinutes,0)/previous.length:null;
 const delta=m&&baseline!==null?m.metrics.asleepMinutes-baseline:null;
 const sameZone=m&&recent.every(r=>r.measured!.timeZone===m.timeZone);
 const clocks=sameZone?recent.map(r=>{const iso=sleepLocalISO(Date.parse(r.measured!.measuredStart),r.measured!.timeZone);let minutes=Number(iso.slice(11,13))*60+Number(iso.slice(14,16));if(minutes<720)minutes+=1440;return minutes;}):[];
 const startSpread=clocks.length>=3?Math.max(...clocks)-Math.min(...clocks):null;
 return {longest,recordedDays:recent.length,baseline,delta,startSpread,partial:recent.some(r=>r.measured!.syncState==='partial')};
}
