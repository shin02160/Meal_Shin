'use client';
import {SleepManagement} from './sleep-management';
import {MeasuredSleepDetails,SleepEffective,SleepSyncGuide} from './sleep-health';
import {Disclosure} from './disclosure';
import {useSleepData} from './sleep-health-resource';
import type {Section} from '../../lib/wellness-contracts';
import type {readSleep} from '../../lib/wellness-overview';
import {diaryClock} from '../../lib/diary-display';
import {notionDay} from '../../lib/date';
import {durationText} from '../../lib/wellness-display';
import {WellnessSection,WellnessMetric} from './wellness-ui';
export type SleepData=Section<Awaited<ReturnType<typeof readSleep>>>;
export function sleepClock(at:string|null,day:string) {
 if(!at)return '미기록';
 if(!at.includes('T'))return '시각 미기록';
 return (notionDay(at)<day?'전날 ':'')+diaryClock.format(new Date(at));
}
export function SleepContent({data,date}:{data:NonNullable<SleepData['data']>;date?:string}) {
 const selected=data.rows.filter(row=>row.day===(date??data.health.days.at(-1)?.day));
 return <>{!selected.length?<p>이 날짜에 기상한 수면 기록이 없어요.</p>:selected.map(row=><article className="health-record" key={row.id}>
  <SleepEffective row={row}/>{!row.measured&&<p className="sleep-clock">{row.measured&&<>직접 입력 취침·기상 · </>}{row.nap?'낮잠 · ':''}{sleepClock(row.bed,row.day)} → {sleepClock(row.wake,row.day)}</p>}
  {row.measured?<SleepManagement row={row} rows={data.rows}/>:<div className="wellness-metrics"><WellnessMetric tone="sleep" label="실제 수면" value={durationText(row.actual)}/><WellnessMetric tone="sleep" label="수면 만족도" value={row.satisfaction===null?'응답 없음':row.satisfaction+' / 5'}/></div>}
  <Disclosure title="수면 단계·측정 상세"><MeasuredSleepDetails row={row}/></Disclosure><Disclosure title="수면 상세"><p>직접 입력 취침·기상 {sleepClock(row.bed,row.day)} → {sleepClock(row.wake,row.day)} · 기록상 간격 {durationText(row.interval)}</p><p>직접 입력 실제 수면 {durationText(row.actual)} · 취침~기상은 실제 수면 시간과 달라요.</p><p>기록 정확도: {row.accuracy}</p>{row.awakenings!==null&&<p>중간 각성 {row.awakenings}회</p>}{row.memo&&<p className="health-original">{row.memo}</p>}{row.issues.map(issue=><p className="error" key={issue}>{issue}</p>)}</Disclosure>
 </article>)}<Disclosure title="수면 집계 안내"><p>직접 입력은 기존 한국 시간, 자동 측정은 측정 당시 현지 기상일에 표시해요. 낮잠·겹치는 구간·시간 오류는 야간 평균에서 제외합니다. 미기록은 0분이 아니에요.</p></Disclosure><SleepSyncGuide/></>;
}
export function SleepPanel({date}:{date:string}) {
 const state=useSleepData(date);
 return <WellnessSection id="sleep-records" number="04" title="수면 기록" tone="sleep"><>{state.error&&<div><p role="alert" className="error">{state.error}</p><button onClick={state.retry}>다시 불러오기</button>{state.data&&<p className="diary-small">아래는 마지막으로 확인한 기록입니다. 새 동기화 성공을 뜻하지 않습니다.</p>}</div>}{state.data?<SleepContent data={state.data} date={date}/>:!state.error&&<p role="status">수면 기록을 불러오는 중입니다.</p>}</></WellnessSection>;
}
