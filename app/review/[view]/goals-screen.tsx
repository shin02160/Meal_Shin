'use client';

import { Disclosure } from '../disclosure';
import { useEffect, useState } from 'react';
import { goalStates, type Goal, type ReportView } from '../../../lib/report-contracts';
import { DiaryDateNavigator,DiaryIcon } from '../diary-ui';
import { FeedbackMessage } from '../feedback-message';
import { hydrationGoalId, waterTargets } from '../../../lib/water-config';
import { GoalMealIndicators, GoalAssessmentMatrix, GoalFeedbackReferences } from './goal-evaluation-dashboard';
import { periodKey, type PeriodType } from '../../../lib/period';
import type { DashboardRange, GoalDashboard } from '../../../lib/goal-dashboard';
import { call, errorText } from './api';
import { GoalDashboardSummary, GoalDashboardTrends } from './goal-dashboard-summary';
import { RecentGoalAssessment } from './recent-goal-assessment';
import { WaterPeriodCard } from '../water-period-card';
import { GoalProgressCard, useProgressSummary } from './progress-screen';

function GoalCard({goal,today,initialDay,onSaved,progress,onProgressSaved}:{goal:Goal;today:string;initialDay?:string;onSaved:(goal:Goal)=>void;progress:ReturnType<typeof useProgressSummary>;onProgressSaved:()=>void}) {
  const [status,setStatus] = useState(goal.status);
  const [opinion,setOpinion] = useState('');
  const [evaluation,setEvaluation] = useState('');
  const [periodType,setPeriodType] = useState<PeriodType>('weekly');
  const [periodDate,setPeriodDate] = useState(today);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  async function save() {
    setPending(true);setError('');setNotice('');
    try {
      let reportId = '';
      if (evaluation.trim()) {
        const key = periodKey(periodType,periodDate);
        const report = await call<ReportView>('reports?type=' + periodType + '&key=' + key);
        if (!report.final) {setError('선택한 기간에 공개 가능한 확정 리포트가 없습니다.');return;}
        reportId = report.final.id;
      }
      const row = await call<Goal>('goals/' + goal.id,'PATCH',{
        expectedRevision:goal.revision,status,evaluation,reportId,
      });
      onSaved(row);setNotice('저장했습니다.');setEvaluation('');setStatus(row.status);
    } catch (reason) {setError(errorText(reason));}
    finally {setPending(false);}
  }

  async function saveOpinion() {
    if (pending || !opinion.trim()) return;
    setPending(true);setError('');setNotice('');
    try {
      const row = await call<Goal>('goals/' + goal.id + '/opinion','POST',{opinion,expectedRevision:goal.revision});
      onSaved(row);setOpinion('');setNotice('강사 의견을 저장했습니다.');
    } catch (reason) {setError(errorText(reason));}
    finally {setPending(false);}
  }

  const latestOpinionEvent=goal.history.findLast(event=>event.opinion);
  const latestOpinion=latestOpinionEvent?.opinion;
  const opinionContent = (<section className="goal-settings"><h3>목표 강사 의견</h3>
    <form onSubmit={event=>{event.preventDefault();void saveOpinion();}}>
      <label htmlFor={'opinion-'+goal.id}>강사 의견</label>
      {latestOpinion&&<FeedbackMessage text={latestOpinion} writtenAt={latestOpinionEvent?.at} label="목표 강사 의견 · 저장된 원문"/>}
      <textarea id={'opinion-'+goal.id} value={opinion} maxLength={1200} disabled={pending} onChange={e=>setOpinion(e.target.value)}/>
      <button className="save" disabled={pending || !opinion.trim()}>강사 의견 저장</button>
    </form>
    </section>);
  return <article className="panel goal-detail">
    <div className="section-heading"><h2>{goal.title}</h2><span className="pill">{goal.status}</span></div>

    <GoalProgressCard goal={goal} today={today} initialDay={initialDay} summary={progress.items?.find(item=>item.goalId===goal.id)?.summary} summaryError={progress.error} onSaved={onProgressSaved} opinionSlot={opinionContent}/>
    <Disclosure className="goal-settings" title={<>목표 관리</>}>
    {goal.source && <p className="report-copy">최초 근거 · {goal.source}</p>}
    {goal.evaluation && <p className="report-copy">{goal.evaluation}</p>}
    {goal.status !== '종료' && <form onSubmit={event=>{event.preventDefault();void save();}}>
      <label htmlFor={'state-'+goal.id}>진행 상태</label>
      <select id={'state-'+goal.id} value={status} disabled={pending} onChange={e=>setStatus(e.target.value)}>
        {goalStates.map(s=><option key={s}>{s}</option>)}
      </select>
      <label htmlFor={'evaluation-'+goal.id}>실천 평가</label>
      <textarea id={'evaluation-'+goal.id} value={evaluation} maxLength={1200} disabled={pending} onChange={e=>setEvaluation(e.target.value)}/>
      {evaluation.trim() && <div className="report-actions">
        <label>근거 리포트 <select value={periodType} disabled={pending} onChange={e=>setPeriodType(e.target.value as PeriodType)}><option value="weekly">주간</option><option value="monthly">월간</option></select></label>
        <label>포함 날짜 <input type="date" value={periodDate} required disabled={pending} onChange={e=>setPeriodDate(e.target.value)}/></label>
      </div>}
      <button className="save" disabled={pending}>목표 업데이트</button>
    </form>}
    </Disclosure>
    {goal.history.length > 0 && <Disclosure  title={<>변경 이력</>}>
      <ul>{goal.history.map((event,index)=><li key={index}>{event.at.slice(0,10)} · {event.status}
        {event.evaluation && <p className="report-copy">{event.evaluation}</p>}
        {event.opinion && <p className="report-copy">강사 의견 · {event.opinion}</p>}
        {event.reportId && <a href={'https://www.notion.so/'+event.reportId.replaceAll('-','')}>근거 리포트</a>}
      </li>)}</ul>
    </Disclosure>}
    {notice && <p role="status" className="success">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </article>;
}

export function GoalsScreen({today}:{today:string}) {
  const [selected,setSelected] = useState<string|null>(null);
  const [initialDay,setInitialDay] = useState(today);
  const [reference,setReference] = useState(today);
  const [filter,setFilter] = useState('전체');
  const [goals,setGoals] = useState<Goal[]|null>(null);
  const [error,setError] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [progressVersion,setProgressVersion] = useState(0);
  const [range,setRange] = useState<DashboardRange>('week');
  const [dashboardRetry,setDashboardRetry] = useState(0);
  const [result,setResult] = useState<{key:string;data?:GoalDashboard;error?:string}>();
  const dashboardKey = [range,reference,progressVersion,dashboardRetry].join(':');
  const dashboard = result?.key === dashboardKey ? result : undefined;
  const progress = useProgressSummary('weekly',periodKey('weekly',today),progressVersion,selected !== null);
  useEffect(()=>{
    if (selected !== null) return;
    const controller = new AbortController();
    call<GoalDashboard>('goals/dashboard?range='+range+'&date='+reference,'GET',undefined,controller.signal)
      .then(data=>{if (!controller.signal.aborted) setResult({key:dashboardKey,data});})
      .catch(reason=>{if (!controller.signal.aborted) setResult({key:dashboardKey,error:errorText(reason)});});
    return ()=>controller.abort();
  },[dashboardKey,range,reference,selected]);
  useEffect(()=>{
    const controller = new AbortController();
    call<Goal[]>('goals','GET',undefined,controller.signal).then(items=>{if (!controller.signal.aborted) setGoals(items);})
      .catch(reason=>{if (!controller.signal.aborted) setError(errorText(reason));});
    return ()=>controller.abort();
  },[refresh]);
  if (error) return <section className="panel"><p role="alert" className="error">{error}</p>
    <button onClick={()=>{setError('');setRefresh(refresh+1);}}>다시 불러오기</button></section>;
  if (!goals) return <p className="panel skeleton" role="status">개선 목표를 불러오는 중입니다.</p>;
  const active = goals.find(goal=>goal.id===selected);
  if (active) return <div className="period-stack">
    <a href="#goal-list" className="goal-back" onClick={event=>{
      event.preventDefault();
      setSelected(null);
    }}>개선 목표 목록으로 돌아가기</a>
    <GoalCard key={active.id} goal={active} today={today} initialDay={initialDay} progress={progress} onProgressSaved={()=>setProgressVersion(value=>value+1)}
      onSaved={row=>{setGoals(previous=>previous?.map(item=>item.id === row.id ? row : item) ?? null);setProgressVersion(value=>value+1);}}/>
  </div>;
  const visible = goals.filter(goal=>(goal.id!==hydrationGoalId || reference>=waterTargets[0].from) &&
    (filter === '전체' || goal.status === filter));
  return <div className="period-stack" id="goal-list">
    <div className="goal-list-filter"><label htmlFor="goal-dashboard-range">집계 기간</label>
      <select id="goal-dashboard-range" value={range} onChange={event=>{
        setRange(event.target.value as DashboardRange);setDashboardRetry(value=>value+1);
      }}>
        <option value="week">주간</option><option value="month">월간</option><option value="quarter">3개월</option>
      </select>
    </div>
    <div className="goal-reference-bar"><DiaryDateNavigator date={reference} minDate="1901-01-01" maxDate={today} inputId="goal-reference-date" onChange={setReference}/><button onClick={()=>{setDashboardRetry(value=>value+1);setRefresh(value=>value+1);}}>현황 새로고침</button></div>
    {dashboard?.data?.diagnostics?.map(message=><p key={message} role="status">{message}</p>)}
    {dashboard?.data&&<p className="diary-small">현재 조회 기간 {dashboard.data.start} ~ {dashboard.data.end}</p>}
    {!dashboard && <p className="panel skeleton" role="status">개선 목표 현황을 불러오는 중입니다.</p>}
    {dashboard?.error && <section className="panel">
      <p className="error" role="alert">{dashboard.error}</p>
      <button onClick={()=>setDashboardRetry(value=>value+1)}>현황 다시 불러오기</button>
    </section>}
    <div className="goals-layout"><section className="goal-primary" aria-labelledby="goal-list-heading">
    <h2 id="goal-list-heading">목표별 현황</h2>
    <div className="goal-list-filter"><label htmlFor="goal-filter">상태</label>
      <select id="goal-filter" value={filter} onChange={event=>setFilter(event.target.value)}>
        {['전체',...goalStates].map(state=><option key={state}>{state}</option>)}
      </select><span>{visible.length}개 목표</span>
    </div>
    {!visible.length && <p className="panel">이 상태에 해당하는 목표가 없습니다.</p>}
    {visible.map(goal=>{
      const entry=dashboard?.data?.entries.find(item=>item.goalId===goal.id);
      const stats=entry?.totals;
      const privateDay=entry?.hiddenDays?.includes(reference);
      const icon=goal.id===hydrationGoalId?'water':goal.kind==='식사 시간'?'clock':goal.kind==='음식 구성'?'leaf':goal.kind==='식사 습관'?'heart':'goal';
      return <article key={goal.id} className="goal-list-card">
        <span className={'goal-type-icon'+(goal.id===hydrationGoalId?' is-water':'')}><DiaryIcon name={icon}/></span>
        <div className="goal-row-content">
          <div className="section-heading"><h2>{goal.title}</h2><span className="pill">{goal.status}</span></div>
          {goal.diagnostics?.map(message=><p key={message} role="status">{message}</p>)}
          <p className="goal-row-criteria">{goal.criteria||'등록된 실천 기준이 없습니다.'}</p>
          {stats&&<p className="goal-row-totals">공개 평가 · 달성 {stats.achieved} · 부분달성 {stats.partial} · 미달성 {stats.missed} · 판단불가 {stats.unknown}</p>}
          {entry&&(privateDay&&!entry.latest?<p className="diary-small">공개 가능한 최근 평가가 없습니다.</p>:<RecentGoalAssessment assessment={entry.latest}/>)}
          {privateDay&&<p className="goal-privacy-state">선택 날짜 · 근거 비공개</p>}
          <button className="outline-action" onClick={()=>{setInitialDay(reference);setSelected(goal.id);}} aria-label={goal.title+' 달성 기록 관리'}>실천 기록 보기</button>
        </div>
      </article>;
    })}
    {dashboard?.data && <>
      <GoalAssessmentMatrix data={dashboard.data} goals={visible} onOpen={(goalId,day)=>{setInitialDay(day);setSelected(goalId);}}/>
      <Disclosure className="panel period-disclosure goal-insights" title={<>현황과 추가 집계</>}><div className="period-stack">
        <GoalDashboardSummary data={dashboard.data}/><GoalMealIndicators data={dashboard.data}/>
        <GoalDashboardTrends data={dashboard.data}/><GoalFeedbackReferences data={dashboard.data}/>
      </div></Disclosure>
    </>}
    </section><aside className="period-aside"><WaterPeriodCard range={range} reference={reference} refreshKey={dashboardRetry+progressVersion}/></aside></div>
  </div>;
}
