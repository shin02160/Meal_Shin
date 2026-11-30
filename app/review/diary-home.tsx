'use client';

import { useEffect,useState } from 'react';
import Link from 'next/link';
import type { Meal,Review } from '../../lib/contracts';
import type { Goal } from '../../lib/report-contracts';
import type { WaterDaySummary } from '../../lib/water-summary';
import { completedMealStats,mainMealCategories,diaryClock } from '../../lib/diary-display';
import { hydrationGoalId,waterTargetFor } from '../../lib/water-config';
import { DiaryIcon,DiaryRabbit } from './diary-ui';
import { MealThumbnail } from './meal-photo';
import { mealHref } from './meal-diary';

function useDiaryResource<T>(path:string) {
  const [retry,setRetry]=useState(0);
  const key=path+':'+retry;
  const [result,setResult]=useState<{key:string;data?:T;error?:string}>();
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/'+path,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||'기록을 불러오지 못했어요.');
      if(!controller.signal.aborted)setResult({key,data:body});
    }).catch(error=>{if(!controller.signal.aborted)setResult({key,error:error instanceof Error?error.message:'연결 상태를 확인해 주세요.'});});
    return ()=>controller.abort();
  },[path,key]);
  return {...(result?.key===key?result:{}),retry:()=>setRetry(value=>value+1)};
}
export function DiaryGreeting() {
  return <div className="diary-greeting">
    <div><p className="diary-eyebrow">Little Wellness Diary</p><h1>오늘도,<br/>나를 위한 한 끼.</h1><p className="diary-muted">식탁 위의 작은 순간을 모아보세요.</p></div>
    <DiaryRabbit/>
  </div>;
}
export function DiaryHome({date,meals,review}:{date:string;meals:Meal[];review:Review}) {
  const goalResult=useDiaryResource<Goal[]>('goals');
  const waterResult=useDiaryResource<{summary:WaterDaySummary}>('water?date='+date);
  const goals=goalResult.data?.filter(goal=>['진행중','유지'].includes(goal.status) &&
    (goal.id!==hydrationGoalId||waterTargetFor(date)));
  const summary=waterResult.data?.summary;
  const stats=completedMealStats(meals);
  const extra=meals.filter(meal=>!mainMealCategories.some(category=>category===meal.category));
  const amount=(value:number|null)=>value===null?'—':value.toLocaleString('ko-KR',{maximumFractionDigits:1});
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
              <span className="diary-table-caption">{meal?meal.title||meal.foods||'식사 기록':'기록이 생기면 여기에 모여요.'}</span>
              {records.length>1&&<span className="diary-muted">추가 기록 {records.length-1}건 · 일별 기록에서 확인</span>}
            </Link>;
          })}
        </div>
        <div className="diary-extra-records"><span>간식·음료 등</span><p>{extra.length?extra.map(meal=>meal.title||meal.foods||meal.category).join(' · '):'아직 공유된 추가 기록이 없어요.'}</p>
          {extra.length>0&&<Link href={'/review?date='+date} aria-label="간식과 음료 기록 보기"><DiaryIcon name="arrow" size={18}/></Link>}
        </div>
      </section>
      <section className="diary-metrics" aria-label="선택 날짜의 기록 요약">
        <div className="diary-metric diary-time-metric"><span className="diary-metric-icon"><DiaryIcon name="clock"/></span>
          <div><h2>평균 식사 시간</h2><p className="diary-metric-number">{stats.average===null?'—':stats.average}<span>{stats.average===null?'기록 없음':'분'}</span></p>
          <p className="diary-metric-note">{stats.count? '시작·종료가 있는 주요 식사 '+stats.count+'건':'완료한 주요 식사가 아직 없어요.'}</p></div>
        </div>
        <div className="diary-metric diary-water-metric"><span className="diary-metric-icon"><DiaryIcon name="water"/></span><div>
          <h2>오늘의 수분</h2>
          {summary?<><p className="diary-metric-number">{amount(summary.total)}<span>mL</span></p>
            <p className="diary-metric-note">{summary.target===null?'목표 적용 시작 전': '목표 '+amount(summary.target)+'mL'} · {summary.total===null?'용량 기록 없음':'추정량 포함'}</p>
            {summary.total!==null&&summary.target!==null&&<progress value={Math.min(summary.total,summary.target)} max={summary.target} aria-label="추정량을 포함한 수분 목표 진행량"/>}
          </>:waterResult.error?<div role="alert"><p>{waterResult.error}</p><button onClick={waterResult.retry}>다시 불러오기</button></div>:<p role="status">수분 기록을 읽고 있어요.</p>}
          <Link className="diary-inline-link" href={'/review?date='+date+'#water-records'}>수분 기록 관리 <DiaryIcon name="arrow" size={14}/></Link>
        </div></div>
      </section>
      <section className="diary-home-feedback" aria-labelledby="home-feedback-heading">
        <div className="diary-section-heading"><h2 id="home-feedback-heading"><DiaryIcon name="heart" size={20}/>이 날의 총평</h2><span className="diary-small">{review.status==='saved'?'작성된 원문':'미작성'}</span></div>
        {review.feedback?<p className="diary-feedback-excerpt">{review.feedback}</p>:<p className="diary-muted">아직 작성된 총평이 없어요. 기록을 살펴보고 의견을 남겨보세요.</p>}
        <Link className="diary-inline-link" href={'/review?date='+date+'#daily-feedback'}>{review.feedback?'총평 읽고 수정하기':'총평 작성하러 가기'} <DiaryIcon name="arrow" size={16}/></Link>
      </section>
    </div>
    <aside className="diary-home-aside">
      <section className="diary-home-goals" aria-labelledby="home-goals-heading">
        <div className="diary-section-heading"><h2 id="home-goals-heading">함께 이어갈 목표</h2><DiaryIcon name="goal" size={20}/></div>
        <p className="diary-muted diary-small">진행중·유지 목표를 모두 보여드려요.</p>
        {goals?<><ul className="diary-goal-list">{goals.map(goal=><li key={goal.id}><Link href="/review/goals">
          <span className="diary-goal-dot" aria-hidden="true"/><span><strong>{goal.title}</strong><span className="diary-goal-criteria">{goal.criteria||'등록된 실천 기준이 없어요.'}</span></span>
          <span className="diary-goal-state">{goal.status}</span>
        </Link></li>)}</ul>{!goals.length&&<p className="diary-empty-text">진행중이거나 유지 중인 목표가 없어요.</p>}</>
        :goalResult.error?<div className="diary-resource-error" role="alert"><p>{goalResult.error}</p><button onClick={goalResult.retry}>목표 다시 불러오기</button></div>
        :<p className="diary-empty-text" role="status">개선 목표를 읽고 있어요.</p>}
        <Link className="diary-button diary-goals-link" href="/review/goals">전체 목표와 실천 기록 <DiaryIcon name="arrow" size={16}/></Link>
      </section>
      <section className="diary-reflection-links"><span className="diary-eyebrow">기록을 조금 더 길게</span><h2>한 주, 한 달의 식탁</h2><p className="diary-muted">저장된 분석과 총평을 돌아보세요.</p><div>
        <Link href="/review/weekly">주간 분석 <DiaryIcon name="arrow" size={16}/></Link>
        <Link href="/review/monthly">월간 분석 <DiaryIcon name="arrow" size={16}/></Link>
      </div></section>
    </aside>
  </div>;
}
