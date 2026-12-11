'use client';
import Link from 'next/link';
import {NutritionOverview} from './nutrition-overview';
import type {WellnessSummaryView} from '../../lib/wellness-summary';
import {sleepDuration} from './sleep-health';
import {durationText} from '../../lib/wellness-display';
import {formatCaffeine} from '../../lib/wellness-phase2';
import {useHealth} from './health-access';
import {WellnessMetric} from './wellness-ui';
export function HomeWellness({date}:{date:string}) {
 const state=useHealth<WellnessSummaryView>('summary?date='+date),data=state.data;
 const sleep=data?.sleep.data,water=data?.water.data?.days[0],caffeine=data?.phase2.caffeine.data,rhythm=data?.nutrition.data?.rhythm;
 const observed=sleep?.health.observed;
 const value=(error:string|undefined,ready:boolean,result:React.ReactNode)=>error||state.error?'조회 실패':ready?result:'불러오는 중';
 return <section aria-labelledby="home-wellness-heading"><h2 id="home-wellness-heading">오늘의 웰니스 요약</h2>{state.error&&<section className="composition-loading"><h3>오늘의 식사 구성</h3><p role="alert">{state.error}</p><button onClick={state.retry}>다시 불러오기</button></section>}{data?.nutrition.data&&<NutritionOverview onRetry={state.retry} view={data.nutrition.data} experiences={data.phase2.feelings.data?.rows} experienceError={data.phase2.feelings.error}/>}{!data&&!state.error&&<section className="composition-loading" aria-label="식사 구성 불러오기"><h3>오늘의 식사 구성</h3><p role="status">식사 구성과 식후 경험을 불러오는 중이에요.</p></section>}<div className="home-wellness-grid">
 <Link href={'/review?date='+date+'#meal-summary'}><WellnessMetric label="평균 식사시간" value={value(data?.nutrition.error,!!rhythm,durationText(rhythm?.average))} note={rhythm?'유효 주식사 '+rhythm.valid+'건':undefined}/></Link>
 <Link href={'/review?date='+date+'#water-records'}><WellnessMetric tone="water" label="오늘의 수분" value={value(data?.water.error,!!data,water?.total==null?'미기록':water.total+'mL')} note={water?.target?'목표 '+water.target+'mL · 추정량 포함':undefined}>{water?.total!=null&&water.target!=null&&<progress max={water.target} value={Math.min(water.total,water.target)} aria-label="추정량 포함 수분 진행량"/>}</WellnessMetric></Link>
 <Link href={'/review?date='+date+'#caffeine-records'}><WellnessMetric tone="caffeine" label="음료 카페인" value={value(data?.phase2.caffeine.error,!!caffeine,!caffeine?.count?'미기록':caffeine.includingEstimated===null?'미확인':formatCaffeine(caffeine.includingEstimated)+'mg')} note={caffeine?caffeine.count+'음료 · 미확인 '+caffeine.unknown+'건':undefined}/></Link>
 <Link href={'/review?date='+date+'#sleep-records'}><WellnessMetric tone="sleep" label={observed?.average!=null?'건강 관측 수면':sleep?.health?.average!=null?'실제 수면':'기록된 체류 간격'} value={value(data?.sleep.error,!!sleep,observed?.average!=null?sleepDuration(observed.average):sleep?.health?.average!=null?sleepDuration(sleep.health.average):durationText(sleep?.intervalAverage))} note={observed?.average!=null?'Apple 건강 · 부분 측정 '+observed.partialDays+'일 · 기기 미확인 '+observed.unverifiedDays+'일':sleep?sleep.health?.average!=null?'완료 측정 '+sleep.health.measuredDays+'일 · 직접 입력 '+sleep.health.manualDays+'일 · '+(sleep.health.targetSuggested?'제안 목표 ':'목표 ')+sleep.health.targetMinutes+'분':sleep.health?.partialDays?'부분 측정 '+sleep.health.partialDays+'일 · 실제 수면 통계 제외':sleep.nightCount+'야간 기록 · 만족도 '+(sleep.satisfactionAverage===null?'미기록':sleep.satisfactionAverage.toFixed(1)+'/5'):undefined}>{observed?.average==null&&sleep?.health?.average!=null&&<progress max={sleep.health.targetMinutes} value={Math.min(sleep.health.average,sleep.health.targetMinutes)} aria-label={sleep.health.targetSuggested?'제안 수면 목표 대비 실제 수면':'설정 수면 목표 대비 실제 수면'}/>}</WellnessMetric></Link>
 </div></section>;
}
