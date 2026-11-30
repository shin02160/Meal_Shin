import { shiftDate, timestamp } from './date';
import { kstDate } from './period';
import { waterTargetFor } from './water-config';
import type { WaterRecord } from './water-contracts';

export const waterDay = (at:string) => kstDate(timestamp(at));
export const countsForWaterGoal = (record:WaterRecord) =>
  record.include && record.kind!=='주류' && record.kind!=='국물';
const round = (value:number) => Math.round(value*10)/10;
const percent = (a:number,b:number) => b ? round(a/b*100) : null;

export function summarizeWater(day:string,records:readonly WaterRecord[]) {
  const rows = records.filter(record=>waterDay(record.at)===day);
  const included = rows.filter(countsForWaterGoal);
  const measured = included.filter(record=>record.amount!==null && record.accuracy!=='미확인');
  const sum = (selected:readonly WaterRecord[]) => round(selected.reduce((total,record)=>total+(record.amount ?? 0),0));
  const confirmed = sum(measured.filter(record=>record.accuracy==='확인값'));
  const estimated = sum(measured.filter(record=>record.accuracy==='추정값'));
  const total = measured.length ? round(confirmed+estimated) : null;
  const waterRows = measured.filter(record=>record.kind==='물' || record.kind==='탄산수');
  const water = waterRows.length ? sum(waterRows) : null;
  const target = waterTargetFor(day);
  return {
    day,target:target?.amount ?? null,version:target?.version ?? null,
    recordCount:rows.length,confirmed,estimated,total,water,
    waterConfirmed:sum(measured.filter(record=>(record.kind==='물' || record.kind==='탄산수') && record.accuracy==='확인값')),
    unknown:included.filter(record=>record.amount===null || record.accuracy==='미확인').length,
    excluded:rows.length-included.length,
    remaining:target && total!==null ? Math.max(0,round(target.amount-total)) : null,
    excess:target && total!==null ? Math.max(0,round(total-target.amount)) : null,
    status:target && confirmed>=target.amount ? '달성' as const : '판단불가' as const,
    provisional:!!target && total!==null && total>=target.amount && confirmed<target.amount,
    evidenceComplete:false,
  };
}

export function waterPeriodSummary(records:readonly WaterRecord[],start:string,until:string) {
  const days:ReturnType<typeof summarizeWater>[] = [];
  for(let day=start;day<until;day=shiftDate(day,1)) {
    if(waterTargetFor(day)) days.push(summarizeWater(day,records));
  }
  const recorded = days.filter(day=>day.total!==null);
  const total = (key:'confirmed'|'estimated'|'water') => round(days.reduce((sum,day)=>sum+(day[key] ?? 0),0));
  const logDays=days.filter(day=>day.recordCount>0).length;
  const achieved = days.filter(day=>day.status==='달성').length;
  const grouped = (weekend:boolean) => {
    const rows = recorded.filter(day=>[0,6].includes(new Date(day.day+'T00:00:00Z').getUTCDay())===weekend);
    return rows.length ? round(rows.reduce((sum,day)=>sum+day.total!,0)/rows.length) : null;
  };
  const buckets = {morning:0,afternoon:0,evening:0};
  for(const row of records) {
    const day=waterDay(row.at);
    if(day<start || day>=until || !waterTargetFor(day) || !countsForWaterGoal(row) ||
        row.amount===null || row.accuracy==='미확인') continue;
    const hour=new Date(timestamp(row.at)+32400000).getUTCHours();
    const bucket=hour<12 ? 'morning' : hour<18 ? 'afternoon' : 'evening';
    buckets[bucket]=round(buckets[bucket]+row.amount);
  }
  const knownTotal=round(total('confirmed')+total('estimated'));
  return {
    logDays,comparable:grouped(false)!==null && grouped(true)!==null,
    start,end:shiftDate(until,-1),eligibleDays:days.length,recordedDays:recorded.length,
    coverage:percent(recorded.length,days.length),average:recorded.length ? round(knownTotal/recorded.length) : null,
    confirmed:total('confirmed'),estimated:total('estimated'),water:total('water'),
    unknown:days.reduce((sum,day)=>sum+day.unknown,0),
    achieved,evaluable:achieved,achievementRate:achieved ? 100 : null,
    waterShare:percent(total('water'),knownTotal),other:round(knownTotal-total('water')),
    weekdayAverage:grouped(false),weekendAverage:grouped(true),buckets,days,
  };
}
export type WaterDaySummary = ReturnType<typeof summarizeWater>;
export type WaterPeriodSummary = ReturnType<typeof waterPeriodSummary>;
export type WaterPeriodView = {current:WaterPeriodSummary;previous:WaterPeriodSummary;averageChange:number|null};

export function hydrationSignature(day:string,records:readonly WaterRecord[]) {
  return JSON.stringify({target:waterTargetFor(day),records:records
    .filter(row=>waterDay(row.at)===day).map(({id,at,kind,amount,accuracy,include,mealIds})=>
      ({id,at,kind,amount,accuracy,include,mealIds:[...mealIds].sort()})).sort((a,b)=>a.id.localeCompare(b.id))});
}