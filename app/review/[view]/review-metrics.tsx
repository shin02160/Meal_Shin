import type { ReportView } from '../../../lib/report-contracts';
import { WaterPeriodCard } from '../water-period-card';
export function ReviewMetrics({view}:{view:ReportView}) {
 const metrics=view.stats.indicators,previous=view.context?.comparison;
 if(!metrics)return <p>이 보고서에는 구조화된 집계가 없습니다. 저장된 원문을 확인해 주세요.</p>;
 const {speed,sugar}=metrics;
 const comparable=previous?.status==='ready'&&speed.valid>0&&previous.indicators.speed.valid>0;
 const change=comparable?Math.round((speed.rate!-previous.indicators.speed.rate!)*10)/10:null;
 return <>
  <p className="review-scope">{view.period.start} ~ {view.period.end} · 현재 공유 원본 재집계 · 미등록은 결식으로 계산하지 않습니다.</p>
  <div className="review-metric-grid">
   <article className="review-metric"><h3>주요 식사</h3><p className="review-value">{metrics.counts.main}<span>회</span></p><p>기록 {view.stats.recordedDays}일 · 간식·음료 {metrics.counts.other}건</p><p>명시적 미섭취 {metrics.counts.skipped}건</p></article>
   <article className="review-metric"><h3>15분 미만 식사</h3><p className="review-value">{speed.rate??'—'}<span>{speed.rate===null?'판단불가':'%'}</span></p><p>{speed.fast}/{speed.valid}회 · 유효한 일반 식사 기준</p><p>목표 {speed.target}% 이하 · {speed.rate===null?'판단불가':speed.rate<=speed.target?'목표 범위':'목표 초과'}</p>{change!==null&&<p>직전 기간 대비 {change>0?'+':''}{change}%p</p>}</article>
   <article className="review-metric"><h3>단맛 간식·음료</h3><p className="review-value">{sugar.candidateDays}<span>일 · 잠정</span></p><p>하루 1회 이하 후보일 / {metrics.days.length}일</p><p>목표 주 5일 이상 · 불명확 {sugar.uncertainDays}일</p><p>기록 완전성 미확인으로 달성 확정은 보류합니다.</p></article>
   <WaterPeriodCard type={view.period.type} periodKey={view.period.key} compact/>
  </div>
  {previous?.status==='ready'&&<p className="diary-small">비교: {previous.period.start} ~ {previous.period.end} · 빠른 식사 {previous.indicators.speed.fast}/{previous.indicators.speed.valid}회{!comparable?' · 비교할 유효 기록 부족':''}. 기간 길이와 기록 커버리지가 다를 수 있습니다.</p>}
  {previous?.status==='error'&&<p role="status">{previous.message}</p>}
 </>;
}
export function GoalReading({view}:{view:ReportView}) {
 const indicator=view.stats.indicators;if(!indicator)return null;
 return <div className="review-goal-list">
  <article><h3>식사 속도</h3><p>목표 {indicator.speed.target}% 이하 · 실제 {indicator.speed.rate??'판단불가'}{indicator.speed.rate!==null?'%':''}</p><span className="pill">{indicator.speed.rate===null?'판단불가':indicator.speed.rate<=indicator.speed.target?'달성':'미달'}</span><p>유효한 일반 식사 {indicator.speed.valid}회만 분모에 포함했습니다.</p></article>
  <article><h3>단맛 선택</h3><p>주간 기준 하루 1회 이하 주 5일 이상 · 현재 {indicator.sugar.candidateDays}일 후보</p><span className="pill">잠정</span><p>제품 당류와 누락 여부를 확인한 뒤 판단합니다. 월간 후보일 합계를 주간 목표 달성으로 해석하지 않습니다.</p></article>
  <article><h3>식사 구성</h3><p>단백질 식품 {indicator.composition.protein}/{indicator.composition.main}회 · 채소 {indicator.composition.vegetables}/{indicator.composition.main}회 기록</p><span className="pill">섭취량 판단불가</span><p>식품의 존재 근거이며 실제 섭취량·영양 총량을 의미하지 않습니다.</p></article>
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
