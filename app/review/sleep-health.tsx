'use client';
import {useState} from 'react';
import type {SleepEpisode} from '../../lib/wellness-contracts';
import type {MeasuredSleep} from '../../lib/sleep-health-contracts';
import type {sleepHealthSummary} from '../../lib/sleep-health-summary';
import {sleepLocalISO} from '../../lib/sleep-health-normalize';
import {Disclosure} from './disclosure';
const names={core:'코어',deep:'깊은 수면',rem:'REM',asleepUnspecified:'단계 미분류',awake:'각성',gap:'미측정 공백'};
export function sleepDuration(value:number|null|undefined){if(value==null)return '미측정';const total=Math.round(value);return (total>=60?Math.floor(total/60)+'시간 ':'')+(total%60)+'분';}
export function measuredClock(at:string,zone:string){try{return sleepLocalISO(Date.parse(at),zone).slice(0,16).replace('T',' ');}catch{return '시각 확인 필요';}}
export function SleepStages({row}:{row:MeasuredSleep}){
 const [selected,setSelected]=useState<number|null>(null),segments=row.timeline.segments;
 const active=selected===null?null:segments[selected];
 const start=Date.parse(row.measuredStart),end=Date.parse(row.measuredEnd),x=(at:string)=>(Date.parse(at)-start)/(end-start)*1000;
 if(!Number.isFinite(start)||end<=start||!segments.length)return <p>측정 구간을 확인할 수 없습니다.</p>;
 const lanes=['awake','rem','core','deep','asleepUnspecified','gap'];
 return <figure className="sleep-stages"><svg viewBox="0 0 1000 150" role="img" aria-label="실제 시간축의 수면 단계. 구간별 시작·종료와 미측정 공백은 아래 텍스트 목록에서 확인할 수 있습니다.">{segments.map((s,i)=><g key={i} className={'sleep-stage-'+s.stage}>{i>0&&<line className="sleep-stage-join" x1={x(s.start)} x2={x(s.start)} y1={lanes.indexOf(segments[i-1].stage)*24+12} y2={lanes.indexOf(s.stage)*24+12}/>}<line className="sleep-stage-boundary" x1={x(s.start)} x2={x(s.end)} y1={lanes.indexOf(s.stage)*24+12} y2={lanes.indexOf(s.stage)*24+12}/><line className="sleep-stage-value" x1={x(s.start)} x2={x(s.end)} y1={lanes.indexOf(s.stage)*24+12} y2={lanes.indexOf(s.stage)*24+12}/></g>)}</svg>
 <div className="sleep-stage-axis"><span>{measuredClock(row.measuredStart,row.timeZone)}</span><span>{measuredClock(row.measuredEnd,row.timeZone)}</span></div>
 <figcaption><span className="sleep-legend">{lanes.map(stage=><span key={stage}><i className={'sleep-stage-'+stage} aria-hidden="true"/>{names[stage as keyof typeof names]}</span>)}</span><small>측정 시간대 {row.timeZone} · 공백은 각성으로 합산하지 않습니다.</small></figcaption>
 <Disclosure title="수면 단계 구간 선택"><ul className="sleep-segment-list">{segments.map((s,i)=><li key={i}><button type="button" aria-pressed={selected===i} onClick={()=>setSelected(i)}>{names[s.stage]} · {measuredClock(s.start,row.timeZone)} → {measuredClock(s.end,row.timeZone)} · {sleepDuration((Date.parse(s.end)-Date.parse(s.start))/60000)}</button></li>)}</ul></Disclosure>
 {active&&<p role="status">선택한 구간: {names[active.stage]} · {measuredClock(active.start,row.timeZone)} → {measuredClock(active.end,row.timeZone)}</p>}
 </figure>;
}
export function MeasuredSleepDetails({row}:{row:SleepEpisode}){
 const m=row.measured;
 if(!m)return <>{row.measurementIssues?.length?row.measurementIssues.map(message=><p className="error" key={message}>{message}</p>):<p className="diary-small">Apple 건강 미연동 · 직접 입력 기록을 유지합니다.</p>}</>;
 return <div className="sleep-health-details"><p><span className="pill">수집 경로: Apple 건강</span> <span className="pill">{m.deviceVerification==='unverified'?'측정 기기 미확인 · 검증 대기':m.source}</span> <span className="pill">{m.syncState==='complete'?'완료':'부분 측정'}</span></p>
 <p>측정 수면 시작 {measuredClock(m.measuredStart,m.timeZone)} → 종료 {measuredClock(m.measuredEnd,m.timeZone)}</p>
 <dl className="health-values"><div><dt>측정 실제 수면{m.syncState==='partial'?' · 관측 소계':''}</dt><dd>{sleepDuration(m.metrics.asleepMinutes)}</dd></div><div><dt>측정 각성</dt><dd>{sleepDuration(m.metrics.awakeMinutes)} · {m.metrics.awakeningCount===null?'횟수 미측정':m.metrics.awakeningCount+'회'}</dd></div><div><dt>수면 효율</dt><dd>{m.metrics.efficiencyPercent===null?'미측정':m.metrics.efficiencyPercent.toFixed(1)+'%'}</dd></div><div><dt>단계 미분류</dt><dd>{sleepDuration(m.metrics.unspecifiedMinutes)}</dd></div></dl>
 <p className="diary-small">코어 {sleepDuration(m.metrics.coreMinutes)} · 깊은 수면 {sleepDuration(m.metrics.deepMinutes)} · REM {sleepDuration(m.metrics.remMinutes)}. 표시한 분은 반올림되어 단계별 합과 차이가 날 수 있습니다.</p>
 {m.syncState==='partial'&&<p>관측된 구간만 표시합니다. 0분 단계도 전체 밤의 0을 뜻하지 않으며, 건강 데이터의 관측 분석에 반영하며 완료 측정·직접 입력 통계와 구분합니다.</p>}
 <SleepStages key={row.syncedAt??m.measuredEnd} row={m}/><p className="diary-small">{m.deviceVerification==='unverified'?'기록된 동기화':'마지막 정상 동기화'} {row.syncedAt?measuredClock(row.syncedAt,m.timeZone):'미확인'} · 처리 상태는 의료적 정확도나 밤 전체의 완전성을 보증하지 않습니다.</p>
 </div>;
}
export function SleepEffective({row}:{row:SleepEpisode}){
 const m=row.measured;
 if(!m)return null;
 return <div className="sleep-effective"><strong>{sleepDuration(m.metrics.asleepMinutes)}</strong><p>{m.syncState==='complete'?m.source+' 완료 측정값':'Apple 건강 · 관측 수면 · 부분 측정'}</p>{m.syncState==='complete'&&row.actual!==null&&Math.abs(m.metrics.asleepMinutes-row.actual)>.001&&<p className="diary-small">직접 입력 실제 수면 {sleepDuration(row.actual)}과 차이 {Math.round(m.metrics.asleepMinutes-row.actual)}분. 원본 입력값은 유지합니다.</p>}</div>;
}
export function SleepObservedPeriod({data}:{data:ReturnType<typeof sleepHealthSummary>['observed']}){
 if(!data.recordedDays)return null;
 return <section className="sleep-health-observed" aria-label="Apple 건강 관측 분석"><h3>Apple 건강 관측 분석</h3>
 <dl className="health-values"><div><dt>관측 수면 평균</dt><dd>{sleepDuration(data.average)}<small>측정 {data.recordedDays}/{data.periodDays}일 · 부분 측정 {data.partialDays}일 · 기기 미확인 {data.unverifiedDays}일</small></dd></div>
 <div><dt>관측 각성 평균</dt><dd>{sleepDuration(data.awake.average)}<small>시간 측정 {data.awake.days}일 · 횟수 {data.awakenings.average===null?'미측정':data.awakenings.average.toFixed(1)+'회'} ({data.awakenings.days}일)</small></dd></div>
 {([['코어',data.core],['깊은 수면',data.deep],['REM',data.rem]] as const).map(([label,metric])=><div key={label}><dt>{label} 관측 평균</dt><dd>{sleepDuration(metric.average)}<small>측정 {metric.days}일</small></dd></div>)}
 <div><dt>수면 효율 평균</dt><dd>{data.efficiency.average===null?'미측정':data.efficiency.average.toFixed(1)+'%'}<small>inBed 기반 측정 {data.efficiency.days}일</small></dd></div></dl>
 <p className="diary-small">가져온 구간의 소계로 분석합니다. 검증 대기 자료도 포함하며 밤 전체의 수면 시간·목표 달성을 확정하지 않습니다. 미측정 날짜는 평균에서 제외하고 복수 기록은 자동 합산하지 않습니다.</p>
 </section>;
}
export function SleepHealthPeriod({data}:{data:ReturnType<typeof sleepHealthSummary>}){
 return <div className="sleep-health-period"><SleepObservedPeriod data={data.observed}/><h3>완료 측정·직접 입력 · 현지 기상일 기준</h3><dl className="health-values"><div><dt>실제 수면 평균</dt><dd>{sleepDuration(data.average)}<small>완료 측정 {data.measuredDays}일 · 직접 입력 {data.manualDays}일</small></dd></div><div><dt>기록률</dt><dd>{data.validDays}/{data.periodDays}일<small>{data.coverage===null?'미확인':data.coverage.toFixed(1)+'%'} · 기기 미확인 {data.unverifiedDays}일 · 부분 측정 {data.partialDays}일 · 누락 {data.missingDays}일</small></dd></div><div><dt>{data.targetSuggested?'제안 목표':'설정 목표'} {sleepDuration(data.targetMinutes)} 달성률</dt><dd>{data.achievementRate===null?'미평가':data.achievementRate.toFixed(1)+'%'}<small>{data.achievedDays}/{data.validDays} 유효일 · 기록률과 별개</small></dd></div><div><dt>직접 입력 만족도 평균</dt><dd>{data.satisfactionAverage===null?'미기록':data.satisfactionAverage.toFixed(1)+' / 5'}<small>응답 {data.satisfactionDays}일</small></dd></div></dl>
 <p className="diary-small">완료·유효한 측정 실제 수면 → 직접 입력 실제 수면 순서입니다. 취침~기상 간격은 실제 수면으로 대체하지 않아요. 중복 날짜는 자동 합산하지 않습니다.</p>
 <Disclosure title="현지 날짜별 실제 수면·출처"><ul>{data.days.map(d=><li key={d.day}>{d.day} · {sleepDuration(d.actual)} · {d.source??(d.partial?'부분 측정만 있음':'미기록')}{d.unverified?' · 측정 기기 미확인 · 검증 대기':''}{d.conflict?' · 복수 기록 확인 필요':''} · {d.timeZone}</li>)}</ul></Disclosure>
 <Disclosure title="수면 단계·효율 요약">{data.stageRatios?<p>동일한 완료 Watch 표본 {data.stageDays}일: 코어 {data.stageRatios.core.toFixed(1)}% · 깊은 수면 {data.stageRatios.deep.toFixed(1)}% · REM {data.stageRatios.rem.toFixed(1)}% · 미분류 {data.stageRatios.unspecified.toFixed(1)}%</p>:<p>완료된 Watch 단계 기록이 3일 이상일 때 같은 표본으로 단계 비율을 표시합니다. 현재 {data.stageDays}일입니다.</p>}<p>유효한 inBed 기반 효율 평균 {data.efficiencyAverage===null?'미측정':data.efficiencyAverage.toFixed(1)+'%'}</p></Disclosure>
 </div>;
}
export function SleepSyncGuide(){return <Disclosure title="iPhone 단축어 수면 연동 안내"><p>웹에서 Apple 건강을 직접 읽지 않습니다. iPhone에서 건강 데이터 읽기 권한을 허용한 단축어를 수동 실행해 주세요.</p><p>데이터 없음 또는 권한 확인이 필요한 경우 건강 앱의 수면·출처와 Watch 동기화 상태를 확인하고 다시 실행하세요. 기존 기록은 유지됩니다.</p><p>기존 만족도·메모·취침/기상은 Notion 수동 입력으로 관리하며 자동 수집이 덮어쓰지 않습니다. 연결 전에는 미연동 상태입니다.</p></Disclosure>;}
