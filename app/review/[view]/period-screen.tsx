'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { feedbackLimit } from '../../../lib/contracts';
import { isDate, shiftDate } from '../../../lib/date';
import { periodFor, periodKey, type PeriodType } from '../../../lib/period';
import type { Claim, ReportVersion, ReportView } from '../../../lib/report-contracts';
import { call, errorText } from './api';
import { ReportAvailability,ReportValidationNotice } from './analysis-status';
import { ReportBody } from './report-body';
import { WaterPeriodCard } from '../water-period-card';
import { Disclosure } from '../disclosure';
import { FeedbackMessage } from '../feedback-message';
import { DiaryIcon } from '../diary-ui';


type View = ReportView & {latestVersion:number};
type History = {id:string;version:number;confirmedAt?:string;hidden:true} | ReportVersion;

function Claims({label,claims,row}:{label:string;claims:Claim[];row:ReportVersion}) {
  if (!claims.length) return null;
  return <section><h3>{label}</h3><ul>{claims.map((claim,index) => <li key={index}>
    <p className="report-copy">{claim.text}</p>
    <span className="evidence">{claim.evidence.map(id => {
      const ref = row.sources.find(source=>source.id === id);
      return ref ? <Link key={id} href={'/review?date=' + ref.date}>{ref.date} {ref.kind === 'meal' ? '식단' : '일별 총평'}</Link> :
        <a key={id} href={'https://www.notion.so/' + id.replaceAll('-','')}>확정 주간 리뷰</a>;
    })}</span>
  </li>)}</ul></section>;
}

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
  const active = view?.period.key === key ? view : null;
  const current = active?.current;
  const final = active?.final;
  const analysis = active?.analysis;
  const draft = analysis?.draft;
  const edit = current && !current.imported && current.state !== '확정' && !active?.currentStale;
  const create = active && !active.restrictedReport && !edit && (!current || manual);
  const sourceId = current?.id ?? active?.historyId;

  useEffect(() => {
    const controller = new AbortController();
    call<View>('reports?type=' + type + '&key=' + key,'GET',undefined,controller.signal).then(data => {
      if (controller.signal.aborted) return;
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

  return <>
    <header className="editorial-heading">
      <div><p className="editorial-eyebrow">{type==='weekly'?'WEEKLY REFLECTION':'MONTHLY REFLECTION'}</p>
        <h1>{type==='weekly'?'주간 식단 리뷰':'월간 식단 리뷰'}</h1>
        <p className="diary-muted">기록에서 발견한 변화와 다음 식탁을 위한 생각</p></div>
      <nav className="editorial-tabs" aria-label="분석 단위">
        <Link href={'/review/weekly?key='+periodKey('weekly',period.start)} aria-current={type==='weekly'?'page':undefined}>주간</Link>
        <Link href={'/review/monthly?key='+periodKey('monthly',period.start)} aria-current={type==='monthly'?'page':undefined}>월간</Link>
      </nav>
    </header>
    <nav className="diary-date editorial-period" aria-label="분석 기간 선택">
      <button aria-label="이전 기간" disabled={pending||confirming} onClick={()=>change(periodKey(type,shiftDate(period.start,-1)))}><DiaryIcon name="back" size={18}/></button>
      <div className="editorial-period-field"><label htmlFor="period-selector">조회 기간</label>
        <input id="period-selector" type="date" value={period.start} disabled={pending||confirming}
          onChange={event=>{if(isDate(event.target.value))change(periodKey(type,event.target.value));}}/>
        <span>{period.start} ~ {period.end}</span>
      </div>
      <button aria-label="다음 기간" disabled={pending||confirming} onClick={()=>change(periodKey(type,period.until))}><DiaryIcon name="arrow" size={18}/></button>
    </nav>
    {!active&&!loadError&&<div className="panel skeleton" role="status">리포트를 불러오는 중입니다.</div>}
    {loadError&&<section className="panel"><p role="alert" className="error">{loadError}</p>
      <button onClick={()=>{setLoadError('');setRefresh(refresh+1);}}>다시 불러오기</button></section>}
    {active&&<div className="editorial-layout"><div className="editorial-main">
      <section className="editorial-lead" aria-labelledby="analysis-summary-heading">
        <div className="editorial-section-label"><span>저장된 분석 요약</span>
          {analysis?.createdAt&&<time dateTime={analysis.createdAt}>{new Date(analysis.createdAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})} 저장</time>}
        </div>
        <h2 id="analysis-summary-heading">이번 {type==='weekly'?'주':'달'}의 식탁을 돌아보며</h2>
        {draft&&<p className="report-copy editorial-lead-copy">{draft.summary.text}</p>}
        <ReportAvailability view={active}/>
        <ReportValidationNotice validation={active.validation} needsReview={active.needsReview}/>
      </section>
      <section className="editorial-section editorial-key-metrics" aria-labelledby="period-metrics-heading">
        <p className="editorial-section-number">01 · RECORDS</p><h2 id="period-metrics-heading">기록으로 보는 이번 기간</h2>
        <dl className="editorial-metrics">
          <div><dt>기록일</dt><dd>{active.stats.recordedDays}<span>일</span></dd></div>
          <div><dt>식단</dt><dd>{active.stats.mealCount}<span>건</span></dd></div>
          <div><dt>일별 총평</dt><dd>{active.stats.reviewCount}<span>건</span></dd></div>
          <div><dt>평균 소요시간</dt><dd>{active.stats.durations.average===null?'—':active.stats.durations.average}<span>{active.stats.durations.average===null?'기록 없음':'분'}</span></dd></div>
        </dl>
        {active.stats.indicators&&<p>주요 식사 {active.stats.indicators.counts.main}건 · 간식·기타 {active.stats.indicators.counts.other}건 · 명시적 미섭취 {active.stats.indicators.counts.skipped}건 · 15분 미만 {active.stats.indicators.speed.fast}/{active.stats.indicators.speed.valid} ({active.stats.indicators.speed.rate??'판단불가'}%)</p>}
        {active.stats.indicators?.exclusions.map(row=><p key={row.id}>속도 집계 제외 · {row.reason}</p>)}
        {active.stats.quality&&<Disclosure title="기록 품질 확인">
          <p>사진 속성 기록 {active.stats.quality.photos.withProperty}건 · 유효 파일 링크 {active.stats.quality.photos.withValidFile}건 (이미지 내용·다운로드 성공은 별도 확인)</p>
          <p>강사 총평 미확인일 {active.stats.quality.missingReviewDays.join(', ')||'없음'}</p>
          <p>강사 총평 중복일 {active.stats.quality.duplicateReviewDays.join(', ')||'없음'}</p>
          <p>구조화 시각·수식 충돌 {active.stats.quality.timeConflicts.length}건 · 원본은 변경하지 않았습니다.</p>
          <p>과거 누적 통계가 포함될 수 있는 식사 메모는 주간·월간 분석에서 제외합니다. 단백질·채소 표시는 식품 존재 근거이며 실제 섭취량은 미확인입니다.</p>
        </Disclosure>}
        {active.stats.mealCount===0&&<p className="diary-muted">공유된 식단 기록이 없습니다.</p>}
      </section>
      {draft&&(draft.strengths.length>0||draft.improvements.length>0)&&<section className="editorial-section editorial-highlights" aria-labelledby="food-analysis-heading">
        <p className="editorial-section-number">02 · REFLECTION</p><h2 id="food-analysis-heading">식단 분석</h2>
        <div className="editorial-claims"><Claims label="긍정적 변화" claims={draft.strengths} row={analysis!}/>
          <Claims label="개선 필요사항" claims={draft.improvements} row={analysis!}/></div>
      </section>}
      <section className="editorial-section period-report" aria-label="저장된 분석 원문">
        <div className="section-heading"><h2>기간 리포트</h2>{current&&<span className="pill">v{current.version} {current.state}</span>}</div>
        <div className="report-actions"><button disabled={pending||confirming} onClick={()=>{if(!dirty||window.confirm('저장하지 않은 수정 내용을 버리시겠어요?')){setView(null);setRefresh(refresh+1);setHistory(null);}}}>새로고침</button></div>
        {analysis && <Disclosure className="period-disclosure" defaultOpen title={<>저장된 AI 분석</>}>
          {draft&&<><Claims label="AI 요약" claims={[draft.summary]} row={analysis}/>
          {(draft.observations.length > 0 || draft.strengths.length > 0 || draft.interpretations.length > 0 ||
            draft.improvements.length > 0 || (!analysis.imported && draft.proposedGoals.length > 0) || draft.limitations.length > 0) &&
          <Disclosure className="period-disclosure report-summary-items" title={<>추가 요약</>}>
            <Claims label="관찰 사실" claims={draft.observations} row={analysis}/>
            <Claims label="긍정적 변화" claims={draft.strengths} row={analysis}/>
            <Claims label="AI 해석" claims={draft.interpretations} row={analysis}/>
            <Claims label="개선 필요사항" claims={draft.improvements} row={analysis}/>
            {!analysis.imported && <Claims label="추가 목표 제안" claims={draft.proposedGoals} row={analysis}/>}
            {draft.limitations.map(item=><p key={item}>{item}</p>)}
          </Disclosure>}
          </>}
          {analysis.imported?.body && analysis.imported.body.length > 0 && <ReportBody blocks={analysis.imported.body}/>}

        </Disclosure>}


      </section>
      <section className="editorial-section editorial-feedback" aria-label="기간 강사 의견">
        <p className="editorial-section-number">03 · FEEDBACK</p><h2>강사 의견</h2>
        {current?.feedback&&!current.draft&&!current.imported&&<FeedbackMessage text={current.feedback} writtenAt={current.createdAt} period={period.start+' ~ '+period.end}/>}
        {!final&&(!current?.feedback||current.draft||current.imported)&&<p className="diary-muted">별도로 저장된 강사 의견이 없습니다.</p>}
        {current && !edit && !manual && <button disabled={pending || confirming} onClick={()=>{
          setFeedback(final?.feedback ?? '');
          setManual(true);
        }}>새 강사 의견 작성</button>}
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
        {final && <section><h3>확정 총평 · v{final.version}</h3><p className="report-copy">{final.feedback}</p></section>}
        {sourceId && <button disabled={pending || confirming} onClick={()=>void action(async()=>setHistory(await call<History[]>('reports/'+sourceId+'/history')),'확정 이력을 불러왔습니다.')}>확정 이력 보기</button>}
        {history && <section><h3>확정 이력</h3>{!history.length && <p>확정 이력이 없습니다.</p>}
          {history.map(row=><Disclosure key={row.id} title={<>v{row.version} · {row.confirmedAt?.slice(0,10)}</>}>
            {'hidden' in row ? <p>원본 공유 범위가 변경되어 내용을 표시할 수 없습니다.</p> : <p className="report-copy">{row.feedback}</p>}
          </Disclosure>)}
        </section>}
        {pending && <p role="status">요청을 처리하는 중입니다.</p>}
        {status && <p className="success" role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <section className="editorial-section editorial-supporting" aria-label="기간별 원본 의견과 기록 상세">
        <Disclosure title="일별 강사 의견" className="daily-feedback-disclosure">
          {active.daily.length?active.daily.map(row=><Disclosure key={row.id} title={<time dateTime={row.date}>{row.date}</time>}>
            <FeedbackMessage text={row.feedback} date={row.date} writtenAt={row.updatedAt} writtenAtLabel="작성·수정일"><Link href={'/review?date='+row.date}>일별 기록 보기</Link></FeedbackMessage>
          </Disclosure>):<p>이 기간에 공개 가능한 일별 강사 의견이 없습니다.</p>}
        </Disclosure>
        <Disclosure title="공유 기록 집계 · 상세 현황 및 설명" className="records-disclosure">
          {Object.entries(active.stats.starts).map(([category,hours])=><p key={category}>{category} · {Object.entries(hours).sort().map(([hour,count])=>hour+' '+count+'건').join(' / ')}</p>)}
          {type==='monthly'&&active.stats.weeks.map(week=><p key={week.key}>{week.key} · {week.recordedDays}일 / {week.mealCount}건</p>)}
          <ul>{active.stats.limitations.map(item=><li key={item}>{item}</li>)}</ul>
        </Disclosure>
      </section>
    </div><aside className="editorial-aside"><WaterPeriodCard type={type} periodKey={key} refreshKey={refresh}/></aside></div>}
  </>;
}
