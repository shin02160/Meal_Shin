import Link from 'next/link';
import type { ReportView } from '../../../lib/report-contracts';
import { sugarComparison,storedMetric } from '../../../lib/analysis-consistency';
import { sugarCriterionVersion } from '../../../lib/meal-indicators';
import { WaterPeriodCard } from '../water-period-card';
import { Disclosure } from '../disclosure';
import { AnalysisStatus,ComparisonBars,MetricCard } from './analysis-ui';

export function SugarTrace({view}:{view:ReportView}) {
 const metrics=view.stats.indicators,comparison=sugarComparison(view);if(!metrics)return null;
 return <div className="analysis-source-detail"><p>저장 보고서: {comparison.stored??'비교 가능한 단맛 수치가 구조화되어 있지 않습니다.'}</p>
  <p>현재 공유 조회: {comparison.current} · 분류 {sugarCriterionVersion}</p><p>누락 여부와 분류 기준의 동일성이 확인되지 않아 확정 충족일로 계산하지 않습니다. 미검출은 단맛이 없다는 뜻이 아닙니다.</p>
  <div className="report-table-scroll" role="region" aria-label="단맛 날짜별 대조" tabIndex={0}><table><thead><tr><th>날짜</th><th>상태</th><th>기존 분류 검출</th><th>불명확</th><th>원본 근거</th></tr></thead><tbody>
   {metrics.days.map(day=><tr key={day.day}><th scope="row">{day.day}</th><td>{day.status??(!day.records?'미등록':'잠정')}</td><td>{day.sugar}회</td><td>{day.uncertain}건</td><td>{day.trace?.map(item=><p key={item.id}><Link href={'/review?date='+day.day}>{item.category} · {item.text}</Link><small> 검출 {item.confirmed} · 불명확 {item.uncertain}</small></p>)??'이 저장 형식에는 날짜별 근거가 없습니다.'}</td></tr>)}
  </tbody></table></div><p>주간 목표: 하루 1회 이하인 날 주 5일 이상. 기록 불완전·당류 미확인은 별도 상태로 유지합니다.</p>
 </div>;
}
export function AnalysisConsistency({view}:{view:ReportView}) {
 const row=view.analysis,counts=view.stats.indicators?.counts;
 return <Disclosure title="저장값과 현재 집계 대조" className="analysis-consistency">
  <p>현재 공유 조회 · {view.period.start} ~ {view.period.end} · KST · 전체 {view.stats.mealCount}건</p>
  {counts&&<p>주요 {counts.main} · 간식·음료 {counts.other} · 명시적 미섭취 {counts.skipped}건 (공유 조회 범위)</p>}
  {row&&<><p>저장 보고서 · v{row.version} · {row.state} · 작성 당시 속성: 식단 {row.storedCounts?.mealCount===undefined?'건수 미기록':row.storedCounts.mealCount+'건'}</p>
   {storedMetric(row,'전체 기록')&&<p>저장 본문: {storedMetric(row,'전체 기록')}</p>}</>}
  <p>공유 범위·작성 시점·집계 기준이 다른 값은 합치지 않습니다. 공유 해제된 기록을 0회 섭취나 미등록으로 판정하지 않으며, 저장 보고서로 현재 집계를 덮어쓰지 않습니다.</p>
  <SugarTrace view={view}/>
 </Disclosure>;
}
export function ReviewMetrics({view}:{view:ReportView}) {
 const metrics=view.stats.indicators,previous=view.context?.comparison;
 if(!metrics)return <p>이 보고서에는 구조화된 집계가 없습니다. 저장된 원문을 확인해 주세요.</p>;
 const {speed,sugar}=metrics,comparison=sugarComparison(view);
 const comparable=previous?.status==='ready'&&speed.valid>0&&previous.indicators.speed.valid>0;
 const change=comparable?Math.round((speed.rate!-previous.indicators.speed.rate!)*10)/10:null;
 return <>
  <Disclosure title="핵심 지표 집계 안내"><p>현재 공유된 기록으로 계산합니다. 기록 없는 날을 결식으로 보지 않아요. 저장된 보고서 수치와는 작성 시점이 다를 수 있습니다.</p></Disclosure>
  <div className="review-metric-grid">
   <MetricCard title="주요 식사" value={metrics.counts.main} unit="회" summary={<p>기록 {view.stats.recordedDays}일 · 공유 조회</p>}>
    <p>공유 기록 {view.stats.mealCount}건 · 간식·음료 {metrics.counts.other}건</p><p>명시적 미섭취 {metrics.counts.skipped}건 (공유 조회상) · 주요 식사와 속도 분모에서 제외</p>
   </MetricCard>
   <MetricCard title="15분 미만 식사" value={speed.rate??'—'} unit={speed.rate===null?undefined:'%'} summary={<p>{speed.fast}/{speed.valid}회 · 목표 {speed.target}% 이하</p>} status={<AnalysisStatus tone={speed.rate===null?'unknown':speed.rate<=speed.target?'success':'attention'}>{speed.rate===null?'판단 보류':speed.rate<=speed.target?'달성':'미달'}</AnalysisStatus>}>
    <p>{speed.fast}/{speed.valid}회 · 유효한 일반 식사 기준. 정확히 15분은 미만에서 제외합니다.</p>
    {change!==null&&<p>직전 기간 공유 원본 대비 {change>0?'+':''}{change}%p · 기간 길이와 커버리지가 다를 수 있습니다.</p>}
   </MetricCard>
   <MetricCard title="단맛 간식·음료" value={comparison.checking?'검증 중':sugar.candidateDays} unit={comparison.checking?undefined:'일'} summary={<p>후보 {sugar.candidateDays}일 · 불명확 {sugar.uncertainDays}일</p>} status={<AnalysisStatus tone={comparison.checking?'checking':'provisional'}>{comparison.checking?'검증 중':'잠정'}</AnalysisStatus>}>
    <SugarTrace view={view}/>
   </MetricCard>
   <WaterPeriodCard type={view.period.type} periodKey={view.period.key} compact/>
  </div><AnalysisConsistency view={view}/>
  {previous?.status==='error'&&<p role="status">{previous.message}</p>}
 </>;
}
export function GoalReading({view}:{view:ReportView}) {
 const indicator=view.stats.indicators;if(!indicator)return null;
 const {speed,composition}=indicator,comparison=sugarComparison(view);
 return <div className="review-goal-list">
  <article><h3>식사 속도</h3><dl className="analysis-goal-facts"><div><dt>목표</dt><dd>{speed.target}% 이하</dd></div><div><dt>실제</dt><dd>{speed.rate===null?'판단불가':speed.rate+'%'} · {speed.fast}/{speed.valid}회</dd></div></dl>
   <AnalysisStatus tone={speed.rate===null?'unknown':speed.rate<=speed.target?'success':'attention'}>{speed.rate===null?'판단 보류':speed.rate<=speed.target?'달성':'미달'}</AnalysisStatus>
   <ComparisonBars title="빠른 식사 비율과 목표" rows={[{label:'현재',value:speed.rate,detail:speed.fast+'/'+speed.valid+'회',tone:speed.rate!==null&&speed.rate>speed.target?'attention':'success'}]} target={speed.target} source="현재 공유된 구조화 시각 · 유효한 일반 식사만 분모에 포함"/>
  </article>
  <article><h3>단맛 선택</h3><dl className="analysis-goal-facts"><div><dt>목표</dt><dd>하루 1회 이하 · 주 5일 이상</dd></div><div><dt>실제</dt><dd>후보 {indicator.sugar.candidateDays}일 / {indicator.days.length}일</dd></div></dl>
   <AnalysisStatus tone={comparison.checking?'checking':'provisional'}>{comparison.checking?'검증 중':'잠정'}</AnalysisStatus><p>제품 당류·분류 범위·기록 완전성을 확인한 뒤 판단합니다. 월간 합계를 주간 목표 달성으로 해석하지 않습니다.</p>
  </article>
  <article><h3>식사 구성</h3><dl className="analysis-goal-facts"><div><dt>단백질 식품</dt><dd>{composition.protein}/{composition.main}회</dd></div><div><dt>채소</dt><dd>{composition.vegetables}/{composition.main}회</dd></div></dl><AnalysisStatus tone="unknown">섭취량 판단 보류</AnalysisStatus><p>각 식품의 존재 근거이며 동시 충족 횟수나 실제 섭취량·영양 총량을 의미하지 않습니다.</p></article>
  <Link className="analysis-goal-link" href="/review/goals">모든 개선 목표와 저장 평가 보기</Link>
 </div>;
}
export function SpeedComparison({view}:{view:ReportView}) {
 const previous=view.context?.comparison,speed=view.stats.indicators?.speed;
 if(!speed||previous?.status!=='ready')return null;
 return <ComparisonBars title="직전 기간과 식사 속도 비교" rows={[{label:'직전 기간',value:previous.indicators.speed.rate,detail:previous.indicators.speed.fast+'/'+previous.indicators.speed.valid+'회'},{label:'현재',value:speed.rate,detail:speed.fast+'/'+speed.valid+'회',tone:speed.rate!==null&&previous.indicators.speed.rate!==null&&speed.rate<=previous.indicators.speed.rate?'success':'attention'}]} source={'현재 공유 원본 재집계끼리 비교 · 직전 '+previous.period.start+' ~ '+previous.period.end+' · 저장 보고값과 구분'}/>;
}
export function MealSpeedEvidence({view}:{view:ReportView}) {
 const indicator=view.stats.indicators;if(!indicator)return null;
 return <div className="analysis-calculated-evidence"><ComparisonBars title="식사별 빠른 식사 비율" rows={indicator.speedByCategory.map(row=>({label:row.category,value:row.valid?Math.round(row.fast/row.valid*1000)/10:null,detail:row.fast+'/'+row.valid+'회',tone:row.valid&&row.fast/row.valid*100>indicator.speed.target?'attention':'success'}))} source="현재 공유 원본의 같은 정규화 집계 · 원인은 기록만으로 확정하지 않습니다."/>
  <div className="analysis-date-chips">{indicator.fastMeals?.map(row=><Link key={row.id} href={'/review?date='+row.date}>{row.date.slice(5)} · {row.category} {row.minutes}분</Link>)}</div>
 </div>;
}
export function MonthlyReading({view}:{view:ReportView}) {
 if(view.period.type!=='monthly')return null;
 return <section className="editorial-section review-monthly"><h2>주차별 흐름과 반복 패턴</h2>
  <div className="review-week-grid">{view.context?.trends.map(week=><article key={week.key}><h3>{week.key}</h3><p>{week.start} ~ {week.end}</p><p>주요 식사 {week.main}회 · 빠른 식사 {week.fast}/{week.valid}회 ({week.rate??'판단불가'}{week.rate===null?'':'%'})</p></article>)}</div>
  {!view.context?.trends.length&&<p>비교할 주차별 자료가 없습니다.</p>}
  <p>월 경계의 일부 주차는 전체 주와 직접 비교하지 않습니다. 저장된 중간 분석과 현재 월 전체 재집계의 범위도 구분해 읽어 주세요.</p>
  {view.stats.indicators?.speedByCategory?.map(row=><p key={row.category}>{row.category} · 빠른 식사 {row.fast}/{row.valid}회{row.valid===0?' · 판단불가':''}</p>)}
 </section>;
}
