import { mealIndicators } from './meal-indicators';
import { imageUrl } from './notion';
import { digest } from './auth';
import { isDate, notionDay, shiftDate, timestamp } from './date';
import { mealFields, mealSource, projectMeals, queryNotion, reviewFields, reviewSource, text } from './notion';
import { kstDate, periodKey, type Period } from './period';
import { HttpError } from './errors';

function uniquePages<T extends {id:string}>(rows:T[]) {
  const pages=new Map<string,T>();
  for(const row of rows){
    if(pages.has(row.id) && JSON.stringify(pages.get(row.id))!==JSON.stringify(row)) throw new HttpError(409,'같은 원본의 서로 다른 응답이 있습니다. 다시 조회해 주세요.');
    pages.set(row.id,row);
  }
  return [...pages.values()];
}

export async function collectPeriod(period: Pick<Period, 'start' | 'until'>) {
  const dateFilter = (property: string, start: string, until: string) => [
    {property, date:{on_or_after:start}}, {property, date:{before:until}},
  ];
  const analysisFields = mealFields;
  const [mealRows, reviewRows] = await Promise.all([
    queryNotion(mealSource(), analysisFields, {and:[
      {property:'공유 여부', checkbox:{equals:true}},
      ...dateFilter('식사 시작', period.start + 'T00:00:00+09:00', period.until + 'T00:00:00+09:00'),
    ]}),
    queryNotion(reviewSource(), reviewFields, {and:[
      {property:'리뷰 상태', select:{equals:'완료'}}, ...dateFilter('리뷰 날짜', shiftDate(period.start,-1), shiftDate(period.until,1)),
    ]}),
  ]);
  const rows=uniquePages(mealRows),reviews=uniquePages(reviewRows);
  const meals = rows.flatMap(row => {
    const start = timestamp(row.properties['식사 시작']?.date?.start);
    const rawDate=row.properties['식사 시작']?.date?.start ?? '';
    if (!Number.isFinite(start)) {
      if (!isDate(rawDate) || rawDate<period.start || rawDate>=period.until || row.properties['공유 여부']?.checkbox!==true) return [];
      return [{id:row.id,date:rawDate,updatedAt:row.last_edited_time??'',title:text(row.properties['기록명']?.title),category:row.properties['식사 구분']?.select?.name??'',start:rawDate,end:null,duration:null,foods:text(row.properties['음식 내용']?.rich_text),sharedNote:text(row.properties['공유 메모']?.rich_text)}];
    }
    const date = kstDate(start);
    if (date < period.start || date >= period.until) return [];
    return projectMeals([row], date).map(meal => ({
      id:meal.id, date, updatedAt:row.last_edited_time ?? '', title:meal.title,
      category:meal.category, start:meal.startAt, end:meal.endAt, duration:meal.durationMinutes,
      foods:meal.foods, sharedNote:meal.sharedNote,
    }));
  }).sort((a,b) => a.date.localeCompare(b.date) || timestamp(a.start)-timestamp(b.start) || a.id.localeCompare(b.id));
  const days = new Set(meals.map(meal => meal.date));
  const daily = reviews.flatMap(row => {
    const date = notionDay(row.properties['리뷰 날짜']?.date?.start ?? '');
    const feedback = text(row.properties['강사 총평']?.rich_text).trim();
    return date>=period.start && date<period.until && days.has(date) && row.properties['리뷰 상태']?.select?.name === '완료' && feedback ?
      [{id:row.id, date, updatedAt:row.properties['수정 일시']?.date?.start ?? row.last_edited_time ?? '', feedback}] : [];
  }).sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const starts: Record<string, Record<string, number>> = {};
  const weeks: Record<string, {days:Set<string>; meals:number}> = {};
  const durations: number[] = [];
  for (const meal of meals) {
    const category = meal.category || '미분류';
    const hour = Number.isFinite(timestamp(meal.start)) ? String(new Date(timestamp(meal.start) + 32400000).getUTCHours()).padStart(2,'0') + ':00' : '시각 미확인';
    (starts[category] ??= {})[hour] = (starts[category][hour] ?? 0) + 1;
    if (meal.duration !== null) durations.push(meal.duration);
    const week = weeks[periodKey('weekly', meal.date)] ??= {days:new Set(),meals:0};
    week.days.add(meal.date);
    week.meals++;
  }
  const indicators = mealIndicators(meals,period);
  const duplicates = daily.filter((row,index)=>daily.findIndex(other=>other.date===row.date)!==index).map(row=>row.date);
  const quality = {
    duplicateReviewDays:[...new Set(duplicates)],
    missingReviewDays:[...days].filter(day=>!daily.some(row=>row.date===day)),
    photos:{withProperty:rows.filter(row=>(row.properties['식단 사진']?.files?.length ?? 0)>0).length,
      withValidFile:rows.filter(row=>row.properties['식단 사진']?.files?.some(photo=>imageUrl(photo))).length},
    timeConflicts:rows.filter(row=>{
      const formula=row.properties['식사 소요시간']?.formula;
      const start=timestamp(row.properties['식사 시작']?.date?.start),end=timestamp(row.properties['식사 종료']?.date?.start);
      return formula?.number!=null && Number.isFinite(end-start) && Math.abs(formula.number-(end-start)/60000)>1;
    }).map(row=>row.id),
  };
  const stats = {
    indicators,quality,
    recordedDays:days.size, mealCount:meals.length, reviewCount:daily.length, starts,
    durations:{count:durations.length,min:durations.length ? Math.min(...durations) : null,
      max:durations.length ? Math.max(...durations) : null,
      average:durations.length ? Math.round(durations.reduce((a,b)=>a+b,0)/durations.length*10)/10 : null},
    weeks:Object.entries(weeks).map(([key,week]) => ({key, recordedDays:week.days.size, mealCount:week.meals})),
    limitations:['기록이 없는 날의 식사 여부는 알 수 없습니다.',
      '시작 시각이 없는 기록은 기간을 확인할 수 없어 제외합니다.',
      '음료 기록도 기록 일수에 포함되며 완전한 식사를 뜻하지 않습니다.',
      ...(meals.length > durations.length ? ['종료 시각이 없거나 유효하지 않은 기록은 소요시간 집계에서 제외했습니다.'] : []),
      ...(days.size < 3 ? ['기록이 적어 기간 전체의 경향을 판단하기 어렵습니다.'] : [])],
  };
  const refs = [
    ...meals.map(({id,date,updatedAt}) => ({id,date,updatedAt,kind:'meal' as const})),
    ...daily.map(({id,date,updatedAt}) => ({id,date,updatedAt,kind:'daily' as const})),
  ];
  const fingerprint = digest(JSON.stringify({meals:meals.map(({updatedAt,...meal}) => {void updatedAt; return meal;}), daily}));
  // Kept outside the legacy payload and AI input. Signed URL expiry is normalized by v2 hashing.
  const photos = rows.filter(row=>meals.some(meal=>meal.id===row.id)).map(row=>({id:row.id,files:row.properties['식단 사진']?.files ?? []}));
  return {meals,daily,stats,refs,fingerprint,photos};
}
export type PeriodInput = Awaited<ReturnType<typeof collectPeriod>>;
