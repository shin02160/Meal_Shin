'use client';

import { Disclosure } from './disclosure';
import { DiaryIcon } from './diary-ui';
import { useEffect, useState } from 'react';
import type { DashboardRange } from '../../lib/goal-dashboard';
import type { PeriodType } from '../../lib/period';
import type { WaterPeriodView } from '../../lib/water-summary';
import { waterTargetFor } from '../../lib/water-config';
import { MetricCard,AnalysisStatus } from './[view]/analysis-ui';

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
  if(compact) {
    const from=current?.days[0]?.day,target=from?waterTargetFor(from):null;
    return <MetricCard title="수분 기록" value={!active?'조회 중':active.error?'오류':current?.recordedDays?Number((current.confirmed+current.estimated).toFixed(1)).toLocaleString('ko-KR'):'—'} unit={current?.recordedDays?'mL':undefined}
      summary={<>{!active&&<p role="status">수분 기록을 불러오는 중입니다.</p>}{active?.error&&<><p role="alert">{active.error}</p><button onClick={()=>setRetry(value=>value+1)}>다시 불러오기</button></>}{current&&<><p>기록 합계 · 용량 기록 {current.recordedDays}/{current.eligibleDays}일</p><p>{target?'적용 '+target.from.slice(5).replace('-','/')+'부터':'목표 적용 전'}</p></>}</>}
      status={active?.error?<AnalysisStatus tone="error">오류</AnalysisStatus>:current?<AnalysisStatus tone={current.recordedDays?'provisional':'unknown'}>{current.eligibleDays===0?'적용 전':current.recordedDays?'판단 보류':'미기록'}</AnalysisStatus>:undefined}>
      {current&&<><p>확인 {ml(current.confirmed)} · 추정 {ml(current.estimated)} · 미확인 용량 {current.unknown}건</p>
        <p>물·탄산수 {ml(current.water)} · 기타 적격 음료 {ml(current.other)}</p>
        <p>적용일 이후 적격 음료 기록의 합계이며 주간 평균이나 하루 전체 섭취량을 뜻하지 않습니다. 미기록은 0mL나 실패가 아닙니다.</p>
        {target&&<p>목표 {ml(target.amount)}/일 · 평가 가능 {current.evaluable}일</p>}
        {current.eligibleDays===1&&current.recordedDays===1&&target&&<p>기록상 {Math.round((current.confirmed+current.estimated)/target.amount*1000)/10}% · 추정 포함, 달성 확정 아님</p>}
        <p>기록일 평균 {ml(current.average)} · 확인량으로 목표에 도달한 날만 판정 가능합니다.</p>
        <ul>{current.days.map(day=><li key={day.day}>{day.day} · 확인 {ml(day.confirmed)} · 추정 {ml(day.estimated)} · {day.total===null?'용량 미확인':day.status}</li>)}</ul>
      </>}
    </MetricCard>;
  }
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
