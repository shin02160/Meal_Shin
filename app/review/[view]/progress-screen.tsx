'use client';

import { Disclosure } from '../disclosure';
import Link from 'next/link';
import { AchievementBadge } from './recent-goal-assessment';
import { FeedbackMessage } from '../feedback-message';
import { useEffect,useState,type ReactNode } from 'react';
import { progressStates,type GoalProgressSummary,type ProgressState,type ProgressSummary,type ProgressView,type ProgressDraft } from '../../../lib/progress-contracts';
import type { Goal } from '../../../lib/report-contracts';
import type { PeriodType } from '../../../lib/period';
import { call,errorText } from './api';

export function useProgressSummary(type:PeriodType,key:string,version=0,enabled=true):{items?:GoalProgressSummary[];error?:string} {
  const [result,setResult] = useState<{key:string;items?:GoalProgressSummary[];error?:string}>();
  useEffect(()=>{
    if (!enabled) return;
    const controller = new AbortController();
    call<GoalProgressSummary[]>('goals/progress-summary?type='+type+'&key='+key,'GET',undefined,controller.signal)
      .then(items=>{if (!controller.signal.aborted) setResult({key,items});})
      .catch(error=>{if (!controller.signal.aborted) setResult({key,error:errorText(error)});});
    return ()=>controller.abort();
  },[type,key,version,enabled]);
  return result?.key === key ? result : {};
}
function Counts({summary,onSelectDay}:{summary:ProgressSummary;onSelectDay?:(day:string)=>void}) {
  if (!summary.eligible) return <p>집계 대상 기간이 없습니다.</p>;
  const assessed = summary.achieved+summary.partial+summary.missed;
  return <>
    <p>저장 평가 기준 달성률 {summary.rate === null ? '평가 데이터 없음' : summary.rate+'%'} · 평가 {assessed}일</p>
    <p>저장된 평가 기준 · 달성 {summary.achieved} · 부분달성 {summary.partial} · 미달성 {summary.missed} · 판단불가 {summary.unknown}</p>
    <p>사용자 확인 {summary.confirmed} · 미확인 {summary.drafts} · 미기록 {summary.unrecorded}</p>
    {summary.lastDay && <p>최근 기록 {summary.lastDay}</p>}
    <Disclosure  title={<>날짜별 실천 결과</>}><ul>
            {summary.days.map(item=>{
        const label=item.day+' · '+(item.status ?? '미기록')+(item.draft ? ' · 미확인 기록 있음' : '');
        return <li key={item.day}>{onSelectDay ? <button onClick={()=>onSelectDay(item.day)}>{label}</button> : label}</li>;
      })}
    </ul></Disclosure>
  </>;
}
export function GoalProgressCard({goal,today,initialDay,summary,summaryError,onSaved,opinionSlot}:{
  goal:Goal;today:string;initialDay?:string;summary?:ProgressSummary;summaryError?:string;onSaved:()=>void;opinionSlot?:ReactNode;
}) {
  const [draft,setDraft]=useState<ProgressDraft|null>(null);
  const [day,setDay]=useState(initialDay ?? today);
  const [view,setView]=useState<ProgressView|null>(null);
  const [status,setStatus]=useState<ProgressState>('판단불가');
  const [memo,setMemo]=useState('');
  const [opinion,setOpinion]=useState('');
  const [mealIds,setMealIds]=useState<string[]>([]);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [pending,setPending]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const route='goals/'+goal.id+'/progress';
  useEffect(()=>{

    const controller=new AbortController();
    call<ProgressView>(route+'?day='+day,'GET',undefined,controller.signal).then(value=>{
      if (controller.signal.aborted) return;
      setView(value);setStatus(value.record?.status ?? '판단불가');setMemo(value.record?.memo ?? '');
      setOpinion(value.record?.opinion ?? '');setMealIds(value.record?.mealIds ?? []);setDraft(null);setDirty(false);
    }).catch(reason=>{if (!controller.signal.aborted) setError(errorText(reason));});
    return ()=>controller.abort();
  },[day,route,refresh]);
  useEffect(()=>{
    if (!dirty) return;
    function warn(event:BeforeUnloadEvent) {event.preventDefault();}
    function warnNavigation(event:MouseEvent) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (anchor && !window.confirm('저장하지 않은 실천 기록을 버리시겠어요?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener('click',warnNavigation,true);
    window.addEventListener('beforeunload',warn);
    return ()=>{
      document.removeEventListener('click',warnNavigation,true);
      window.removeEventListener('beforeunload',warn);
    };
  },[dirty]);
  function discard() { return !dirty || window.confirm('저장하지 않은 실천 기록을 버리시겠어요?'); }
  function changeDay(value:string) {
    if (pending || !value || value === day || !discard()) return;
    setView(null);setError('');setNotice('');setDirty(false);setDay(value);
  }
  async function save(action:string) {
    if (!view || pending) return;
    if (action === 'remove' && !window.confirm('이 일별 기록을 목록에서 삭제하시겠어요?')) return;
    if (action === 'confirm' && (dirty || !view.record)) return;
    if (action === 'confirm' && !window.confirm('입력한 실천 결과를 확인하시겠어요?')) return;
    if (action === 'draft' && dirty && !discard()) return;
    setPending(true);setError('');setNotice('');
    try {
      const input={day,action,status,memo,opinion,mealIds,expectedRevision:view.record?.revision ?? ''};
      if (action === 'draft') {
        const result=await call<{draft:ProgressDraft}>(route,'POST',input);
        setDraft(result.draft);setStatus(result.draft.status);setMealIds(result.draft.mealIds);setDirty(true);
        setNotice('AI 초안을 생성했습니다. 내용을 검토한 뒤 기록을 저장해 주세요.');
        return;
      }
      const result=await call<{summarySync?:{state:string;message?:string}}>(route,'POST',{...input,...(draft && action === 'save' ? {draftId:draft.id} : {})});
      setDirty(false);setView(null);setRefresh(value=>value+1);onSaved();
      setNotice(result.summarySync?.message ?? (action==='sync' ? result.summarySync?.state==='synced' ? '목표 요약을 동기화했습니다.' : '목표 요약이 최신 상태입니다.' : action === 'remove' ? '기록을 삭제했습니다.' : '실천 기록을 저장했습니다.'));
    } catch (reason) {setError(errorText(reason));}
    finally {setPending(false);}
  }

  const confirmed=view?.record?.confirmed || view?.record?.instructorConfirmed || !!view?.record?.diagnostic;
  const editable=view && !view.hidden && !confirmed && !pending;
  return <section className="period-stack goal-progress">
    <h3>이번 주 실천 현황</h3>
    {summary?<Counts summary={summary} onSelectDay={changeDay}/>:<p>{summaryError??'실천 현황을 불러오는 중입니다.'}</p>}
    {goal.evaluatedAt&&<p>최근 평가일 {goal.evaluatedAt.slice(0,10)}</p>}
    <div className="progress-editor period-stack">
      <h3>일별 기록</h3><label htmlFor={'progress-day-'+goal.id}>평가 날짜</label>
      <input id={'progress-day-'+goal.id} type="date" value={day} disabled={pending} onChange={event=>changeDay(event.target.value)}/>
      {!view&&!error&&<p role="status">일별 기록을 불러오는 중입니다.</p>}
      <section className="goal-evaluation-result"><h3>평가 결과</h3>
        {view?.hidden?<p className="goal-privacy-state">근거 비공개 · 관련 식단의공유가 해제되어 기록 내용을 표시할 수 없습니다.</p>:
          view&&<><AchievementBadge status={draft?.status??view.record?.status}/>{draft&&<p>미저장 AI 초안</p>}
            {view.record?.confirmed&&<p className="pill">사용자 확인 완료</p>}
            {view.record?.instructorConfirmed&&<p className="pill">강사 확정</p>}
            {view.record?.diagnostic&&<p role="alert">{view.record.diagnostic}</p>}
            {view.record&&<p className="diary-small">평가 출처 {view.record.source} · 기준 {view.record.criterion??'기준 미기록'}</p>}</>}
      </section>
      <section className="goal-criterion-block"><h3>실천 및 평가 기준</h3>
        <p>{goal.criteria||'등록된 실천 기준이 없습니다.'}</p>
        {view?.record?.criterionSnapshot&&<p className="report-copy">저장 당시 실천 기준 · {view.record.criterionSnapshot}</p>}
        {view?.record?.needsReview&&<p role="status" className="error">원본 식단 또는 실천 기준이 변경됐습니다. 기존 평가를 보존했습니다. 재검토해 주세요.</p>}
        {view?.record&&view.record.needsReview===undefined&&<p>원본 변경 비교 정보가 없는 기존 평가입니다.</p>}
      </section>
      {view&&!view.hidden&&<>
        <div className="goal-evidence-block">
          {!draft?.evidence&&!view.record?.evidence&&<section><h3>평가 근거</h3><p className="diary-muted">공개된 평가 근거가 없습니다.</p></section>}
        {(draft?.evidence || view.record?.evidence) && <section>
          <h3>{draft ? '미저장 AI 초안' : '평가 근거'}</h3>
          <p className="report-copy">{draft?.evidence ?? view.record?.evidence}</p><p>기록에 명시된 근거입니다. 사진의 제공량·실제 섭취량·영양소 수치는 확인 없이 추정하지 않습니다.</p>
        </section>}

        {view.hydration && <p>수분 평가는 일별 화면의 수분 기록을 수정하면 합계 기준으로 재계산됩니다.</p>}
        {!!view.water?.length && <section><h3>관련 수분 기록</h3><ul>{view.water.map(row=>
          <li key={row.id}>{new Date(row.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'})} · {row.kind} · {row.amount===null ? '용량 미확인' : row.amount+'mL'} · {row.accuracy}</li>
        )}</ul><Link href={'/review?date='+day}>수분 기록 보기</Link></section>}

        </div>
        <div className="goal-opinion-block">
        {view.record && <section className="goal-settings">
          {view.record.opinion&&<FeedbackMessage text={view.record.opinion} date={day} label="일별 강사 의견 · 저장된 원문"/>}
          <label htmlFor={'progress-opinion-'+goal.id}>일별 강사 의견</label>
          <textarea id={'progress-opinion-'+goal.id} value={opinion} maxLength={1200} disabled={pending}
            onChange={event=>{setOpinion(event.target.value);setDirty(true);}}/>
          <div><button disabled={pending || !opinion.trim()} onClick={()=>void save('opinion')}>일별 강사 의견 저장</button></div>
        </section>}
        {opinionSlot}
        </div>
        <section className="goal-manual-editor"><h3>실천 기록 직접 관리</h3>
        <label htmlFor={'progress-state-'+goal.id}>달성 상태</label>
        <select id={'progress-state-'+goal.id} value={status} disabled={!editable || !view.meals.length} onChange={event=>{
          setStatus(event.target.value as ProgressState);setDirty(true);
        }}>{progressStates.map(item=><option key={item}>{item}</option>)}</select>
        {!view.meals.length && <p>{view.hydration ? '수분 기록은 공유 식단과 별도로 집계합니다. 아래 관련 수분 기록을 확인해 주세요.' : '공유 식단이 없어 달성 여부를 판단할 수 없습니다.'}</p>}
        {view.meals.length>0 && <fieldset disabled={!editable}><legend>관련 식단</legend>
          {view.meals.map(meal=><div className="goal-meal" key={meal.id}><label><input type="checkbox" checked={mealIds.includes(meal.id)} onChange={event=>{
            setMealIds(previous=>event.target.checked ? [...previous,meal.id] : previous.filter(id=>id!==meal.id));setDirty(true);
          }}/> <span>{meal.category && meal.category+' · '}{new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(meal.startAt))} · {meal.title}</span></label><Link href={'/review?date='+day}>식단 보기</Link></div>)}

        </fieldset>}

        {dirty && <p role="status">{view.record ? '수정 내용이 있습니다. 저장 후 확인해 주세요.' : '저장하지 않은 기록입니다.'}</p>}
        <label htmlFor={'progress-memo-'+goal.id}>사용자 메모</label>
        <textarea id={'progress-memo-'+goal.id} value={memo} maxLength={1200} disabled={!editable}
          onChange={event=>{setMemo(event.target.value);setDirty(true);}}/>
        {!confirmed && (view.record?.source === '사용자 입력' || view.record?.source === '강사 평가') &&
          <p>직접 편집한 평가는 AI로 덮어쓰지 않습니다. 달성 상태와 메모를 직접 수정할 수 있습니다.</p>}
        <div className="goal-record-actions">
          {(view.record?.confirmed || view.record?.instructorConfirmed) && !view.record.diagnostic && <button disabled={pending || dirty} onClick={()=>void save('sync')}>목표 요약 동기화</button>}
          {confirmed ? <button disabled={pending || !!view.record?.instructorConfirmed || !!view.record?.diagnostic} onClick={()=>void save('restart')}>재평가 시작</button> : <>
            <button className="save" disabled={pending} onClick={()=>void save('save')}>기록 저장</button>
            <div className="report-actions">
              <button disabled={pending || view.hydration || view.record?.source === '사용자 입력' || view.record?.source === '강사 평가'} onClick={()=>void save('draft')}>AI 초안 생성</button>
              <button disabled={pending || dirty || !view.record} onClick={()=>void save('confirm')}>사용자 확인</button>
            </div>
          </>}
        </div>
        {!confirmed && view.record && !view.history.some(item=>item.confirmed) &&
          <Disclosure className="period-disclosure goal-record-management" title={<>기록 관리</>}>
            <button className="destructive" disabled={pending} onClick={()=>void save('remove')}>기록 삭제</button>
          </Disclosure>}

        </section>
      </>}
      {view?.hidden&&opinionSlot}
      {!!view?.history.length && <Disclosure  title={<>일별 기록 이력</>}><ol>
        {view.history.map(item=><li key={item.revision}>{item.status} · {item.confirmed ? '사용자 확인 완료' : item.source}
          {item.memo && <p>{item.memo}</p>}{item.evidence && <p>{item.evidence}</p>}{item.opinion && <p>{item.opinion}</p>}</li>)}
      </ol></Disclosure>}
      {notice && <p role="status" className="success">{notice}</p>}
      {error && <p role="alert" className="error">{error}</p>}

    </div>
  </section>;
}
