import type { Meal } from './contracts';

export const mainMealCategories = ['아침','점심','저녁'] as const;

export function completedMealStats(meals: readonly Meal[]) {
  const completed = meals.filter(meal=>mainMealCategories.some(category=>category===meal.category))
    .flatMap(meal=>{
      const start=Date.parse(meal.startAt),end=meal.endAt ? Date.parse(meal.endAt) : NaN;
      return Number.isFinite(start) && Number.isFinite(end) && end>=start ? [(end-start)/60000] : [];
    });
  return {count:completed.length,average:completed.length
    ? Math.round(completed.reduce((sum,value)=>sum+value,0)/completed.length*10)/10 : null};
}

export const diaryClock = new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
export const diaryDate = new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',
});
