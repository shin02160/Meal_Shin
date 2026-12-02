import {timestamp} from './date';
import type { Meal } from './contracts';

export const mainMealCategories = ['아침','점심','저녁'] as const;

export function completedMealStats(meals: readonly Meal[]) {
  const completed = meals.filter(meal=>mainMealCategories.some(category=>category===meal.category))
    .flatMap(meal=>{
      const start=timestamp(meal.startAt),end=timestamp(meal.endAt);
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

// Display-only metadata. Notion titles and category values remain unchanged.
export function timelineTitle(meal: Meal) {
  const datePrefix = /^\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?\s+/;
  const withoutDate = meal.title.trim().replace(datePrefix,'');
  const marker = withoutDate.match(/^(아침|점심|저녁|간식\/음료|간식|음료|야식)(?:\s*[·|:：–—-]\s*|\s+)/);
  const repeated = marker && (marker[1]===meal.category || marker[1]==='음료' && ['간식','간식/음료','음료'].includes(meal.category));
  const title = repeated ? withoutDate.slice(marker![0].length).trim() : withoutDate;
  return title || '식사 기록';
}
export function timelineCategory(meal: Meal) {
  const explicitDrink = /^(?:\d{4}[-.]\d{1,2}[-.]\d{1,2}\.?\s+)?음료(?:\s*[·|:：–—-]|\s)/.test(meal.title.trim());
  return (meal.category || '분류 없음') + (meal.category==='간식' && explicitDrink ? ' · 음료 기록' : '');
}
const fullDateParts = new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric',weekday:'short',
});
export const fullDiaryDate = {format(date:Date) {
  const parts=fullDateParts.formatToParts(date);
  const part=(type:Intl.DateTimeFormatPartTypes)=>parts.find(item=>item.type===type)?.value;
  return part('year')+'년 '+part('month')+'월 '+part('day')+'일 ('+part('weekday')+')';
}};
export const shortDiaryDate = new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',month:'long',day:'numeric',
});
