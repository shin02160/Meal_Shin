'use client';

import { FeedbackMessage } from '../feedback-message';
import { Disclosure } from '../disclosure';
import { useState } from 'react';
import type { GoalDashboard } from '../../../lib/goal-dashboard';
import type { Goal } from '../../../lib/report-contracts';
import { progressStates } from '../../../lib/progress-contracts';
import { AchievementBadge } from './recent-goal-assessment';

const pct = (value:number|null) => value === null ? '—' : value+'%';

export function GoalMealIndicators({data}:{data:GoalDashboard}) {
  const {speed,sugar,composition} = data.indicators;
  return <section className="panel period-stack" aria-label="식사 기록 지표">
    <h2>식사 기록 지표</h2>
    <p>기존 개선 목표와 별도로 집계합니다. 진행 중인 기간의 결과는 잠정치입니다.</p>
    <dl className="report-metrics">
      <div><dt>15분 미만 주요 식사</dt><dd>{pct(speed.rate)}</dd><p>{speed.fast}/{speed.valid}회 · 목표 25% 이하 · 낮을수록 좋음</p></div>
      <div><dt>식사시간 기록률</dt><dd>{pct(speed.recordingRate)}</dd><p>{speed.valid}/{speed.main}회 · 종료 누락·역전 {speed.invalid}건</p></div>
      <div><dt>당류 잠정 충족일</dt><dd>{sugar.candidateDays}일</dd><p>하루 1회 이하 · 주간 목표 5일</p></div>
      <div><dt>하루 기록 완료 미확인</dt><dd>{sugar.unverifiedDays}일</dd><p>저당 등 성분 미확인 {sugar.uncertainDays}일 · 미기록 {sugar.unrecordedDays}일</p></div>
    </dl>
    <p>당류는 명시된 디저트·가당 음료 표현만 분류한 잠정치입니다. 하루 전체 기록 완료를 확인할 수 없어 최종 달성으로 판정하지 않습니다.</p>
    <p>주요 식사 중 단백질 공급원 이름 확인 {composition.protein}/{composition.main}건 · 채소 이름 확인 {composition.vegetables}/{composition.main}건. 실제 섭취량·영양소 충족 여부는 판단하지 않습니다.</p>
    <Disclosure className="period-disclosure" title={<>날짜별 식사 기록 현황</>}>
      <ul className="indicator-days">{data.indicators.days.map(day=><li key={day.day}>
        <strong>{day.day}</strong><p>등록 {day.records}건 · 당류 표현 {day.sugar}회 · 성분 미확인 {day.uncertain}건</p>
        <p>{day.missingMain.length ? '미등록 끼니 '+day.missingMain.join('·')+' · 결식 여부 미확인' : '아침·점심·저녁 기록 있음'}</p>
      </li>)}</ul>
    </Disclosure>
    <p>집계 기준 {data.indicators.version} · 갱신 {new Date(data.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p>
  </section>;
}

export function GoalAssessmentMatrix({data,goals,onOpen}:{data:GoalDashboard;goals:Goal[];onOpen:(goalId:string,day:string)=>void}) {
  const [status,setStatus] = useState('전체');
  const dates = data.dates.filter(day=>status==='전체' || goals.some(goal=>
    data.entries.find(entry=>entry.goalId===goal.id)?.assessments.some(item=>item.day===day && item.status===status)));
  return <section className="panel period-stack" aria-label="날짜별 목표 평가">
    <h2>날짜별 목표 평가</h2>
    <div className="goal-list-filter"><label htmlFor="assessment-filter">평가 상태</label>
      <select id="assessment-filter" value={status} onChange={event=>setStatus(event.target.value)}>
        {['전체',...progressStates].map(value=><option key={value}>{value}</option>)}
      </select>
    </div>
    <p>평가 셀을 선택하면 해당 날짜의 근거·관련 식단·의견을 확인할 수 있습니다.</p>
    {!goals.length || !dates.length ? <p>선택 조건에 맞는 평가가 없습니다.</p> : <>
      <p className="report-table-hint">표를 좌우로 밀어 목표별 평가를 확인하세요.</p>
      <div className="report-table-scroll goal-matrix" role="region" aria-label="날짜와 목표별 평가표" tabIndex={0}>
        <table><thead><tr><th scope="col">날짜</th>{goals.map(goal=><th key={goal.id} scope="col">{goal.title}</th>)}</tr></thead>
          <tbody>{dates.map(day=><tr key={day}><th scope="row">{day}</th>{goals.map(goal=>{
            const entry=data.entries.find(entry=>entry.goalId===goal.id);
            if(entry?.activeFrom && day<entry.activeFrom) return <td key={goal.id}>적용 전</td>;
            const item=entry?.assessments.find(item=>item.day===day);
            if(status!=='전체' && item?.status!==status) return <td key={goal.id}>—</td>;
            if (entry?.hiddenDays?.includes(day)) return <td key={goal.id}><button onClick={()=>onOpen(goal.id,day)}
              aria-label={day+' '+goal.title+' 근거 비공개'}>근거 비공개</button></td>;
            return <td key={goal.id}><button onClick={()=>onOpen(goal.id,day)} aria-label={day+' '+goal.title+' '+(item?.status ?? '미평가')}>
              <AchievementBadge status={item?.status}/>
              {item && <span className="matrix-meta">{item.source} · {item.confirmed ? '사용자 확인' : '미확인'}<br/>{item.criterion}</span>}
            </button></td>;
          })}</tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}

export function GoalFeedbackReferences({data}:{data:GoalDashboard}) {
  return <section className="panel">
    <h2>피드백과 목표 제안</h2>
    <Disclosure className="period-disclosure" title={<>기간 내 일별 피드백 {data.feedback.length}건</>}>
      {data.feedback.map(row=><section key={row.id}><a href={'/review?date='+row.date}>{row.date}</a><FeedbackMessage text={row.feedback} date={row.date}/></section>)}
      {!data.feedback.length && <p>공개 가능한 피드백이 없습니다.</p>}
    </Disclosure>
    <Disclosure className="period-disclosure" title={<>기존 목표 제안 {data.suggestions.length}개</>}>
      {data.suggestions.map(goal=><section key={goal.id}><h3>{goal.title}</h3><p>{goal.criteria}</p></section>)}
      {!data.suggestions.length && <p>등록된 제안이 없습니다.</p>}
    </Disclosure>
  </section>;
}
