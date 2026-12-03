'use client';
import Link from 'next/link';
import {useState} from 'react';
import {DiaryDateNavigator} from './diary-ui';
import {periodFor,periodKey} from '../../lib/period';
import {useHealth,HealthState} from './health-access';
import {Phase2Content} from './phase2-health';
import {Disclosure} from './disclosure';
import {MeasuredSleepDetails,SleepHealthPeriod} from './sleep-health';
import {SleepInterval} from './sleep-interval';
import {displayNumber} from './nutrition-panel';
import type {WellnessView} from '../../lib/wellness-overview';
export function WellnessScreen({initialDate,today,initialMode='day'}:{initialDate:string;today:string;initialMode?:'day'|'weekly'|'monthly'}) {
 const [date,setDate]=useState(initialDate),[mode,setMode]=useState(initialMode);
 const period=mode==='day'?{start:date,end:date}:periodFor(mode,periodKey(mode,date));
 const query=mode==='day'?'date='+date:'type='+mode+'&key='+periodKey(mode,date);
 const state=useHealth<WellnessView>('overview?'+query);
 function navigate(day:string,nextMode=mode){setDate(day);setMode(nextMode);const params=new URLSearchParams({date:day,mode:nextMode});window.history.replaceState(window.history.state,'','/review/wellness?'+params);}
 const data=state.data;
 return <div className="wellness-page">
  <header className="diary-page-heading"><div><p className="diary-eyebrow">My wellness notes</p><h1>Wellness 기록</h1><p className="diary-muted">식사와 일상 기록을 함께 돌아보세요.</p></div><DiaryDateNavigator date={date} maxDate={today} minDate="1901-01-02" inputId="wellness-date" onChange={day=>navigate(day)}/></header>
  <nav className="health-period-modes" aria-label="Wellness 조회 단위">{(['day','weekly','monthly'] as const).map(value=><button key={value} aria-pressed={value===mode} onClick={()=>navigate(date,value)}>{value==='day'?'일별':value==='weekly'?'주간':'월간'}</button>)}</nav>
  <p className="diary-small">조회 기간 {period.start} ~ {period.end>today?today:period.end} · KST</p>
  <HealthState locked={state.locked} error={state.error} retry={state.retry}>{data?<><button onClick={state.retry}>선택 기간 다시 조회</button>
   <div className="wellness-overview">
    <section className="health-section"><h2>식사 리듬·영양 소계</h2>{data.nutrition.error?<p role="alert">{data.nutrition.error}</p>:data.nutrition.data&&<><dl className="health-values"><div><dt>평균 주식사 시간</dt><dd>{displayNumber(data.nutrition.data.rhythm.average)}분<small>유효 {data.nutrition.data.rhythm.valid}건</small></dd></div><div><dt>연결 식품 열량 소계</dt><dd>{displayNumber(data.nutrition.data.subtotal?.['열량(kcal)'].value)}kcal</dd></div></dl>{data.nutrition.data.nutritionError&&<p role="alert">{data.nutrition.data.nutritionError}</p>}<p className="diary-small">전체 식사 영양이 아니며, 연결되지 않은 항목은 포함하지 않습니다.</p><Link href={'/review?date='+date}>선택일 식사 기록</Link></>}</section>
    <section className="health-section"><h2>수분 섭취</h2>{data.water.error?<p role="alert">{data.water.error}</p>:data.water.data&&<><p>기록일 평균 {displayNumber(data.water.data.average)}mL · 용량 기록 {data.water.data.recordedDays}/{data.water.data.eligibleDays}일</p><p>확인 {displayNumber(data.water.data.confirmed)}mL · 추정 {displayNumber(data.water.data.estimated)}mL</p><p className="diary-small">기존 적격 음료 및 목표 집계 정책을 유지합니다. 미기록은 0mL가 아닙니다.</p></>}</section>
   </div>
   <Phase2Content data={data.phase2}/>
   <section className="health-section"><h2>수면 기록 · 기상일 기준</h2>{data.sleep.error?<p role="alert" className="error">{data.sleep.error}</p>:data.sleep.data&&<>
    <dl className="health-values"><div><dt>기록상 구간 평균</dt><dd>{displayNumber(data.sleep.data.intervalAverage)}분</dd></div><div><dt>사용자 제공 실제 수면 평균</dt><dd>{displayNumber(data.sleep.data.actualAverage)}분<small>실제 수면 응답 {data.sleep.data.actualResponses}건</small></dd></div><div><dt>수면 만족도 평균</dt><dd>{displayNumber(data.sleep.data.satisfactionAverage)} / 5</dd></div><div><dt>야간 기록·미확인 일수</dt><dd>{data.sleep.data.nightCount}건 · {data.sleep.data.missingDays}일<small>낮잠 {data.sleep.data.napCount}건 · 확인 필요 {data.sleep.data.invalid}건</small></dd></div></dl>
    <p className="diary-small">취침~기상은 침대에 있었던 기록상 시간이며 실제 수면과 다릅니다. 낮잠·겹치는 구간·시간 오류는 야간 평균에서 제외합니다.</p>
    {!data.sleep.data.rows.length&&<p>수면 기록 없음</p>}
    {data.sleep.data.health&&<SleepHealthPeriod data={data.sleep.data.health}/>}<SleepInterval days={data.sleep.data.days}/><details><summary>기상일별 수면 구간 · 텍스트 표</summary><table className="health-table"><caption>기상일별 기록상 구간과 실제 수면</caption><thead><tr><th>기상일</th><th>취침→기상</th><th>기록상/실제</th></tr></thead><tbody>{data.sleep.data.days.map(day=><tr key={day.day}><td>{day.day}</td><td>{day.episodes.length?day.episodes.map(row=><p key={row.id}>{row.bed} → {row.wake}</p>):'미기록 · 빈 구간'}</td><td>{day.episodes.map(row=><p key={row.id}>{displayNumber(row.interval)} / {displayNumber(row.actual)}분</p>)}</td></tr>)}</tbody></table></details>
    {data.sleep.data.rows.map(row=><Disclosure key={row.id} title={row.day+' · '+(row.nap?'낮잠':'수면 episode')}><MeasuredSleepDetails row={row}/><p>취침 {row.bed??'기록 없음'} → 기상 {row.wake??'기록 없음'}</p><p>기록상 {displayNumber(row.interval)}분 · 실제 수면 {displayNumber(row.actual)}분 · 만족도 {displayNumber(row.satisfaction)} / 5 · 각성 {displayNumber(row.awakenings)}회</p><p>{row.accuracy}</p><p className="health-original">{row.memo}</p>{row.issues.map(issue=><p className="error" key={issue}>{issue}</p>)}</Disclosure>)}
   </>}</section>
   <section className="health-section"><h2>운동 일정·수행 확인</h2>{data.exercise.error?<p role="alert">{data.exercise.error}</p>:data.exercise.data&&<><p>{data.exercise.data.notice}</p><p>확인된 수행 건수 — · 수행 시간 —</p>{!data.exercise.data.rows.length&&<p>이 기간의 명시적 운동 일정 없음</p>}{data.exercise.data.rows.map(row=><article className="health-record" key={row.id}><h3>{row.name}</h3><p>{row.start} · 일정 상태 {row.status}</p><p>일정상 시간 {displayNumber(row.scheduledMinutes)}분 · 실제 수행 미확인</p></article>)}</>}</section>
   <section className="health-section"><h2>체형 변화 · 강사 피드백 원문</h2>{data.body.error?<p role="alert">{data.body.error}</p>:data.body.data&&<><p>{data.body.data.notice}</p>{!data.body.data.sessions.length&&<p>구조화된 회차별 원문을 찾지 못했습니다. 원본을 확인해 주세요.</p>}{data.body.data.sessions.map(row=><Disclosure key={row.session} title={row.session+'회차 · 촬영일 미확인'}>{row.feedback.map((item,index)=><section key={index}><h3>{item.section}</h3><p className="health-original">{item.text}</p></section>)}</Disclosure>)}</>}</section>
   <section className="health-section"><h2>취침 전 24시간의 카페인 기록</h2>{data.sleepCaffeine.error?<p role="alert">{data.sleepCaffeine.error}</p>:data.sleepCaffeine.data?.length?<ul>{data.sleepCaffeine.data.map(row=><li key={row.sleepId}>{row.day} · 알려진 소계 {displayNumber(row.total)}mg · 미확인 {row.unknown} · 추정 {row.estimated}건 </li>)}</ul>:<p>시간을 연결할 수 있는 수면 기록 없음</p>}<p className="diary-small">날짜만 있는 음료는 시간 분석에서 제외합니다. 미기록을 무섭취로 해석하지 않습니다.</p></section>
   <section className="health-section"><h2>수면과 전날 기록 연결</h2>{data.sleepRelations?.error?<p role="alert">{data.sleepRelations.error}</p>:<Disclosure title="현지 날짜·표본과 관련 기록">{data.sleepRelations?.data?.map(row=><article key={row.sleepId}><h3>{row.sleepDate} 수면 · 전날 {row.previousDay}</h3><p>{row.timeZone} · 카페인 알려진 소계 {displayNumber(row.caffeine.knownTotal)}mg · 미확인 {row.caffeine.unknown}건 · 마지막 기록 {row.caffeine.lastRecordedAt??'미확인'}</p><p>수분 알려진 소계 {displayNumber(row.water.knownTotal)}mL · 운동 일정 {row.exercise.scheduledCount}건(수행 미확인) · 기상 후 컨디션 응답 {row.afterWake.responses}건</p><p className="diary-small">{row.notice}</p></article>)}</Disclosure>}</section>
   <section className="health-section"><h2>기록에서 살펴볼 관찰</h2>{data.exercise.data&&!data.exercise.data.linked&&<p className="diary-small">운동 수행 확인 원본이 미연결되어 운동 수행일과 식사시간의 비교는 보류합니다.</p>}{data.patterns.map(row=><article className="health-record" key={row.title}><h3>{row.title}</h3><p>{row.status}</p><p>{row.groupA}: {row.countA}건 · {row.groupB}: {row.countB}건 · 누락/제외 {row.missing}건</p>{row.status==='관찰'&&<p>그룹별 관찰 평균 {displayNumber(row.averageA)} / {displayNumber(row.averageB)} · 만족도는 점수, 컨디션은 선택 빈도(0~1)입니다.</p>}<p>추정 관측 {row.estimated}건 · {row.estimatedRatio===null?'비율 미확인':displayNumber(row.estimatedRatio*100)+'%'}</p><p className="diary-small">{row.orderNotice} {row.limitation}</p><details><summary>관찰 근거 날짜·원본</summary>{row.observations.map((item,index)=><p key={index}>{item.day} · {item.value} </p>)}</details></article>)}</section>
   <section className="health-section"><h2>기존 목표·강사 방향에 근거한 실천 제안</h2>{data.goalEvidence?.error&&<p className="diary-small">기존 목표 근거는 조회하지 못했습니다. 확인된 다른 원본만 표시합니다.</p>}<p className="diary-small">새 목표를 자동 등록하거나 기존 목표·평가를 바꾸지 않습니다. 촬영일이 없는 근거는 날짜를 추정하지 않습니다.</p>{data.suggestions.length?data.suggestions.map((row,index)=><p key={index}>{index+1}. {row.text} · 근거일 {row.date??'미확인'} </p>):<p>날짜·원본으로 확인할 제안 근거가 아직 없습니다.</p>}<Link href="/review/goals">기존 개선 목표 확인</Link></section>
   <p className="diary-small">마지막 조회 {data.fetchedAt} · 읽기 전용 · 새 기록은 선택 사항입니다.</p>
  </>:undefined}</HealthState>
 </div>;
}
