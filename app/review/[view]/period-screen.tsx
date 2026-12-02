'use client';

import Link from 'next/link';
import { NutritionPanel } from '../nutrition-panel';
import {PeriodGoalStatus} from '../period-goal-status';
import {PeriodWellness} from '../period-wellness';
import { useEffect, useState } from 'react';
import { feedbackLimit } from '../../../lib/contracts';
import { shiftDate } from '../../../lib/date';
import { periodFor, periodKey, type PeriodType } from '../../../lib/period';
import type { ReportVersion, ReportView } from '../../../lib/report-contracts';
import { call, errorText,ReviewError } from './api';
import { ReportAvailability,ReportValidationNotice } from './analysis-status';
import { ReportBody } from './report-body';
import { editorialSections } from '../../../lib/report-editorial';
import { ReviewMetrics,GoalReading,MonthlyReading,SpeedComparison,MealSpeedEvidence } from './review-metrics';
import { ReviewClaims,StoredSection,StoredAnalysisItems,CoachAnalysis } from './review-content';
import { AnalysisNavigator } from './analysis-navigator';
import { ReportMarkdown } from './report-markdown';
import { Disclosure } from '../disclosure';
import { FeedbackMessage } from '../feedback-message';


type View = ReportView & {latestVersion:number};
type History = {id:string;version:number;confirmedAt?:string;hidden:true} | ReportVersion;

export function PeriodScreen({type,initialKey}:{type:PeriodType;initialKey:string}) {
  const [key,setKey] = useState(initialKey);
  const [view,setView] = useState<View|null>(null);
  const [refresh,setRefresh] = useState(0);
  const [feedback,setFeedback] = useState('');
  const [manual,setManual] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [pending,setPending] = useState(false);
  const [loadError,setLoadError] = useState('');
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');
  const [history,setHistory] = useState<History[]|null>(null);
  const [confirming,setConfirming] = useState(false);
  const period = periodFor(type,key);
  const active = view?.period.key === key && view?.period.type===type ? view : null;
  const current = active?.current;
  const final = active?.final;
  const analysis = active?.analysis;
  const draft = analysis?.draft;
  const editorial=editorialSections(analysis??null);
  const sections=editorial.sections;
  const edit = current && !current.imported && current.state !== '확정' && !active?.currentStale;
  const create = active && !active.restrictedReport && !edit && (!current || manual);
  const sourceId = current?.id ?? active?.historyId;

  useEffect(() => {
    const controller = new AbortController();
    call<View>('reports?type=' + type + '&key=' + key,'GET',undefined,controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if(data.period?.key!==key || data.period?.type!==type)throw new ReviewError(502,'조회 기간과 응답 기간이 다릅니다. 다시 불러와 주세요.');
      setView(data);
      setFeedback(data.current?.feedback ?? '');
      setDirty(false);
      setManual(false);
      setLoadError('');
    }).catch(reason => { if (!controller.signal.aborted) setLoadError(errorText(reason)); });
    return () => controller.abort();
  },[type,key,refresh]);

  function change(value:string) {
    if (pending || confirming) return;
    try { periodFor(type,value); } catch { return; }
    if (value === key) return;
    if (dirty && !window.confirm('저장하지 않은 수정 내용을 버리고 기간을 변경하시겠어요?')) return;
    const params=new URLSearchParams(location.search);params.set('key',value);window.history.replaceState(window.history.state,'',location.pathname+'?'+params);
    setManual(false); setKey(value); setView(null); setLoadError(''); setError(''); setStatus(''); setHistory(null);
  }

  async function action(work:()=>Promise<void>, result:string) {
    if (pending) return;
    setPending(true); setError(''); setStatus('');
    try { await work(); setStatus(result); }
    catch (reason) { setError(errorText(reason)); }
    finally {setPending(false);}
  }

  function save(confirm:boolean) {
    if (!active || (!create && !current)) return;
    void action(async () => {
      if (create) {
        const row = await call<ReportVersion>('reports','POST',{
          type,key,feedback,expectedVersion:active.latestVersion,
        });
        setView({...active,reportExists:true,validation:'matched',current:row,latestVersion:row.version,currentStale:false});
        setFeedback(row.feedback); setDirty(false); setManual(false);setRefresh(value=>value+1);
        return;
      }
      if (!current) return;
      const row = await call<ReportVersion>('reports/' + current.id + (confirm ? '/confirm' : ''),confirm ? 'POST' : 'PATCH',{
        feedback,expectedVersion:current.version,expectedRevision:current.revision,
      });
      setView({...active,current:row,final:confirm ? row : active.final,needsReview:confirm ? false : active.needsReview});
      setFeedback(row.feedback); setDirty(false); setManual(false); setConfirming(false); setHistory(null);setRefresh(value=>value+1);
    },confirm ? '총평을 확정했습니다.' : '검토 내용을 저장했습니다.');
  }

  return <div className="analysis-v3">
    <header className="editorial-heading">
      <div><p className="editorial-eyebrow">{type==='weekly'?'WEEKLY REFLECTION':'MONTHLY REFLECTION'}</p>
        <h1>{type==='weekly'?'주간 식단 리뷰':'월간 식단 리뷰'}</h1>
        <p className="diary-muted">기록에서 발견한 변화와 다음 식탁을 위한 생각</p><Link className="health-source-link" href={"/review/wellness?date="+period.start+"&mode="+type}>Wellness 기록 · 본인 전용</Link></div>
      <nav className="editorial-tabs" aria-label="분석 단위">
        <Link href={'/review/weekly?key='+periodKey('weekly',period.start)} aria-current={type==='weekly'?'page':undefined}>주간</Link>
        <Link href={'/review/monthly?key='+periodKey('monthly',period.start)} aria-current={type==='monthly'?'page':undefined}>월간</Link>
      </nav>
    </header>
    <AnalysisNavigator period={period} disabled={pending||confirming} change={change}
      previous={()=>change(periodKey(type,shiftDate(period.start,-1)))} next={()=>change(periodKey(type,period.until))}/>
    {!active&&!loadError&&<div className="panel skeleton" role="status">리포트를 불러오는 중입니다.</div>}
    {loadError&&<section className="panel"><p role="alert" className="error">{loadError}</p>
      <button onClick={()=>{setLoadError('');setRefresh(refresh+1);}}>다시 불러오기</button></section>}
    {active&&<div className="editorial-layout"><div className="editorial-main">
      <section className="editorial-lead" aria-labelledby="analysis-summary-heading">
        <div className="editorial-section-label"><span>저장된 분석 요약</span>
          {analysis?.createdAt&&<time dateTime={analysis.createdAt}>{new Date(analysis.createdAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})} 저장</time>}
        </div>
        <h2 id="analysis-summary-heading">이번 {type==='weekly'?'주':'달'}의 식탁을 돌아보며</h2>
        {editorial.summary&&<div className="editorial-lead-copy"><ReportMarkdown text={editorial.summary}/></div>}
        <ReportAvailability view={active}/>
        <ReportValidationNotice validation={active.validation} needsReview={active.needsReview}/>
      </section>
      <section id="review-metrics" className="editorial-section editorial-key-metrics" aria-labelledby="period-metrics-heading">
        <p className="editorial-section-number">01 · RECORDS</p><h2 id="period-metrics-heading">이번 기간의 핵심 지표</h2>
        <ReviewMetrics view={active}/>
      </section>
      <NutritionPanel key={type+key} query={"type="+type+"&key="+key}/><PeriodWellness key={"health"+type+key} query={"type="+type+"&key="+key}/>
      <section id="review-goals" className="editorial-section"><p className="editorial-section-number">02 · PROGRESS</p><h2>목표 기준으로 돌아보기</h2>
        <p className="diary-small">현재 기록에서 계산한 식습관 지표입니다. 장기 목표 평가는 개선 목표 메뉴에서 확인할 수 있습니다.</p>
        <GoalReading view={active}/><PeriodGoalStatus type={type} periodKey={key}/>
        {analysis&&draft?.goalAssessments.length?<ReviewClaims label="저장된 목표 평가" claims={draft.goalAssessments} row={analysis}/>:null}
        {sections.goals.length>0&&<Disclosure title="저장 보고서의 기간별 목표·평가"><p className="diary-small">작성 당시 기준의 원문입니다. 현재 공유 원본 재집계와 범위·작성 시점이 다를 수 있습니다.</p><StoredSection blocks={sections.goals}/></Disclosure>}
      </section>
      <section id="review-strengths" className="editorial-section"><p className="editorial-section-number">03 · KEEP</p><h2>긍정적 변화</h2>
        <SpeedComparison view={active}/>
        {sections.strengths.length>0?<StoredAnalysisItems blocks={sections.strengths} kind="positive"/>:analysis&&draft?.strengths.length?<ReviewClaims label="유지할 변화" claims={draft.strengths} row={analysis}/>:<p className="diary-muted">저장된 긍정 사례가 없습니다.</p>}
      </section>
      <section id="review-improvements" className="editorial-section"><p className="editorial-section-number">04 · REFINE</p><h2>개선 필요사항</h2>
        <MealSpeedEvidence view={active}/>
        {sections.improvements.length>0?<StoredAnalysisItems blocks={sections.improvements} kind="improvement"/>:analysis&&draft?.improvements.length?<ReviewClaims label="살펴볼 점" claims={draft.improvements} row={analysis}/>:<p className="diary-muted">저장된 개선 분석이 없습니다.</p>}
      </section>
      {analysis&&!editorial.organized&&analysis.imported?.body?.length?<section className="editorial-section"><h2>저장된 상세 분석</h2><ReportBody blocks={analysis.imported.body}/></section>:null}
      <MonthlyReading view={active}/>
      <section className="editorial-section editorial-feedback" aria-label="기간 강사 의견">
        <p className="editorial-section-number">05 · FEEDBACK</p><h2>강사 의견</h2>
        {sections.feedback.length>0&&<CoachAnalysis blocks={sections.feedback}/>}
        <p className="analysis-coach-coverage">공유 조회에서 확인된 강사 의견 {new Set(active.daily.map(row=>row.date)).size}일 · 원문 기준</p>
        {!!active.stats.quality?.missingReviewDays.length&&<p className="diary-small">미확인 날짜: {active.stats.quality.missingReviewDays.join(', ')}</p>}
        <Disclosure title="일별 강사 피드백 원문">{active.daily.length?active.daily.map(row=><Disclosure key={row.id} title={<time dateTime={row.date}>{row.date}</time>}>
          <FeedbackMessage text={row.feedback} date={row.date} writtenAt={row.updatedAt} writtenAtLabel="작성·수정일"><Link href={'/review?date='+row.date}>일별 기록 보기</Link></FeedbackMessage>
        </Disclosure>):<p>이 기간에 공개 가능한 일별 강사 의견이 없습니다.</p>}</Disclosure>
        {current?.feedback&&!current.draft&&!current.imported&&<FeedbackMessage text={current.feedback} writtenAt={current.createdAt} period={period.start+' ~ '+period.end}/>}
        {!final&&(!current?.feedback||current.draft||current.imported)&&<p className="diary-muted">별도로 저장된 강사 의견이 없습니다.</p>}
        <div className="analysis-coach-actions">{current && !edit && !manual && <button disabled={pending || confirming} onClick={()=>{
          setFeedback(final?.feedback ?? '');
          setManual(true);
        }}>새 강사 의견 작성</button>}
        {sourceId && <button disabled={pending || confirming} onClick={()=>void action(async()=>setHistory(await call<History[]>('reports/'+sourceId+'/history')),'확정 이력을 불러왔습니다.')}>확정 이력 보기</button>}</div>
        {(edit || create) && <>
          {edit&&current?.draft&&<p className="feedback-source">AI 초안 기반 검토 내용</p>}
          <label htmlFor="period-feedback">강사 의견</label>
          <textarea id="period-feedback" value={feedback} maxLength={feedbackLimit} disabled={pending || confirming}
            onChange={event=>{setFeedback(event.target.value);setDirty(true);}}/>
          <div className="report-actions">
            <button disabled={pending || confirming || !feedback.trim()} onClick={()=>save(false)}>{create ? '강사 의견 저장' : '초안 저장'}</button>
            {!create && <button className="save" disabled={pending || confirming || !feedback.trim()} onClick={()=>setConfirming(true)}>총평 확정</button>}
          </div>
          {confirming && <section className="confirmation" aria-label="총평 확정 확인">
            <p>확정하면 보고서 내용이 앱에 로그인한 사용자에게 공개되고 버전 이력에 보관됩니다. 비공개 원본 식단·사진·메모는 자동 공유되지 않습니다. 확정할까요?</p>
            <button disabled={pending} onClick={()=>setConfirming(false)}>취소</button>{' '}
            <button className="save" disabled={pending} onClick={()=>save(true)}>확정하기</button>
          </section>}
        </>}
        {final?.feedback && <section><h3>확정 총평 · v{final.version}</h3><p className="report-copy">{final.feedback}</p></section>}
        {history && <section><h3>확정 이력</h3>{!history.length && <p>확정 이력이 없습니다.</p>}
          {history.map(row=><Disclosure key={row.id} title={<>v{row.version} · {row.confirmedAt?.slice(0,10)}</>}>
            {'hidden' in row ? <p>원본 공유 범위가 변경되어 내용을 표시할 수 없습니다.</p> : <p className="report-copy">{row.feedback}</p>}
          </Disclosure>)}
        </section>}
        {pending && <p role="status">요청을 처리하는 중입니다.</p>}
        {status && <p className="success" role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <section id="review-next" className="editorial-section"><p className="editorial-section-number">06 · NEXT STEPS</p><h2>다음 기간 실천 제안</h2>
        {sections.suggestions.length>0?<StoredAnalysisItems blocks={sections.suggestions} kind="action"/>:analysis&&draft?.proposedGoals.length?<ReviewClaims label="실천 제안" claims={draft.proposedGoals.slice(0,3)} row={analysis}/>:<p className="diary-muted">저장된 실천 제안이 없습니다.</p>}
      </section>
      <section className="editorial-section editorial-supporting" aria-label="분석 상세 정보">
        <Disclosure title="분석 상세 정보" className="review-technical">
          <p>보고서 {active.savedAnalysis?.state??current?.state??'미등록'} · v{active.savedAnalysis?.version??active.latestVersion}</p>
          <p>공유 기록 {active.stats.mealCount}건 · 기록일 {active.stats.recordedDays}일 · 강사 총평 {active.stats.reviewCount}건</p>
          <ReportValidationNotice validation={active.validation} needsReview={false} details/>
          {editorial.organized&&sections.summary.some(block=>!['paragraph','quote','callout'].includes(block.type))&&<StoredSection blocks={sections.summary.filter(block=>!['paragraph','quote','callout'].includes(block.type))}/>}
          {draft?.summary.text&&draft.summary.text!==editorial.summary&&<><h3>속성에 저장된 요약 원문</h3><ReportMarkdown text={draft.summary.text}/></>}
          {analysis&&draft?.observations.length?<ReviewClaims label="추가 관찰" claims={draft.observations} row={analysis}/>:null}
          {analysis&&draft?.interpretations.length?<ReviewClaims label="저장된 해석" claims={draft.interpretations} row={analysis}/>:null}
          {analysis&&sections.strengths.length>0&&draft?.strengths.length?<ReviewClaims label="속성의 긍정 요약" claims={draft.strengths} row={analysis}/>:null}
          {analysis&&sections.improvements.length>0&&draft?.improvements.length?<ReviewClaims label="속성의 개선 요약" claims={draft.improvements} row={analysis}/>:null}
          {editorial.organized&&sections.other.length>0&&<StoredSection blocks={sections.other}/>}
          {draft?.limitations.map(item=><p key={item}>{item}</p>)}
          {active.stats.quality&&<><p>사진 속성 {active.stats.quality.photos.withProperty}건 · 유효 파일 링크 {active.stats.quality.photos.withValidFile}건 (다운로드 성공 별도 확인)</p><p>강사 의견 미확인 {active.stats.quality.missingReviewDays.join(', ')||'없음'} · 중복 {active.stats.quality.duplicateReviewDays.join(', ')||'없음'}</p><p>구조화 시각 충돌 {active.stats.quality.timeConflicts.length}건</p></>}
          {active.stats.indicators?.exclusions.map(row=><p key={row.id}>속도 집계 제외 · {row.reason}</p>)}
          <ul>{active.stats.limitations.map(item=><li key={item}>{item}</li>)}</ul>
        </Disclosure>
      </section>
    </div></div>}
  </div>;
}
