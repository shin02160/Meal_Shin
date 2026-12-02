'use client';
import Link from 'next/link';
import {useDiaryResource} from './diary-resource';
import type {Goal} from '../../lib/report-contracts';
import {useProgressSummary} from './[view]/progress-screen';
import type {PeriodType} from '../../lib/period';
import {Disclosure} from './disclosure';
export function PeriodGoalStatus({type,periodKey}:{type:PeriodType;periodKey:string}) {
 const goals=useDiaryResource<Goal[]>('goals'),progress=useProgressSummary(type,periodKey);
 return <Disclosure title="활성 개선 목표 현황">{goals.error?<p role="alert">{goals.error}</p>:!goals.data?<p role="status">목표를 불러오는 중입니다.</p>:<ul>{goals.data.filter(goal=>['진행중','유지'].includes(goal.status)).map(goal=>{const item=progress.items?.find(row=>row.goalId===goal.id);return <li key={goal.id}><Link href="/review/goals">{goal.title}</Link> · {goal.status}<p className="diary-small">{progress.error?'평가 조회 실패':item?'달성 '+item.summary.achieved+' · 부분달성 '+item.summary.partial+' · 미달성 '+item.summary.missed+' · 판단불가 '+item.summary.unknown+' · 미평가 '+item.summary.unrecorded:'평가 조회 중'}</p></li>;})}</ul>}<Link href="/review/goals">전체 목표와 실천 기록</Link></Disclosure>;
}
