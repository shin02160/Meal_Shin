import { randomUUID } from 'node:crypto';
import { collectPeriod, type PeriodInput } from './analysis-input';
import { feedbackLimit } from './contracts';
import { HttpError } from './errors';
import { importedReportScope } from './imported-report-scope';
import { reviewContext } from './review-context';
import { comparableReportFingerprint,expandedReportFingerprint,reportFingerprintMatches } from './report-fingerprint';
import { collectExpandedFingerprint,validFingerprintScope } from './period-fingerprint';
import { readWaterRange } from './water-store';
import { notionDay } from './date';
import { isReportPublished,publishedReportView } from './report-publication';
import { readReportBody } from './report-body';
import { NotionError, mealSource, queryNotion } from './notion';
import { kstDate, periodFor, type Period } from './period';
import { generateDraft } from './report-ai';
import { goalStates, type Goal, type ReportVersion, type ReportValidation } from './report-contracts';
import { createGoal, getGoal, getReport, listGoals, race, updateGoal, updateReport, versions, withReportLock, writeDraft } from './report-storage';

function scope(period: Period) { return period.type + ':' + period.key; }
function refKey(ref:PeriodInput['refs'][number]) { return ref.kind + ':' + ref.id + ':' + ref.date; }
async function matchesReportInput(row:ReportVersion,period:Period,input:PeriodInput) {
  if(!expandedReportFingerprint(row.fingerprint)) return reportFingerprintMatches(row.fingerprint,input.fingerprint);
  if(!validFingerprintScope(row.fingerprintScope)) return false;
  return reportFingerprintMatches(row.fingerprint,(await collectExpandedFingerprint(period,input,row.fingerprintScope.dependencyIds)).fingerprint);
}

function makeSourceCheck() {
  const lookups = new Map<string,Promise<Set<string>>>();
  const imports = new Map<string,Promise<boolean>>();
  const water = new Map<string,Promise<Set<string>>>();
  return async (row:Pick<ReportVersion,'sources'|'imported'|'fingerprintScope'>,period:Period,input:PeriodInput) => {
    if(row.fingerprintScope) {
      if(!validFingerprintScope(row.fingerprintScope)) return false;
      const key=scope(period);
      if(!water.has(key)) water.set(key,readWaterRange(period.start,period.until).then(rows=>new Set(rows.map(row=>row.id))));
      const available=await water.get(key)!;
      if(row.fingerprintScope.waterIds.some(id=>!available.has(id))) return false;
    }
    if (row.imported) {
      const scope = importedReportScope(period,row.imported.evidence);
      const key = scope.start+':'+scope.until;
      if (!imports.has(key)) imports.set(key,(async()=>{
        if (!input.meals.some(meal=>meal.date>=scope.start && meal.date<scope.until)) return false;
        const privateMeals = await queryNotion(mealSource(),{'공유 여부':'checkbox'}, {and:[
          {property:'공유 여부',checkbox:{equals:false}},
          {property:'식사 시작',date:{on_or_after:scope.start+'T00:00:00+09:00'}},
          {property:'식사 시작',date:{before:scope.until+'T00:00:00+09:00'}},
        ]},1);
        return privateMeals.length===0;
      })());
      return imports.get(key)!;
    }
    const available = new Set(input.refs.map(refKey));
    const external = row.sources.filter(ref=>ref.date < period.start || ref.date >= period.until);
    const missingInside = row.sources.some(ref=>ref.date >= period.start && ref.date < period.until && !available.has(refKey(ref)));
    if (missingInside) return false;
    const valid = await Promise.all(external.map(async ref=> {
      const key = ref.date.slice(0,7);
      if (!lookups.has(key)) lookups.set(key,collectPeriod(periodFor('monthly',key)).then(result=>new Set(result.refs.map(refKey))));
      return (await lookups.get(key)!).has(refKey(ref));
    }));
    return valid.every(Boolean);
  };
}
export async function readPeriod(period: Period) {
  const [input, rows] = await Promise.all([collectPeriod(period),versions(period)]);
  const final = rows.find(row => row.state === '확정');
  const current = rows[0];
  const visible = makeSourceCheck();
  const sourceAccess = new Map<string,boolean>();
  const readable = async (row:ReportVersion) => {
    const shared=await visible(row,period,input);sourceAccess.set(row.id,shared);
    return isReportPublished(row) || shared;
  };
  const available=new Set(input.refs.map(refKey));
  const forReader=(row:ReportVersion) => isReportPublished(row) && !sourceAccess.get(row.id) ? publishedReportView(row,available) : row;
  const [showCurrent,showFinal] = await Promise.all([
    current && readable(current), final && readable(final),
  ]);
  const candidates = rows.filter(row=>row.draft || row.imported);
  const access = new Map<string,boolean>();
  if (current) access.set(current.id,!!showCurrent);
  if (final) access.set(final.id,!!showFinal);
  let analysis:ReportVersion|null = null;
  for (const row of candidates) {
    if (!access.has(row.id)) access.set(row.id,await readable(row));
    if (access.get(row.id)) {analysis=row;break;}
  }
  const saved = candidates[0];
  const validations=new Map<string,ReportValidation>();
  for(const row of rows) {
    if(!comparableReportFingerprint(row.fingerprint)) {validations.set(row.id,'unverified');continue;}
    if(expandedReportFingerprint(row.fingerprint) && !validFingerprintScope(row.fingerprintScope)) {validations.set(row.id,'unverified');continue;}
    if(!sourceAccess.has(row.id)) sourceAccess.set(row.id,await visible(row,period,input));
    if(!sourceAccess.get(row.id)) {validations.set(row.id,'unavailable');continue;}
    try {validations.set(row.id,await matchesReportInput(row,period,input)?'matched':'changed');}
    catch {validations.set(row.id,'unavailable');}
  }
  const validationFor = (row:ReportVersion|undefined):ReportValidation|null => {
    if (!row) return null;
    return validations.get(row.id)!;
  };
  // Body access requires either verified sharing or explicit report publication approval.
  if (analysis?.imported) analysis.imported.body = await readReportBody(analysis.id);
  const context=await reviewContext(period,input);
  return {context,period,stats:input.stats,daily:input.daily,analysis:analysis ? forReader(analysis) : null,historyId:final?.id,
    reportExists:rows.length>0,
    savedAnalysis:saved ? {version:saved.version,state:saved.state,access:access.get(saved.id) ? 'visible' as const : 'protected' as const,validation:validationFor(saved)!,...(isReportPublished(saved)?{publicationApproved:true as const}:{})} : null,
    validation:validationFor(saved ?? current),
    restrictedReport:current && !showCurrent ? {version:current.version,state:current.state} : undefined,
    needsReview:[current,final,analysis].some(row=>row && validationFor(row)==='changed'),
    currentStale:validationFor(current)==='changed',
    current:current && showCurrent ? forReader(current) : null,
    final:final && showFinal ? forReader(final) : null,
    latestVersion:current?.version ?? 0,
  };
}

async function weeklyReferences(period: Period, input:PeriodInput) {
  if (period.type === 'weekly') return [];
  const visible = makeSourceCheck();
  const reports = await Promise.all(input.stats.weeks.map(async ({key}) => {
    const week = periodFor('weekly',key);
    if (week.start < period.start || week.end > period.end) return null;
    const row = (await versions(week)).find(entry => entry.state === '확정');
    if (!row) return null;
    const original = await collectPeriod(week);
    if (!await matchesReportInput(row,week,original) || !await visible(row,week,original)) return null;
    return row;
  }));
  return reports.filter(row => row !== null);
}

function makeVisibilityCheck() {
  const visible = makeSourceCheck();
  const inputs = new Map<string,Promise<PeriodInput>>();
  const reports = new Map<string,Promise<Awaited<ReturnType<typeof getReport>> | null>>();
  return (id:string) => {
    if (!id) return Promise.resolve(null);
    if (!reports.has(id)) reports.set(id,(async () => {
      try {
        const report = await getReport(id);
        if (report.row.state !== '확정') return null;
        const key = scope(report.period);
        if (!inputs.has(key)) inputs.set(key,collectPeriod(report.period));
        return await visible(report.row,report.period,await inputs.get(key)!) ? report : null;
      } catch (error) {
        if ((error instanceof HttpError && error.status === 404) ||
            (error instanceof NotionError && error.upstreamStatus === 404)) return null;
        throw error;
      }
    })());
    return reports.get(id)!;
  };
}

async function visibleGoal(goal:Goal, visible:ReturnType<typeof makeVisibilityCheck>) {
  // Tracker goals exist independently of the publication state of their source report.
  const reportVisible = !goal.reportId || !!await visible(goal.reportId);
  const synced=goal.history.some(event=>event.sync) ? (await import('./goal-progress')).makeSyncedEvaluationVisibility(goal) : null;
  const history = (await Promise.all(goal.history.map(async event => {
    if(event.sync) {
      return await synced!(event) ? event : null;
    }
    return !event.reportId || await visible(event.reportId) ? event : null;
  }))).filter(event => event !== null);
  const evaluation=history.filter(event=>event.opinion===undefined && event.evaluation.trim()).at(-1);
  return {...goal,source:reportVisible ? goal.source : '',reportId:reportVisible ? goal.reportId : '',
    history,evaluation:evaluation?.evaluation ?? '',
    evaluatedAt:goal.history.some(event=>event.sync) ? evaluation?.sync?.day ?? (evaluation && !evaluation.legacy ? notionDay(evaluation.at) : '') : goal.evaluatedAt};
}
export async function publicGoals() {
  const visible = makeVisibilityCheck();
  const safe = await Promise.all((await listGoals()).map(goal=>visibleGoal(goal,visible)));
  return [...new Map(safe.map(goal=>[goal.id,goal])).values()];
}

export async function generatePeriod(period: Period, regenerate: boolean, expectedVersion: unknown) {
  return withReportLock(scope(period),async guard => {
    const [input, rows] = await Promise.all([collectPeriod(period),versions(period)]);
    if (!input.stats.mealCount) throw new HttpError(422,'공유된 식단 기록이 있는 기간을 선택해 주세요.');
    const latest = rows[0];
    if (rows.length>1) throw new HttpError(409,'같은 기간의 보고서가 여러 건입니다. 기존 버전을 확인한 뒤 별도 검토해 주세요.');
    if (regenerate && expectedVersion !== (latest?.version ?? 0)) throw race();
    if (latest && await matchesReportInput(latest,period,input) && await makeSourceCheck()(latest,period,input)) return latest;
    if (!regenerate && latest) throw race();
    const [goals, weekly] = await Promise.all([publicGoals(),weeklyReferences(period,input)]);
    const activeGoals = goals.filter(goal => {
      const activeAt = Date.parse(goal.history.find(event => !event.legacy && event.opinion === undefined && ['진행중','유지'].includes(event.status))?.at ?? goal.proposedAt);
      return !!goal.reportId && ['진행중','유지'].includes(goal.status) &&
        Number.isFinite(activeAt) && kstDate(activeAt) < period.start;
    });
    const visibleGoals = makeVisibilityCheck();
    const goalReports = await Promise.all(activeGoals.map(goal=>visibleGoals(goal.reportId)));
    if (goalReports.some(report=>!report)) throw race();
    const dependencies = [...weekly,...goalReports.flatMap(report=>report ? [report.row] : [])];
    const expanded=await collectExpandedFingerprint(period,input,dependencies.map(row=>row.id));
    const sources = [...new Map([...input.refs,...dependencies.flatMap(row=>row.sources)].map(ref=>[refKey(ref),ref])).values()];
    const result = await generateDraft(period,input,activeGoals,weekly.map(row => ({id:row.id,feedback:row.feedback})));
    const fresh = await collectPeriod(period);
    const freshExpanded=await collectExpandedFingerprint(period,fresh,expanded.scope.dependencyIds);
    if (freshExpanded.fingerprint !== expanded.fingerprint || !await makeSourceCheck()({sources,fingerprintScope:expanded.scope},period,fresh)) throw race();
    const version = (latest?.version ?? 0) + 1;
    return guard.create(scope(period) + ':' + version,() => writeDraft(period,{
      version,state:'AI 초안',createdAt:new Date().toISOString(),feedback:'',
      ...result,sources,fingerprint:expanded.fingerprint,fingerprintScope:expanded.scope,stats:input.stats,weeklyRefs:weekly.map(row=>row.id),actor:'anonymous',
    }));
  });
}

export async function reportHistory(id:string) {
  const {period} = await getReport(id);
  const [rows,input] = await Promise.all([versions(period),collectPeriod(period)]);
  const visible = makeSourceCheck();
  const available=new Set(input.refs.map(refKey));
  return Promise.all(rows.filter(row=>row.state === '확정').map(async row => {
    if (await visible(row,period,input)) return row;
    return isReportPublished(row) ? publishedReportView(row,available) : {id:row.id,version:row.version,confirmedAt:row.confirmedAt,hidden:true as const};
  }));
}

function validFeedback(value:unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > feedbackLimit) {
    throw new HttpError(400,'강사 의견을 1자 이상 6,000자 이하로 입력해 주세요.');
  }
  return value.trim();
}

export async function createManualPeriod(period:Period,body:Record<string,unknown>) {
  const feedback = validFeedback(body.feedback);
  return withReportLock(scope(period),async guard => {
    const [input,rows] = await Promise.all([collectPeriod(period),versions(period)]);
    const latest = rows[0];
    if (rows.length>1) throw race();
    if (body.expectedVersion !== (latest?.version ?? 0)) throw race();
    if (latest && latest.state !== '확정' && await matchesReportInput(latest,period,input) &&
        await makeSourceCheck()(latest,period,input)) throw race();
    const expanded=await collectExpandedFingerprint(period,input);
    const version = (latest?.version ?? 0) + 1;
    return guard.create(scope(period) + ':' + version,() => writeDraft(period,{
      version,state:'검토중',createdAt:new Date().toISOString(),feedback,draft:null,model:'',
      sources:input.refs,fingerprint:expanded.fingerprint,fingerprintScope:expanded.scope,stats:input.stats,weeklyRefs:[],actor:'anonymous',
    }));
  });
}

export async function editPeriod(id:string, body:Record<string,unknown>, confirm:boolean) {
  const {period} = await getReport(id);
  const feedback = validFeedback(body.feedback);
  return withReportLock(scope(period),async guard => {
    const [{row}, rows, input] = await Promise.all([getReport(id),versions(period),collectPeriod(period)]);
    if (rows[0]?.id !== id || body.expectedVersion !== row.version || body.expectedRevision !== row.revision ||
        row.state === '확정' || !await matchesReportInput(row,period,input) || !await makeSourceCheck()(row,period,input)) throw race();
    await guard.ensure();
    return updateReport(row,feedback.trim(),confirm);
  });
}

export async function proposeGoal(body: Record<string,unknown>) {
  const {reportId,index} = body;
  if (typeof reportId !== 'string' || typeof index !== 'number' || !Number.isInteger(index) || index < 0) {
    throw new HttpError(400,'목표 제안의 리포트와 항목을 확인해 주세요.');
  }
  return withReportLock('goal-proposal:' + reportId + ':' + index,async guard => {
    const visible = makeVisibilityCheck();
    const report = await visible(reportId);
    const proposed = report?.row.draft?.proposedGoals[index];
    if (!report || !proposed) throw new HttpError(404,'확정된 리포트의 목표를 찾을 수 없습니다.');
    const key = reportId + ':' + index;
    const existing = await listGoals(key);
    if (existing.length > 1) throw race();
    if (existing.length) return visibleGoal(existing[0],visible);
    return guard.create('goal:' + key,() => createGoal({key,title:proposed.title,kind:proposed.kind,
      criteria:proposed.text,status:'제안',approved:false,reportId,proposedAt:new Date().toISOString(),
      source:proposed.evidence.join(', '),
    }));
  });
}

export async function editGoal(id:string,body:Record<string,unknown>) {
  return withReportLock('goal:' + id,async guard => {
    const goal = await getGoal(id);
    if (body.expectedRevision !== goal.revision) throw race();
    const status = body.status;
    const evaluation = body.evaluation ?? '';
    const reportId = body.reportId ?? '';
    if (typeof status !== 'string' || !goalStates.includes(status as never) ||
      typeof evaluation !== 'string' || evaluation.length > 1200 || typeof reportId !== 'string') {
      throw new HttpError(400,'목표 상태와 평가 내용을 확인해 주세요.');
    }
    const visible = makeVisibilityCheck();
    if (evaluation.trim() && !reportId) throw new HttpError(400,'평가 근거로 확정 리포트를 선택해 주세요.');
    if (reportId && !await visible(reportId)) throw new HttpError(400,'공유 근거가 남아 있는 확정 리포트를 선택해 주세요.');
    if (goal.status === '종료') throw new HttpError(409,'종료된 목표입니다.');
    const event:Goal['history'][number] = {revision:randomUUID(),status,evaluation:evaluation.trim(),reportId,
      approved:goal.approved,at:new Date().toISOString(),actor:'anonymous'};
    await guard.ensure();
    return visibleGoal(await updateGoal(goal,event),visible);
  });
}

export async function saveGoalOpinion(id:string,body:Record<string,unknown>) {
  const opinion = body.opinion;
  if (typeof opinion !== 'string' || !opinion.trim() || opinion.length > 1200) {
    throw new HttpError(400,'강사 의견을 1자 이상 1,200자 이하로 입력해 주세요.');
  }
  return withReportLock('goal:' + id,async guard => {
    const goal = await getGoal(id);
    if (body.expectedRevision !== goal.revision) throw race();
    const visible = makeVisibilityCheck();
    const event:Goal['history'][number] = {
      revision:randomUUID(),at:new Date().toISOString(),actor:'anonymous',status:goal.status,
      approved:goal.approved,evaluation:'',reportId:'',opinion:opinion.trim(),
    };
    await guard.ensure();
    return visibleGoal(await updateGoal(goal,event),visible);
  });
}
