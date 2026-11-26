import { summarizeProgress } from '../lib/goal-progress';
import { periodFor } from '../lib/period';
import type { Goal } from '../lib/report-contracts';
import type { Progress } from '../lib/progress-contracts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessmentTotals, dashboardPeriods, unrecordedDays } from '../lib/goal-dashboard';

test('dashboard uses current Korean calendar week and calendar months through today', () => {
  assert.deepEqual(dashboardPeriods('week','2026-01-01').selection,{start:'2025-12-29',until:'2026-01-02'});
  assert.deepEqual(dashboardPeriods('month','2026-01-01').selection,{start:'2026-01-01',until:'2026-01-02'});
  const quarter = dashboardPeriods('quarter','2026-01-16');
  assert.deepEqual(quarter.selection,{start:'2025-11-01',until:'2026-01-17'});
  assert.deepEqual(quarter.months.map(month=>month.key),['2025-11','2025-12','2026-01']);
  assert.equal(quarter.weeks.length,6);
});

test('dashboard counts achieved, partial and missed in denominator, excluding unknown', () => {
  assert.deepEqual(assessmentTotals([{status:'달성'},{status:'부분달성'},{status:'미달성'},{status:'판단불가'}]),
    {achieved:1,partial:1,missed:1,unknown:1,evaluated:3,rate:33.3});
  assert.equal(assessmentTotals([{status:'판단불가'}]).rate,null);
  assert.equal(assessmentTotals([]).rate,null);
});

test('missing dates use the full selected range through today', () => {
  const range = dashboardPeriods('week','2026-11-18').selection;
  assert.equal(unrecordedDays(range,new Set(['2026-11-16','2026-11-18','2026-11-19'])),1);
  assert.equal(unrecordedDays(range,new Set()),3);
});

test('detail and dashboard count saved assessments independently of user confirmation', () => {
  const goal:Goal = {
    id:'sample',key:'sample',title:'샘플 목표',kind:'기타',criteria:'샘플',source:'',
    status:'진행중',approved:false,reportId:'',proposedAt:'2026-11-18',revision:'sample',
    evaluation:'',evaluatedAt:'',history:[],
  };
  const record = (day:string,status:Progress['status'],confirmed=false):Progress => ({
    id:day,day,goalId:goal.id,revision:day,status,confirmed,mealIds:[],evidence:'',memo:'',opinion:'',
    source:'사용자 입력',historyCount:0,
  });
  const records = [
    record('2026-11-16','달성'),
    record('2026-11-17','부분달성',true),
    record('2026-11-18','미달성'),
    record('2026-11-19','판단불가'),
  ];
  const summary = summarizeProgress(goal,periodFor('weekly','2026-W47'),records,'2026-11-20');
  const dashboard = assessmentTotals(records);
  assert.equal(summary.rate,dashboard.rate);
  assert.equal(summary.rate,33.3);
  assert.equal(summary.achieved+summary.partial+summary.missed,dashboard.evaluated);
  assert.equal(summary.drafts,3);
  assert.equal(summary.confirmed,1);
  assert.equal(summary.unrecorded,1);
  assert.equal(summary.unknown,1);
  const updated = [...records.slice(0,1),record('2026-11-17','미달성'),...records.slice(2)];
  assert.equal(summarizeProgress(goal,periodFor('weekly','2026-W47'),updated,'2026-11-20').partial,0);
  assert.equal(summarizeProgress({...goal,status:'보류'},periodFor('weekly','2026-W47'),records,'2026-11-20').unrecorded,0);
});