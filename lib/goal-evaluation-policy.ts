import { isDate } from './date';
import type { Progress } from './progress-contracts';
import type { Goal,GoalEvaluationSync } from './report-contracts';

export type SummarySyncResult={state:'synced'|'unchanged'|'protected'|'ineligible'|'pending';message?:string};
export function validGoalSync(value:GoalEvaluationSync):boolean {
  return !!value && value.version===1 && typeof value.progressId==='string' && !!value.progressId.trim() && typeof value.progressRevision==='string' && !!value.progressRevision.trim() &&
    isDate(value.day) && ['사용자 확인','강사 확정'].includes(value.approval) && ['AI 초안','사용자 입력','강사 평가'].includes(value.source);
}
export const evaluationApproval=(row:Progress)=>row.instructorConfirmed ? '강사 확정' as const : row.confirmed ? '사용자 확인' as const : null;
export function selectConfirmedEvaluation(records:Progress[],today:string) {
  return records.filter(row=>isDate(row.day) && row.day<=today && !row.diagnostic && evaluationApproval(row))
    .sort((a,b)=>b.day.localeCompare(a.day) || Number(!!b.instructorConfirmed)-Number(!!a.instructorConfirmed))[0];
}
export function protectsGoalSummary(goal:Goal) {
  // Manual/legacy prose has no automatic replacement policy; even a missing date does not waive protection.
  return !!goal.diagnostics?.length || (!goal.history.length && !!goal.evaluation.trim()) || goal.history.some(event=>!event.sync && event.opinion===undefined && !!event.evaluation.trim()) ||
    (!!goal.evaluatedAt && !goal.history.some(event=>event.sync));
}
