'use client';
import {QuickRecordEntry} from './quick-record-entry';

import {useDiaryResource} from './diary-resource';
import {useProgressSummary} from './[view]/progress-screen';
import {AchievementBadge} from './[view]/recent-goal-assessment';
import {periodKey} from '../../lib/period';
import Link from 'next/link';
import type { Meal,Review } from '../../lib/contracts';
import type { Goal } from '../../lib/report-contracts';
import {HomeWellness} from './home-wellness';
import { mainMealCategories,diaryClock,timelineTitle } from '../../lib/diary-display';
import { hydrationGoalId,waterTargetFor } from '../../lib/water-config';
import { DiaryIcon,DiaryRabbit } from './diary-ui';
import { MealThumbnail } from './meal-photo';
import { mealHref } from './meal-diary';

export function DiaryGreeting() {
  return <div className="diary-greeting">
    <div><p className="diary-eyebrow">Little Wellness Diary</p><h1>오늘도,<br/>나를 위한 한 끼.</h1><p className="diary-muted">식탁 위의 작은 순간을 모아보세요.</p></div>
    <DiaryRabbit/>
  </div>;
}
export function DiaryHome({date,meals,review}:{date:string;meals:Meal[];review:Review}) {
  const progress=useProgressSummary('weekly',periodKey('weekly',date));
  const goalResult=useDiaryResource<Goal[]>('goals');
  const goals=goalResult.data?.filter(goal=>['진행중','유지'].includes(goal.status) &&
    (goal.id!==hydrationGoalId||waterTargetFor(date)));
  const extra=meals.filter(meal=>!mainMealCategories.some(category=>category===meal.category));
  return <div className="diary-home-layout">
    <div className="diary-home-main">
      <section className="diary-table-section" aria-labelledby="diary-table-heading">
        <div className="diary-section-heading"><h2 id="diary-table-heading">오늘의 식탁</h2><Link href={'/review?date='+date}>기록 전체 보기 <DiaryIcon name="arrow" size={16}/></Link></div>
        <div className="diary-table">
          {mainMealCategories.map(category=>{
            const records=meals.filter(meal=>meal.category===category),meal=records[0];
            return <Link className={'diary-table-meal'+(!meal?' is-empty':'')} key={category}
              href={meal?mealHref(meal,date,true):'/review?date='+date}
              aria-label={category+(meal?' '+meal.title+' 상세 보기':' 기록 없음, 일별 기록 보기')}>
              <div className="diary-table-photo"><MealThumbnail key={meal?.images[0]||category} meal={meal}/></div>
              <span className="diary-table-label">{category}<span>{meal?diaryClock.format(new Date(meal.startAt)):'미기록'}</span></span>
              <span className="diary-table-caption">{meal?timelineTitle(meal)||meal.foods||'식사 기록':'기록이 생기면 여기에 모여요.'}</span>
              {records.length>1&&<span className="diary-muted">추가 기록 {records.length-1}건 · 일별 기록에서 확인</span>}
            </Link>;
          })}
        </div>
        <div className="diary-extra-records"><span>간식·음료 등</span><p>{extra.length?extra.map(meal=>meal.title||meal.foods||meal.category).join(' · '):'아직 공유된 추가 기록이 없어요.'}</p>
          {extra.length>0&&<Link href={'/review?date='+date} aria-label="간식과 음료 기록 보기"><DiaryIcon name="arrow" size={18}/></Link>}
        </div>
      </section>
      <HomeWellness key={date} date={date}/>
      <section className="diary-home-feedback" aria-labelledby="home-feedback-heading">
        <div className="diary-section-heading"><h2 id="home-feedback-heading"><DiaryIcon name="heart" size={20}/>총평 · 강사 의견</h2><span className="diary-small">{review.status==='saved'?'작성된 원문':'미작성'}</span></div>
        {review.feedback?<p className="diary-feedback-excerpt">{review.feedback}</p>:<p className="diary-muted">아직 작성된 총평이 없어요. 기록을 살펴보고 의견을 남겨보세요.</p>}
        <Link className="diary-inline-link" href={'/review?date='+date+'#daily-feedback'}>{review.feedback?'총평 읽고 수정하기':'총평 작성하러 가기'} <DiaryIcon name="arrow" size={16}/></Link>
      </section>
    </div>
    <aside className="diary-home-aside">
      <QuickRecordEntry/>
      <section className="diary-home-goals" aria-labelledby="home-goals-heading">
        <div className="diary-section-heading"><h2 id="home-goals-heading">함께 이어갈 목표</h2><DiaryIcon name="goal" size={20}/></div>
        <p className="diary-muted diary-small">진행중·유지 목표 {goals?.length??'—'}개</p>
        {goals?<><ul className="diary-goal-list">{goals.slice(0,3).map(goal=><li key={goal.id}><Link href={"/review/goals?date="+date}>
          <span className="diary-goal-dot" aria-hidden="true"/><span><strong>{goal.title}</strong></span>
          <span className="home-goal-states"><span className="diary-goal-state">{goal.status}</span>{progress.error?<span className="diary-small">평가 조회 실패</span>:progress.items?<AchievementBadge status={progress.items.find(row=>row.goalId===goal.id)?.summary.days.find(day=>day.day===date)?.status}/>:<span className="diary-small">평가 조회 중</span>}</span>
        </Link></li>)}</ul>{!goals.length&&<p className="diary-empty-text">진행중이거나 유지 중인 목표가 없어요.</p>}</>
        :goalResult.error?<div className="diary-resource-error" role="alert"><p>{goalResult.error}</p><button onClick={goalResult.retry}>목표 다시 불러오기</button></div>
        :<p className="diary-empty-text" role="status">개선 목표를 읽고 있어요.</p>}
        <Link className="diary-button diary-goals-link" href={"/review/goals?date="+date}>전체 {goals?.length??'—'}개 목표와 실천 기록 <DiaryIcon name="arrow" size={16}/></Link>
      </section>
      <section className="diary-reflection-links"><span className="diary-eyebrow">기록을 조금 더 길게</span><h2>한 주, 한 달의 식탁</h2><p className="diary-muted">저장된 분석과 총평을 돌아보세요.</p><div>
        <Link href="/review/weekly">주간 분석 <DiaryIcon name="arrow" size={16}/></Link>
        <Link href="/review/monthly">월간 분석 <DiaryIcon name="arrow" size={16}/></Link>
      </div></section>
    </aside>
  </div>;
}
