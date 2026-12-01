import { collectPeriod,type PeriodInput } from './analysis-input';
import { mealIndicators,type MealIndicators } from './meal-indicators';
import { shiftDate } from './date';
import { periodFor,periodKey,type Period } from './period';

export type ReviewContext={comparison:{status:'ready';period:Period;indicators:MealIndicators;recordedDays:number}|{status:'error';message:string};trends:{key:string;start:string;end:string;main:number;fast:number;valid:number;rate:number|null}[]};
export async function reviewContext(period:Period,input:PeriodInput):Promise<ReviewContext> {
  const previous=periodFor(period.type,periodKey(period.type,shiftDate(period.start,-1)));
  let comparison:ReviewContext['comparison'];
  try {const before=await collectPeriod(previous);comparison={status:'ready',period:previous,indicators:before.stats.indicators,recordedDays:before.stats.recordedDays};}
  catch {comparison={status:'error',message:'이전 기간 자료를 불러오지 못해 비교를 보류했습니다.'};}
  const trends=input.stats.weeks.map(({key})=>{
    const week=periodFor('weekly',key),start=[week.start,period.start].sort().at(-1)!,until=[week.until,period.until].sort()[0];
    const indicator=mealIndicators(input.meals,{start,until});
    return {key,start,end:shiftDate(until,-1),main:indicator.counts.main,fast:indicator.speed.fast,valid:indicator.speed.valid,rate:indicator.speed.rate};
  });
  return {comparison,trends};
}
