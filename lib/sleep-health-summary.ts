import type {SleepEpisode} from './wellness-contracts';
import {shiftDate} from './date';
import type {MeasuredSleep} from './sleep-health-contracts';
const average=(ns:number[])=>ns.length?ns.reduce((a,b)=>a+b,0)/ns.length:null;
export function sleepHealthSummary(rows:SleepEpisode[],start:string,end:string,targetInput?:number){
 const configured=targetInput??Number(process.env.SLEEP_TARGET_MINUTES),target=Number.isFinite(configured)&&configured>0&&configured<=1440?configured:420,suggested=!(Number.isFinite(configured)&&configured>0&&configured<=1440);
 const days=[];
 for(let day=start;day<=end;day=shiftDate(day,1)){
  const entries=rows.filter(r=>r.day===day&&!r.nap),eligible=entries.filter(r=>!r.overlap&&(r.sleepDate!=null||!!r.wake)&&(r.measured?.syncState==='complete'||r.actual!==null&&r.actual>=0&&(r.interval===null||r.actual<=r.interval)));
  const row=eligible.length===1?eligible[0]:null,actual=row?(row.measured?.syncState==='complete'?row.measured.metrics.asleepMinutes:row.actual):null;
  days.push({day,actual,source:row?(row.measured?.syncState==='complete'?row.measured.source:'직접 입력'):null,satisfaction:entries.length===1?entries[0].satisfaction:null,unverified:entries.some(r=>r.measured?.deviceVerification==='unverified'),partial:entries.some(r=>r.measured?.syncState==='partial'),measured:row?.measured?.syncState==='complete'?row.measured:null,conflict:entries.length>1,previousLocalDay:shiftDate(day,-1),timeZone:entries[0]?.measured?.timeZone??'Asia/Seoul'});
 }
 const valid=days.filter(d=>d.actual!==null),measured=valid.flatMap(d=>d.measured?[d.measured]:[]),staged=measured.filter(m=>m.source==='Apple Watch'&&m.metrics.coreMinutes!==null&&m.metrics.deepMinutes!==null&&m.metrics.remMinutes!==null),stageTotal=staged.reduce((n,m)=>n+m.metrics.asleepMinutes,0),achieved=valid.filter(d=>d.actual!>=target).length;
 return {observed:sleepObservedSummary(rows,start,end),days,average:average(valid.map(d=>d.actual!)),validDays:valid.length,periodDays:days.length,missingDays:days.filter(d=>d.actual===null&&!d.partial).length,unverifiedDays:days.filter(d=>d.unverified).length,partialDays:days.filter(d=>d.partial).length,measuredDays:measured.length,manualDays:valid.filter(d=>d.source==='직접 입력').length,coverage:days.length?valid.length/days.length*100:null,targetMinutes:target,targetSuggested:suggested,achievedDays:achieved,achievementRate:valid.length?achieved/valid.length*100:null,satisfactionAverage:average(days.flatMap(d=>d.satisfaction===null?[]:[d.satisfaction])),satisfactionDays:days.filter(d=>d.satisfaction!==null).length,efficiencyAverage:average(measured.flatMap(m=>m.metrics.efficiencyPercent===null?[]:[m.metrics.efficiencyPercent])),stageDays:staged.length,stageRatios:staged.length>=3&&stageTotal>0?{core:staged.reduce((n,m)=>n+m.metrics.coreMinutes!,0)/stageTotal*100,deep:staged.reduce((n,m)=>n+m.metrics.deepMinutes!,0)/stageTotal*100,rem:staged.reduce((n,m)=>n+m.metrics.remMinutes!,0)/stageTotal*100,unspecified:staged.reduce((n,m)=>n+m.metrics.unspecifiedMinutes,0)/stageTotal*100}:null};
}

// Observed Health subtotals stay separate from confirmed/manual whole-night statistics.
// One non-nap episode per local day; ambiguous dates are never silently merged.
export function sleepObservedSummary(rows:SleepEpisode[],start:string,end:string){
 const days=[];
 for(let day=start;day<=end;day=shiftDate(day,1)){
  const entries=rows.filter(r=>r.day===day&&!r.nap);
  const row=entries.length===1&&!entries[0].overlap?entries[0]:null,m=row?.measured;
  days.push({day,actual:m?.metrics.asleepMinutes??null,source:m?.source??null,
   partial:m?.syncState==='partial',unverified:m?.deviceVerification==='unverified',conflict:entries.length>1,
   metrics:m?.metrics??null});
 }
 const recorded=days.filter(d=>d.metrics!==null);
 const metric=(key:keyof MeasuredSleep['metrics'])=>{
  const values=recorded.flatMap(d=>d.metrics![key]===null?[]:[d.metrics![key]!]);
  return {average:average(values),days:values.length};
 };
 return {days,average:metric('asleepMinutes').average,recordedDays:recorded.length,periodDays:days.length,
  missingDays:days.length-recorded.length,partialDays:recorded.filter(d=>d.partial).length,
  unverifiedDays:recorded.filter(d=>d.unverified).length,
  awake:metric('awakeMinutes'),awakenings:metric('awakeningCount'),efficiency:metric('efficiencyPercent'),
  core:metric('coreMinutes'),deep:metric('deepMinutes'),rem:metric('remMinutes'),unspecified:metric('unspecifiedMinutes')};
}
