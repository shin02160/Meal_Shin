'use client';
import Link from 'next/link';
import type {WellnessSummaryView} from '../../lib/wellness-summary';
import {durationText} from '../../lib/wellness-display';
import {formatCaffeine} from '../../lib/wellness-phase2';
import {useHealth} from './health-access';
import {WellnessMetric} from './wellness-ui';
export function HomeWellness({date}:{date:string}) {
 const state=useHealth<WellnessSummaryView>('summary?date='+date),data=state.data;
 const sleep=data?.sleep.data,water=data?.water.data?.days[0],caffeine=data?.phase2.caffeine.data,rhythm=data?.nutrition.data?.rhythm;
 const value=(error:string|undefined,ready:boolean,result:React.ReactNode)=>error?'조회 실패':ready?result:'불러오는 중';
 return <section aria-labelledby="home-wellness-heading"><h2 id="home-wellness-heading">오늘의 웰니스 요약</h2>{state.error&&<p role="alert">{state.error}<button onClick={state.retry}>다시 불러오기</button></p>}<div className="home-wellness-grid">
 <Link href={'/review?date='+date+'#meal-summary'}><WellnessMetric label="평균 식사시간" value={value(data?.nutrition.error,!!rhythm,durationText(rhythm?.average))} note={rhythm?'유효 주식사 '+rhythm.valid+'건':undefined}/></Link>
 <Link href={'/review?date='+date+'#water-records'}><WellnessMetric tone="water" label="오늘의 수분" value={value(data?.water.error,!!data,water?.total==null?'미기록':water.total+'mL')} note={water?.target?'목표 '+water.target+'mL · 추정량 포함':undefined}>{water?.total!=null&&water.target!=null&&<progress max={water.target} value={Math.min(water.total,water.target)} aria-label="추정량 포함 수분 진행량"/>}</WellnessMetric></Link>
 <Link href={'/review?date='+date+'#caffeine-records'}><WellnessMetric tone="caffeine" label="음료 카페인" value={value(data?.phase2.caffeine.error,!!caffeine,!caffeine?.count?'미기록':caffeine.includingEstimated===null?'미확인':formatCaffeine(caffeine.includingEstimated)+'mg')} note={caffeine?caffeine.count+'음료 · 미확인 '+caffeine.unknown+'건':undefined}/></Link>
 <Link href={'/review?date='+date+'#sleep-records'}><WellnessMetric tone="sleep" label="취침~기상" value={value(data?.sleep.error,!!sleep,durationText(sleep?.intervalAverage))} note={sleep?sleep.nightCount+'야간 기록 · 만족도 '+(sleep.satisfactionAverage===null?'미기록':sleep.satisfactionAverage.toFixed(1)+'/5'):undefined}/></Link>
 </div></section>;
}
