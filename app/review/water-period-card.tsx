'use client';

import { Disclosure } from './disclosure';
import { DiaryIcon } from './diary-ui';
import { useEffect, useState } from 'react';
import type { DashboardRange } from '../../lib/goal-dashboard';
import type { PeriodType } from '../../lib/period';
import type { WaterPeriodView } from '../../lib/water-summary';

const ml = (value:number|null) => value===null ? '—' : value.toLocaleString('ko-KR',{maximumFractionDigits:1})+'mL';
const pct = (value:number|null) => value===null ? '—' : value+'%';
export function WaterPeriodCard({type,periodKey,range,reference,refreshKey=0,compact=false}:{
  type?:PeriodType;periodKey?:string;range?:DashboardRange;reference?:string;refreshKey?:number;compact?:boolean;
}) {
  const [retry,setRetry]=useState(0);
  const query=range ? 'range='+range+'&date='+reference : 'type='+type+'&key='+periodKey;
  const key=query+':'+refreshKey+':'+retry;
  const [result,setResult]=useState<{key:string;data?:WaterPeriodView;error?:string}>();
  const active=result?.key===key ? result : undefined;
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/water/summary?'+query,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok) throw new Error(body.error);
      if(!controller.signal.aborted) setResult({key,data:body});
    }).catch(error=>{if(!controller.signal.aborted) setResult({key,error:error instanceof Error ? error.message : '수분 통계를 불러오지 못했습니다.'});});
    return ()=>controller.abort();
  },[key,query]);
  const current=active?.data?.current;
  if(compact) return <section className="review-metric review-water" aria-label="수분 기록">
    <h3>수분 기록</h3>
    {!active&&<p role="status">수분 기록을 불러오는 중입니다.</p>}
    {active?.error&&<><p role="alert">{active.error}</p><button onClick={()=>setRetry(value=>value+1)}>다시 불러오기</button></>}
    {current&&<><p className="review-value">{current.recordedDays?ml(current.confirmed+current.estimated):'—'}</p>
      <p>확인 {ml(current.confirmed)} · 추정 {ml(current.estimated)}</p>
      <p>용량 기록 {current.recordedDays}/{current.eligibleDays}일 · 목표 1,000mL/일 (11/29부터)</p>
      <p>{current.eligibleDays===0?'목표 적용 전':current.recordedDays?'적격 음료 기록 합계 · 하루 전체 섭취량은 미확인':'미기록은 0mL나 실패를 뜻하지 않습니다.'}</p>
      <Disclosure title="일별 수분 근거"><ul>{current.days.map(day=><li key={day.day}>{day.day} · 확인 {ml(day.confirmed)} · 추정 {ml(day.estimated)} · {day.total===null?'용량 미확인':day.status}</li>)}</ul></Disclosure>
    </>}
  </section>;
  return <section className="panel water-period-card period-stack" aria-label="기간별 수분 통계">
    <div className="hydration-heading"><DiaryIcon name="water"/><h2>수분 섭취 통계</h2></div>
    {!active && <p role="status">수분 통계를 불러오는 중입니다.</p>}
    {active?.error && <><p className="error" role="alert">{active.error}</p><button onClick={()=>setRetry(value=>value+1)}>수분 통계 다시 불러오기</button></>}
    {current && <>
      <p>{current.start} ~ {current.end} · 목표 적용 {current.eligibleDays}일</p>
      <dl className="report-metrics">
        <div><dt>기록일 평균</dt><dd>{ml(current.average)}</dd></div>
        <div><dt>용량 기록 커버리지</dt><dd>{pct(current.coverage)}</dd><p>{current.recordedDays}/{current.eligibleDays}일</p></div>
        <div><dt>확인량 합계</dt><dd>{ml(current.confirmed)}</dd></div>
        <div><dt>추정량 합계</dt><dd>{ml(current.estimated)}</dd></div>
      </dl>
      {current.eligibleDays===0 && <p>목표 적용 전이거나 아직 집계할 날짜가 없습니다.</p>}
      {!current.recordedDays && <p>용량이 확인된 수분 기록이 없습니다. 미기록일은 0mL나 실패로 계산하지 않습니다.</p>}
      <Disclosure className="period-disclosure" title={<>수분 상세 통계</>}>
        <p>기록 존재 {current.logDays}일 · 비교 가능 여부 {current.comparable?'평일·주말 기록 있음 (잠정 비교)':'평일·주말 기록 부족'}</p>
        <p>평가 가능일 {current.evaluable}일 · 달성 {current.achieved}일 · 달성률 {pct(current.achievementRate)}</p>
        <p>확인량으로 목표에 도달한 날만 평가 가능합니다. 하루 기록 완료 정보가 없어 미달성은 자동 판정하지 않습니다.</p>
        <p>물·탄산수 {ml(current.water)} ({pct(current.waterShare)}) · 기타 비알코올 음료 {ml(current.other)} · 미확인 {current.unknown}건</p>
        <p>시간대별 · 오전 {ml(current.buckets.morning)} / 오후 {ml(current.buckets.afternoon)} / 저녁 {ml(current.buckets.evening)}</p>
        <p>평일 기록일 평균 {ml(current.weekdayAverage)} · 주말 기록일 평균 {ml(current.weekendAverage)}</p>
        {active!.data!.previous.average===null?<p>비교할 이전 기간의 용량 기록이 없습니다.</p>:<p>직전 동일 길이 기간 평균 {ml(active!.data!.previous.average)}{active!.data!.averageChange!==null&&' · 평균 변화 '+ml(active!.data!.averageChange)}</p>}
        <ul>{current.days.map(day=><li key={day.day}>{day.day} · 확인 {ml(day.confirmed)} · 추정 {ml(day.estimated)} · {day.total===null ? '미기록 또는 용량 미확인' : day.status}</li>)}</ul>
      </Disclosure>
    </>}
  </section>;
}
