'use client';
import {useState} from 'react';
import {useHealth,HealthState} from './health-access';
import type {Section} from '../../lib/wellness-contracts';
import type {readSleep} from '../../lib/wellness-overview';
import {diaryClock} from '../../lib/diary-display';
import {displayNumber} from './nutrition-panel';
type SleepData=Section<Awaited<ReturnType<typeof readSleep>>>;
const clock=(at:string|null)=>at&&Number.isFinite(Date.parse(at))&&at.includes('T')?diaryClock.format(new Date(at)):at??'미기록';
export function SleepPanel({date}:{date:string}) {
 const [enabled,setEnabled]=useState(false);
 const state=useHealth<SleepData>('sleep?date='+date,enabled);
 return <details className="period-disclosure health-panel" onToggle={event=>{if(event.currentTarget.open){if(enabled)state.retry();else setEnabled(true);}}}>
  <summary>수면 기록 · 본인 전용</summary>
  {enabled&&<HealthState locked={state.locked} error={state.error||state.data?.error||''} retry={state.retry}>
   {state.data?.data&&<section><h3>{date} 수면 기록</h3><p className="diary-small">KST 기상일 기준 · 전날 밤 취침 기록도 기상한 날짜에 표시합니다.</p>
    {!state.data.data.rows.length&&<p>이 날짜에 기상한 수면 기록이 없습니다.</p>}
    {state.data.data.rows.map(row=><article className="health-record" key={row.id}><h4>{row.nap?'낮잠':'수면'} · {clock(row.bed)} → {clock(row.wake)}</h4>
     <dl className="health-values"><div><dt>기록상 구간</dt><dd>{displayNumber(row.interval)}분</dd></div><div><dt>실제 수면</dt><dd>{row.actual===null?'미기록':displayNumber(row.actual)+'분'}</dd></div><div><dt>수면 만족도</dt><dd>{row.satisfaction===null?'미기록':row.satisfaction+' / 5'}</dd></div></dl>
     <p className="diary-small">취침~기상 구간은 실제 수면 시간과 다릅니다. 기록 정확도: {row.accuracy}</p>{row.memo&&<p className="health-original">{row.memo}</p>}{row.issues.map(issue=><p className="error" key={issue}>{issue}</p>)}
    </article>)}
   </section>}
  </HealthState>}
 </details>;
}
