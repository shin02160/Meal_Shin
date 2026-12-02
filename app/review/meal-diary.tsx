'use client';

import Link from 'next/link';
import { NutritionPanel } from './nutrition-panel';
import {Phase2Panel} from './phase2-health';
import type { Meal } from '../../lib/contracts';
import { diaryClock, diaryDate, timelineTitle, timelineCategory, mainMealCategories } from '../../lib/diary-display';
import { DiaryIcon } from './diary-ui';
import { PhotoGallery } from './meal-photo';

export function mealHref(meal:Meal,date:string,fromHome=false) {
  return '/review?date='+date+'&meal='+encodeURIComponent(meal.id)+(fromHome?'&from=home':'');
}
export function MealNotes({meal}:{meal:Meal}) {
  return <>
    {meal.sharedNote&&<p className="diary-shared-note">{meal.sharedNote}</p>}
    {meal.mealNote?.trim()&&<details className="period-disclosure meal-note diary-note"><summary>식사 메모</summary><p>{meal.mealNote}</p></details>}
  </>;
}
export function MealTimeline({meals,date}:{meals:Meal[];date:string}) {
  return <ol className="diary-timeline" aria-label="시간순 식사 기록">
    {meals.map(meal=><li key={meal.id}>
      <div className="diary-timeline-time"><span className="diary-timeline-dot" aria-hidden="true"/><time dateTime={meal.startAt}>{diaryClock.format(new Date(meal.startAt))}</time></div>
      <article className="diary-entry">
        <div className="diary-entry-heading"><span className="diary-category">{timelineCategory(meal)}</span>
          <span className="diary-duration">{meal.endAt?diaryClock.format(new Date(meal.endAt))+' 종료 · '+(meal.displayDuration||'시간 확인 필요'):mainMealCategories.some(category=>category===meal.category)?'종료 시각 미입력':''}</span></div>
        <h3><Link href={mealHref(meal,date)}>{timelineTitle(meal)}<DiaryIcon name="arrow" size={18}/></Link></h3>
        {meal.foods&&<p className="diary-food-copy">{meal.foods}</p>}
        <PhotoGallery meal={meal}/>
        <MealNotes meal={meal}/><NutritionPanel query={"date="+date} mealId={meal.id}/><Phase2Panel query={"date="+date} mealId={meal.id}/>
      </article>
    </li>)}
  </ol>;
}
export function MealDetail({meal,date,fromHome}:{meal:Meal;date:string;fromHome:boolean}) {
  return <section className="diary-meal-detail">
    <Link className="diary-back" href={(fromHome?'/review/home':'/review')+'?date='+date}>
      <DiaryIcon name="back" size={18}/>{fromHome?'오늘의 식탁으로':'일별 기록으로'}
    </Link>
    <div className="diary-detail-layout">
      <PhotoGallery meal={meal} hero/>
      <div className="diary-detail-copy">
        <p className="diary-category">{meal.category||'식사 기록'} · {diaryDate.format(new Date(meal.startAt))}</p>
        <h1>{meal.title||meal.category||'식사 기록'}</h1>
        <dl className="diary-detail-meta">
          <div><dt>식사 시작</dt><dd><time dateTime={meal.startAt}>{diaryClock.format(new Date(meal.startAt))}</time></dd></div>
          {(meal.endAt||mainMealCategories.some(category=>category===meal.category))&&<div><dt>식사 종료</dt><dd>{meal.endAt?<time dateTime={meal.endAt}>{diaryDate.format(new Date(meal.endAt))+' '+diaryClock.format(new Date(meal.endAt))}</time>:'미입력'}</dd></div>}
          {(meal.displayDuration||mainMealCategories.some(category=>category===meal.category))&&<div><dt>식사 시간</dt><dd>{meal.displayDuration||'완료 시간 없음'}</dd></div>}
        </dl>
        <section className="diary-detail-section"><h2>이 식탁의 기록</h2><p>{meal.foods||'음식 내용이 입력되지 않았어요.'}</p></section>
        <Phase2Panel query={"date="+date} mealId={meal.id}/>
        <section className="diary-detail-section"><h2>메모와 실제 섭취 기록</h2>
          <MealNotes meal={meal}/><NutritionPanel query={"date="+date} mealId={meal.id}/>
          {!meal.sharedNote&&!meal.mealNote?.trim()&&<p className="diary-muted">입력된 메모가 없어요.</p>}
        </section>
        <Link className="diary-related-link" href="/review/goals"><span><DiaryIcon name="goal"/>개선 목표에서 실천 기록 살펴보기</span><DiaryIcon name="arrow" size={18}/></Link>
        <p className="diary-source-note">공유된 Notion 기록을 그대로 보여드립니다. 기록 수정은 Notion에서 해주세요.</p>
      </div>
    </div>
  </section>;
}
