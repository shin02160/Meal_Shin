'use client';
import type {WellnessSummaryView} from '../../lib/wellness-summary';
import {NutritionOverview} from './nutrition-overview';
import {shiftDate} from '../../lib/date';
import {durationText} from '../../lib/wellness-display';
import {formatCaffeine} from '../../lib/wellness-phase2';
import {useHealth,HealthState} from './health-access';
import {WellnessMetric,MetricTrend} from './wellness-ui';
import {Phase2Content} from './phase2-health';
import {sleepDuration,SleepHealthPeriod} from './sleep-health';
import {SleepInterval} from './sleep-interval';
import {Disclosure} from './disclosure';
export function PeriodWellness({query}:{query:string}) {
 const state=useHealth<WellnessSummaryView>('summary?'+query),d=state.data;
 if(!d)return <section className="period-wellness"><HealthState locked={state.locked} error={state.error} retry={state.retry}/></section>;
 const r=d.nutrition.data?.rhythm,w=d.water.data,c=d.phase2.caffeine.data,s=d.sleep.data,f=d.phase2.feelings.data?.summary;
 const observed=s?.health.observed;
 const days:string[]=[];for(let day=d.start;day<=d.end;day=shiftDate(day,1))days.push(day);
 return <section className="period-wellness" aria-label="기간 웰니스 현황"><h2>일상 속 웰니스</h2><p className="diary-small">현재 공유 기록 기준 · {d.start} ~ {d.end}</p>
 <div className="wellness-metrics">
 <WellnessMetric label="평균 식사시간" value={d.nutrition.error?'조회 실패':durationText(r?.average)} note={'유효 주식사 '+(r?.valid??0)+'건'}/>
 <WellnessMetric label="15분 이상 식사" value={r?.valid?((1-r.fastRatio!)*100).toFixed(1)+'%':'—'} note={r?(r.valid-r.fast)+'/'+r.valid+'회':undefined}/>
 <WellnessMetric tone="water" label="평균 수분" value={d.water.error?'조회 실패':w?.average==null?'미기록':w.average+'mL'} note={w?'용량 기록 '+w.recordedDays+'/'+w.eligibleDays+'일 · 추정 포함':undefined}/>
 <WellnessMetric tone="caffeine" label="음료 카페인 소계 평균" value={d.phase2.caffeine.error?'조회 실패':c?.average==null?'미확인':formatCaffeine(c.average)+'mg'} note={c?'값 확인 '+c.knownDays+'일 · 미확인 음료 '+c.unknown+'건':undefined}/>
 <WellnessMetric tone="sleep" label={observed?.average!=null?'건강 관측 수면 평균':s?.health?.average!=null?'평균 실제 수면':'평균 취침~기상'} value={d.sleep.error?'조회 실패':observed?.average!=null?sleepDuration(observed.average):s?.health?.average!=null?sleepDuration(s.health.average):durationText(s?.intervalAverage)} note={observed?.average!=null?'Apple 건강 '+observed.recordedDays+'/'+observed.periodDays+'일 · 부분 측정 '+observed.partialDays+'일 · 기기 미확인 '+observed.unverifiedDays+'일':s?.health?.average!=null?'완료 측정 '+s.health.measuredDays+'일 · 직접 입력 '+s.health.manualDays+'일 · 유효 '+s.health.validDays+'/'+s.health.periodDays+'일':s?'야간 '+s.nightCount+'건 · 미기록 '+s.missingDays+'일':undefined}/>
 <WellnessMetric tone="goal" label="식후 활동률" value={d.phase2.feelings.error?'조회 실패':f?.activityRate==null?'—':(f.activityRate*100).toFixed(1)+'%'} note={f?'활동함 '+f.active+'/'+f.activityResponses+'회 응답 · 주식사 '+f.totalMeals+'건':undefined}/>
 </div>{d.nutrition.data&&<NutritionOverview onRetry={state.retry} view={d.nutrition.data} period experiences={d.phase2.feelings.data?.rows} experienceError={d.phase2.feelings.error}/>}<div className="wellness-trends">
 {d.nutrition.error?<p role="alert">{d.nutrition.error}</p>:<MetricTrend title="식사시간 추이" unit="분" rows={days.map(day=>{const meals=r?.days.find(row=>row.date===day)?.meals??[];return {day,value:meals.length?meals.reduce((n,row)=>n+row.minutes,0)/meals.length:null,note:'유효 '+meals.length+'식사'};})}/>}
 {d.water.error?<p role="alert">{d.water.error}</p>:<><MetricTrend title="수분 섭취 추이" unit="mL" rows={days.map(day=>{const row=w?.days.find(row=>row.day===day);return {day,value:row?.total??null,note:row?'확인 '+row.confirmed+' · 추정 '+row.estimated+'mL · '+(row.provisional?'잠정 도달':row.status==='달성'?'달성':'미평가'):'목표 적용 전'};})}/><p className="diary-small">수분 목표 달성 {w?.achieved??0}일 · 평가 가능 {w?.evaluable??0}일 · 달성률 {w?.achievementRate==null?'—':w.achievementRate+'%'} · 그 외 미평가</p></>}
 {d.phase2.caffeine.error?<p role="alert">{d.phase2.caffeine.error}</p>:<MetricTrend title="카페인 섭취 추이" unit="mg" rows={days.map(day=>{const row=c?.days.find(row=>row.day===day);return {day,value:row?.total??null,note:row?'미확인 '+row.unknown+'음료':'미기록'};})}/>}
 {observed&&observed.recordedDays>0&&<MetricTrend title="건강 관측 수면 추이 · 부분 측정 포함" unit="분" rows={observed.days.map(day=>({day:day.day,value:day.actual,note:day.actual===null?(day.conflict?'복수 기록 확인 필요':'미측정'):(day.source??'Apple 건강')+(day.partial?' · 부분 측정':' · 완료 측정')+(day.unverified?' · 기기 미확인':'')}))}/>}
 <Disclosure title="수면 구간·실제 수면 상세">{d.sleep.error?<p role="alert">{d.sleep.error}</p>:s&&<><p>직접 입력 실제 수면 평균 {durationText(s.actualAverage)} · 제공 {s.actualResponses}건</p><p>만족도 {s.satisfactionAverage===null?'미기록':s.satisfactionAverage.toFixed(1)+'/5'} · 낮잠 {s.napCount}건 · 확인 필요 {s.invalid}건</p>{s.health&&<SleepHealthPeriod data={s.health}/>}<SleepInterval days={s.days}/><MetricTrend title="기상일별 취침~기상" unit="분" rows={s.days.map(day=>({day:day.day,value:day.episodes.length?day.episodes.reduce((n,row)=>n+row.interval!,0):null}))}/></>}</Disclosure>
 <Disclosure title="컨디션·활동 상세"><Phase2Content data={d.phase2} feelingsOnly summaryOnly/></Disclosure>
 </div><p className="diary-small">미기록은 0으로 계산하지 않아요. 카페인은 알려진 음료 소계이며, 수면 구간은 실제 수면 시간과 달라요.</p></section>;
}
