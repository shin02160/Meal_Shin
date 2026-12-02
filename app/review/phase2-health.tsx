'use client';
import Link from 'next/link';
import {createContext,useContext,type ReactNode} from 'react';
import type {Phase2View} from '../../lib/wellness-store';
import type {Feeling} from '../../lib/wellness-contracts';
import {useHealth,HealthState} from './health-access';
import {displayNumber} from './nutrition-panel';
import {diaryClock} from '../../lib/diary-display';
import {Disclosure} from './disclosure';
import {WellnessSection} from './wellness-ui';
import {formatCaffeine} from '../../lib/wellness-phase2';
const Phase2Context=createContext<ReturnType<typeof useHealth<Phase2View>>|null>(null);
export function DayPhase2Provider({date,children}:{date:string;children:ReactNode}) {
 const state=useHealth<Phase2View>('phase2?date='+date);
 return <Phase2Context.Provider value={state}>{children}</Phase2Context.Provider>;
}
export function FeelingRecord({row}:{row:Feeling}) {
 return <article className="health-record"><h4>식후 컨디션</h4>
  <dl className="health-values"><div><dt>포만감</dt><dd>{row.fullness??'기록 없음'}</dd></div><div><dt>만족도</dt><dd>{row.satisfaction===null?'기록 없음':<span aria-label={'만족도 '+row.satisfaction+'점, 5점 만점'}>{'★'.repeat(row.satisfaction)}{'☆'.repeat(5-row.satisfaction)} · {row.satisfaction}/5</span>}</dd></div></dl>
  <p>컨디션: {row.conditions.length?row.conditions.join(' · '):'기록 없음'}</p><p>식후 활동: {row.activity}{row.activityKinds.length?' · '+row.activityKinds.join(' · '):''}{row.activityMinutes===null?'':' · '+row.activityMinutes+'분'}</p>
  <Disclosure title="식사 컨디션·식후 활동 상세">{row.memo&&<p className="health-original">{row.memo}</p>}
  <div className="health-activity">
    <p>{row.activity==='미기록'?'활동 여부 미확인':row.activity}</p>
    {(row.activity==='활동함'||row.activityKinds.length||row.activityStart||row.activityMinutes!==null||row.activityMemo)&&<dl className="health-values"><div><dt>종류</dt><dd>{row.activityKinds.join(' · ')||'기록 없음'}</dd></div><div><dt>사용자 확인 총 시간</dt><dd>{row.activityMinutes===null?'—':row.activityMinutes+'분'}</dd></div><div><dt>시작</dt><dd>{row.activityStart??'기록 없음'}</dd></div><div><dt>메모</dt><dd>{row.activityMemo||'기록 없음'}</dd></div></dl>}
    <p className="diary-small">활동 기록은 별도 운동 수행 건수에 중복 합산하지 않습니다.</p>
  </div>
  {row.at&&<p className="diary-small">평가 시각 {Number.isFinite(Date.parse(row.at))?new Date(row.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'시각 미확인'} · 식사 종료 시각과 다를 수 있습니다.</p>}
  {row.issues.map(issue=><p className="error" key={issue}>{issue}</p>)}
  </Disclosure>
 </article>;
}
export function Phase2Content({data,mealId,caffeineOnly=false,feelingsOnly=false,summaryOnly=false}:{data:Phase2View;mealId?:string;caffeineOnly?:boolean;feelingsOnly?:boolean;summaryOnly?:boolean}) {
 const feelings=data.feelings.data,rows=feelings?.rows.filter(row=>!mealId||row.mealId===mealId)??[],s=feelings?.summary;
 const caffeine=data.caffeine.data;
 return <div className="health-sections">
  {!caffeineOnly&&<section>{!mealId&&<h3>식사 컨디션·식후 활동</h3>}{data.feelings.error?<p role="alert" className="error">{data.feelings.error}</p>:<>
   {!mealId&&s&&<><dl className="health-values"><div><dt>만족도 평균</dt><dd>{displayNumber(s.satisfaction)}{s.satisfaction===null?'':' / 5'}<small>유효 응답 {s.satisfactionResponses}건</small></dd></div><div><dt>컨디션 응답</dt><dd>{s.totalMeals?s.responses+'/'+s.totalMeals+' 주식사':'—'}</dd></div><div><dt>식후 활동률</dt><dd>{s.activityRate===null?'—':displayNumber(s.activityRate*100)+'%'}<small>활동함 {s.active}/{s.activityResponses}회 응답 · 응답 {s.activityResponses}/{s.totalMeals} 주식사</small></dd></div><div><dt>기록된 평균 활동 시간</dt><dd>{displayNumber(s.activityAverage)}{s.activityAverage===null?'':'분'}<small>시간 확인 {s.activityTimeResponses}건</small></dd></div></dl>
   <details><summary>포만감 분포·복수 컨디션 빈도</summary><p>{Object.entries(s.fullness).map(([name,count])=>name+' '+count+'건').join(' · ')}</p><p>{Object.entries(s.conditions).map(([name,count])=>name+' '+count+'건').join(' · ')}</p><p className="diary-small">컨디션 응답 {s.conditionResponses}건 기준 복수 선택 빈도입니다. 비율 합계는 100%를 넘을 수 있습니다.</p></details></>}
   {!rows.length&&<p>미기록</p>}
   {!summaryOnly&&rows.map(row=><div key={row.id}><FeelingRecord row={row}/>{!mealId&&<Link href={'/review?date='+row.day+'&meal='+row.mealId}>관련 식사 보기</Link>}</div>)}
   <Disclosure title="컨디션·활동 집계 안내"><p>주식사 기준 응답 현황입니다. 식후 활동만 기록된 식사도 활동률에 포함합니다. 미기록은 실패나 중립 점수가 아니며, 개별 식품과 증상의 인과관계를 뜻하지 않습니다.</p></Disclosure>
  </>}</section>}
  {!mealId&&!feelingsOnly&&<section>{!caffeineOnly&&<h3>카페인 섭취</h3>}{data.caffeine.error?<p role="alert" className="error">{data.caffeine.error}</p>:caffeine&&<>
   <dl className="health-values"><div><dt>확인 소계</dt><dd>{caffeine.confirmed===null?'미확인':formatCaffeine(caffeine.confirmed)+'mg'}</dd></div><div><dt>추정 포함 소계</dt><dd>{caffeine.includingEstimated===null?'미확인':formatCaffeine(caffeine.includingEstimated)+'mg'}</dd></div><div><dt>카페인 미확인</dt><dd>{caffeine.unknown}음료</dd></div><div><dt>마지막 카페인 섭취</dt><dd>{caffeine.lastCaffeineAt?diaryClock.format(new Date(caffeine.lastCaffeineAt)):'—'}</dd></div></dl>
   {!caffeine.count&&<p>음료 기록 없음 · 카페인 0mg을 뜻하지 않습니다.</p>}
   <Disclosure title="카페인 집계 안내"><p className="diary-small">확인/추정/미확인 카페인을 구분합니다. Water Log만 한 번 집계하며 식품 섭취 기록과 중복 합산하지 않습니다. 수분 목표와 별개이며 국물·주류·음료 외 식품은 제외합니다.</p></Disclosure>
   <details><summary>날짜별 카페인 소계와 시간대별 음료</summary><table className="health-table"><caption>음료 카페인 기록</caption><thead><tr><th>날짜·시각</th><th>음료</th><th>카페인</th><th>정확도</th></tr></thead><tbody>{caffeine.rows.map(row=><tr key={row.id}><td>{row.day} {Number.isFinite(Date.parse(row.at))&&row.at.includes('T')?diaryClock.format(new Date(row.at)):'시각 미확인'}</td><td>{row.name||row.kind}<small>{row.amount===null?"용량 미확인":row.amount+"mL"} · {row.amountAccuracy||"미확인"}</small></td><td>{row.caffeine===null?'—':formatCaffeine(row.caffeine)+'mg'}</td><td>{row.accuracy}</td></tr>)}</tbody></table>
   {caffeine.lastAt&&!caffeine.lastCaffeineAt&&<p>마지막 음료 기록 {diaryClock.format(new Date(caffeine.lastAt))} · 카페인 섭취 시각은 미확인</p>}
   {caffeine.days.map(day=><p key={day.day}>{day.day}: 확인 {day.confirmed===null?'—':formatCaffeine(day.confirmed)+'mg'} · 추정 포함 {day.total===null?'—':formatCaffeine(day.total)+'mg'} · 미확인 {day.unknown} / {day.count}음료</p>)}
   {caffeine.rows.map(row=><p key={row.id}>{row.kind} · {row.basis||'카페인 산정 근거 없음'} {row.issues.join(' ')} </p>)}</details>
  </>}</section>}
 </div>;
}
export function Phase2Panel({query,mealId,caffeineOnly=false,summaryOnly=false}:{query:string;mealId?:string;caffeineOnly?:boolean;summaryOnly?:boolean}) {
 const shared=useContext(Phase2Context);
 const local=useHealth<Phase2View>((caffeineOnly?'caffeine?':'phase2?')+query,!shared||caffeineOnly);
 const state=!caffeineOnly&&shared?shared:local;
 if(mealId&&state.data&&!state.data.feelings.error&&!state.data.feelings.data?.rows.some(row=>row.mealId===mealId))return null;
 const content=<HealthState locked={state.locked} error={state.error} retry={state.retry}>{state.data?<Phase2Content data={state.data} mealId={mealId} caffeineOnly={caffeineOnly} feelingsOnly={!caffeineOnly} summaryOnly={summaryOnly}/>:undefined}</HealthState>;
 return caffeineOnly?<WellnessSection id="caffeine-records" number="03" title="카페인 섭취" tone="caffeine">{content}</WellnessSection>:<section className="health-panel" aria-label="식사 컨디션·식후 활동">{content}</section>;
}
