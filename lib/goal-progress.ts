import { digest, redis } from './auth';
import { randomUUID } from 'node:crypto';
import { collectPeriod } from './analysis-input';
import { mealIndicators } from './meal-indicators';
import { hydrationGoalId, waterTargetFor, waterTargets } from './water-config';
import { readWaterDay, readWaterRange } from './water-store';
import { hydrationSignature, summarizeWater } from './water-summary';
import { isDate, notionDay, shiftDate,todayKst } from './date';
import { assessmentTotals, dashboardPeriods, unrecordedDays, type DashboardRange, type GoalDashboard } from './goal-dashboard';
import { HttpError, required } from './errors';
import { mealsFor, notion, queryNotion, text, type Page } from './notion';
import { type Period } from './period';
import { publicGoals } from './period-reviews';
import { progressDraft } from './progress-ai';
import { progressStates, type Progress, type ProgressState, type ProgressSummary } from './progress-contracts';
import type { Goal,GoalEvent } from './report-contracts';
import { appendSyncedGoalEvaluation,getGoal,race, uuid, withReportLock } from './report-storage';
import { evaluationApproval,protectsGoalSummary,selectConfirmedEvaluation,validGoalSync,type SummarySyncResult } from './goal-evaluation-policy';

const source = () => required('NOTION_GOAL_PROGRESS_DATA_SOURCE_ID');
export const progressFields = {
  '강사 확정':'checkbox','평가 날짜':'date','개선 목표':'relation','관련 식단':'relation','관련 수분 기록':'relation','달성 상태':'select','AI 평가 근거':'rich_text',
  '사용자 확인':'checkbox','사용자 메모':'rich_text','강사 의견':'rich_text','평가 출처':'select','평가 기준 버전':'rich_text',
};
type Snapshot = Omit<Progress,'historyCount'> & {evidenceMealIds?:string[]};
type Meta = {hydrationInput?:string; criterionSnapshot?:string; input?:string; criterion:string; revision:string; deleted:boolean; evidenceMealIds?:string[]; history:Snapshot[]};
type Entry = {record:Progress; meta:Meta;summaryEligible:boolean};
const legacyMeta = (page:Page):Meta => ({criterion:text(page.properties['평가 기준 버전']?.rich_text) || '기준 미기록',revision:page.last_edited_time ?? '',deleted:false,history:[]});
const rich = (value:string) => {
  const chars = Array.from(value);
  const rich_text = [];
  for(let i=0;i<chars.length;i+=900) rich_text.push({type:'text',text:{content:chars.slice(i,i+900).join('')}});
  if (rich_text.length > 100) throw new HttpError(422,'기록 이력의 저장 한도를 초과했습니다.');
  return {rich_text};
};
function decode(page:Page):Entry {
  const p = page.properties;
  const value = text(p['평가 기준 버전']?.rich_text);
  let meta = legacyMeta(page);
  let diagnostic:string|undefined;
  if (/^[\s]*[{[]/.test(value)) {
    try {
      const parsed = JSON.parse(value);
      const ids=(v:unknown)=>v===undefined || Array.isArray(v) && v.every(id=>typeof id==='string');
      if (!parsed || !ids(parsed.evidenceMealIds) || typeof parsed.criterion !== 'string' || typeof parsed.revision !== 'string' ||
          typeof parsed.deleted !== 'boolean' || !Array.isArray(parsed.history) ||
          parsed.history.some((row:Snapshot)=>!row || !Array.isArray(row.mealIds) || !ids(row.mealIds) || !ids(row.waterIds) || !ids(row.evidenceMealIds) || typeof row.day !== 'string' || typeof row.evidence !== 'string' || typeof row.confirmed !== 'boolean')) throw new Error();
      meta = parsed;
    } catch { meta.criterion='이력 확인 필요 (원문 보존)'; diagnostic = '평가 이력 형식을 읽을 수 없습니다. 원문을 보존했으며 수정은 차단됩니다.'; }
  }
  if ((p['개선 목표']?.relation?.length ?? 0) !== 1 || p['개선 목표']?.has_more) {
    diagnostic = '목표 관계가 누락되었거나 여러 개입니다. 원본 확인이 필요합니다.';
  }
  if (p['관련 식단']?.has_more || p['관련 수분 기록']?.has_more) throw new HttpError(409,'관련 식단 개수가 확인 가능한 한도를 초과했습니다.');
  const status = p['달성 상태']?.select?.name as ProgressState;
  const source = p['평가 출처']?.select?.name;
  return {meta,summaryEligible:progressStates.includes(status) && ['AI 초안','사용자 입력','강사 평가'].includes(source ?? ''),record:{
    id:page.id,goalId:p['개선 목표']?.relation?.length===1 ? p['개선 목표'].relation[0].id : '',day:notionDay(p['평가 날짜']?.date?.start ?? ''),
    criterion:meta.criterion,criterionSnapshot:meta.criterionSnapshot,revision:meta.revision,status:progressStates.includes(status) ? status : '판단불가',
    waterIds:p['관련 수분 기록']?.relation?.map(row=>row.id) ?? [],mealIds:p['관련 식단']?.relation?.map(row=>row.id) ?? [],evidence:text(p['AI 평가 근거']?.rich_text),
    memo:text(p['사용자 메모']?.rich_text),opinion:text(p['강사 의견']?.rich_text),
    confirmed:p['사용자 확인']?.checkbox === true,instructorConfirmed:p['강사 확정']?.checkbox === true,diagnostic,
    source:source === 'AI 초안' || source === '강사 평가' ? source : '사용자 입력',historyCount:meta.history.length,
  }};
}
function validateDay(day:unknown) {
  if (typeof day !== 'string' || !isDate(day) || day === '9999-12-31') throw new HttpError(400,'평가 날짜를 확인해 주세요.');
  return day;
}
async function goalFor(id:string) {
  if (!uuid.test(id)) throw new HttpError(404,'목표를 찾을 수 없습니다.');
  const goal = (await publicGoals()).find(goal=>goal.id === id);
  if (!goal) throw new HttpError(404,'목표를 찾을 수 없습니다.');
  return goal;
}
async function one(goalId:string,day:string) {
  const rows = (await queryNotion(source(),progressFields,{and:[
    {property:'평가 날짜',date:{on_or_after:shiftDate(day,-1)}},
    {property:'평가 날짜',date:{before:shiftDate(day,1)}},{property:'개선 목표',relation:{contains:goalId}},
  ]})).map(decode).filter(row=>row.record.day===day);
  if (rows.some(row=>row.record.goalId!==goalId)) throw new HttpError(409,'목표 관계가 불명확한 평가가 있습니다. 자동 연결이나 신규 생성을 하지 않습니다.');
  if (rows.length > 1) throw race();
  return rows[0];
}
function safeRecord(entry:Entry|undefined, shared:Set<string>, sharedWater=new Set<string>()) {
  if (!entry || entry.meta.deleted) return null;
  const {record} = entry;
  if ([...record.mealIds,...(entry.meta.evidenceMealIds ?? [])].some(id=>!shared.has(id))) return null;
  if (record.waterIds?.some(id=>!sharedWater.has(id))) return null;
  return record;
}
async function eligibleSummary(entry:Entry,goal:Goal) {
  const row=entry.record;
  if(!entry.summaryEligible || row.diagnostic || !evaluationApproval(row) || !isDate(row.day) || row.day>todayKst() ||
    (goal.id===hydrationGoalId && !waterTargetFor(row.day))) return null;
  const [meals,water]=await Promise.all([mealsFor(row.day),row.waterIds?.length || entry.meta.hydrationInput ? readWaterDay(row.day) : Promise.resolve([])]);
  if(!safeRecord(entry,new Set(meals.map(row=>row.id)),new Set(water.map(row=>row.id)))) return null;
  if(entry.meta.criterionSnapshot!==undefined && entry.meta.criterionSnapshot!==goal.criteria) return null;
  if(entry.meta.input && !matchesInput(entry.meta.input,meals,goal.criteria)) return null;
  if(entry.meta.hydrationInput && entry.meta.hydrationInput!==hydrationSignature(row.day,water)) return null;
  return row;
}
const summaryText=(row:Progress)=>row.day+' · '+row.status+' · '+evaluationApproval(row)+' ('+row.source+')';
export function makeSyncedEvaluationVisibility(goal:Goal) {
  const records=new Map<string,Promise<Progress|null>>();
  return async(event:GoalEvent)=>{
    if(!event.sync || !validGoalSync(event.sync)) return false;
    const day=event.sync.day;
    if(!records.has(day)) records.set(day,one(goal.id,day).then(entry=>entry?eligibleSummary(entry,goal):null));
    const row=await records.get(day)!;
    return !!row && row.id===event.sync.progressId && row.revision===event.sync.progressRevision &&
      evaluationApproval(row)===event.sync.approval && row.source===event.sync.source && event.evaluation===summaryText(row);
  };
}
export async function syncGoalEvaluation(goalId:string):Promise<SummarySyncResult> {
  return withReportLock('goal:'+goalId,async guard=>{
    const goal=await getGoal(goalId);
    if(protectsGoalSummary(goal)) return {state:'protected',message:'기존 수동 평가와 최종 평가일을 보존했습니다.'};
    if(!['진행중','유지'].includes(goal.status)) return {state:'ineligible',message:'진행중 또는 유지 중인 목표만 요약을 동기화합니다.'};
    const pages=await queryNotion(source(),progressFields,{property:'개선 목표',relation:{contains:goalId}});
    const entries=pages.map(decode);
    if(entries.some(entry=>entry.record.diagnostic || entry.record.goalId!==goalId) ||
      new Set(entries.filter(e=>!e.meta.deleted).map(e=>e.record.day)).size!==entries.filter(e=>!e.meta.deleted).length) {
      return {state:'protected',message:'중복 또는 불명확한 평가 관계가 있어 요약 동기화를 중단했습니다.'};
    }
    const row=selectConfirmedEvaluation(entries.filter(e=>!e.meta.deleted).map(e=>e.record),todayKst());
    if(!row) return {state:'ineligible',message:'사용자 확인 또는 강사 확정이 있는 평가가 없습니다.'};
    const entry=entries.find(e=>e.record.id===row.id)!;
    if(!await eligibleSummary(entry,goal)) return {state:'protected',message:'평가 근거의 공유 범위나 기준이 변경되어 요약을 보존했습니다.'};
    const previous=goal.history.filter(event=>event.sync).at(-1)?.sync;
    if(previous && notionDay(goal.evaluatedAt)!==previous.day) return {state:'protected',message:'목표 요약과 최종 평가일이 달라 기존 값을 보존했습니다.'};
    if(previous?.progressId===row.id && previous.progressRevision===row.revision && goal.history.filter(event=>event.sync).at(-1)?.evaluation!==summaryText(row)) {
      return {state:'protected',message:'직접 수정된 목표 요약을 보존했습니다.'};
    }
    if(previous && (previous.day>row.day || previous.progressId===row.id && previous.progressRevision===row.revision ||
      previous.day===row.day && previous.approval==='강사 확정' && !row.instructorConfirmed)) return {state:'unchanged'};
    const approval=evaluationApproval(row)!;
    const event:GoalEvent={revision:randomUUID(),at:new Date().toISOString(),status:goal.status,approved:goal.approved,
      reportId:'',actor:'anonymous',evaluation:summaryText(row),
      sync:{version:1,progressId:row.id,progressRevision:row.revision,day:row.day,approval,source:row.source}};
    // Re-read immediately before the locked write; preserve concurrent external edits and all prior history.
    const fresh=await getGoal(goalId);
    const latest=await one(goalId,row.day);
    if(fresh.revision!==goal.revision || JSON.stringify(fresh)!==JSON.stringify(goal) ||
      !latest || latest.record.revision!==row.revision || !await eligibleSummary(latest,fresh)) throw race();
    await guard.ensure();
    await appendSyncedGoalEvaluation(fresh,event);
    return {state:'synced'};
  });
}
export async function readProgress(goalId:string,date:unknown) {
  const day = validateDay(date);
  const goal = await goalFor(goalId);
  const [entry,meals] = await Promise.all([one(goalId,day),mealsFor(day)]);
  const water = entry?.record.waterIds?.length || entry?.meta.hydrationInput || entry?.meta.history.some(row=>row.waterIds?.length)
    ? await readWaterDay(day) : [];
  const sharedWater = new Set(water.map(row=>row.id));
  const record = safeRecord(entry,new Set(meals.map(meal=>meal.id)),sharedWater);
  const history = (entry?.meta.history ?? []).filter(row=>[...row.mealIds,...(row.evidenceMealIds ?? [])].every(id=>meals.some(meal=>meal.id===id)) && (row.waterIds ?? []).every(id=>sharedWater.has(id)));
  const needsReview = record && entry?.meta.hydrationInput ? (entry.meta.hydrationInput !== hydrationSignature(day,water) || (entry.meta.criterionSnapshot!==undefined && entry.meta.criterionSnapshot!==goal.criteria)) : record && entry?.meta.input ? !matchesInput(entry.meta.input,meals,goal.criteria) : undefined;
  return {hydration:goalId===hydrationGoalId,water:water.filter(row=>record?.waterIds?.includes(row.id)).map(({id,at,kind,amount,accuracy})=>({id,at,kind,amount,accuracy})),
    record:record ? {...record,needsReview} : null,history,meals:meals.map(({id,title,category,startAt})=>({id,title,category,startAt})),
    hidden:!!entry && !entry.meta.deleted && !record};
}

function shortText(value:unknown) {
  if (typeof value !== 'string' || value.length > 1200) throw new HttpError(400,'메모와 의견을 각각 1,200자 이하로 입력해 주세요.');
  return value.trim();
}
type Preview = {goalId:string;day:string;revision:string;status:ProgressState;evidence:string;mealIds:string[];input:string};
const previewKey = (id:string) => 'meal:v131:progress-preview:' + id;
const legacyInputSignature = (meals:Awaited<ReturnType<typeof mealsFor>>,criterion:string) =>
  JSON.stringify({criterion,meals:meals.map(({id,startAt,endAt,category,foods})=>({id,startAt,endAt,category,foods}))});

export const inputSignature = (meals:Awaited<ReturnType<typeof mealsFor>>,criterion:string) =>
  'gp-input-v2:'+digest(legacyInputSignature([...meals].sort((a,b)=>a.id.localeCompare(b.id)),criterion));
export function matchesInput(stored:string,meals:Awaited<ReturnType<typeof mealsFor>>,criterion:string) {
  if (stored.startsWith('gp-input-v2:')) return stored===inputSignature(meals,criterion);
  // Legacy signatures contained this exact JSON payload; normalize only ordering for reads.
  try {
    const legacy = JSON.parse(stored);
    return legacyInputSignature([...meals].sort((a,b)=>a.id.localeCompare(b.id)),criterion) ===
      JSON.stringify({...legacy,meals:[...legacy.meals].sort((a,b:{id:string})=>a.id.localeCompare(b.id))});
  } catch { return false; }
}

async function previewProgress(goalId:string,day:string,body:Record<string,unknown>) {
  if (goalId === hydrationGoalId) throw new HttpError(409,'수분 평가는 수분 기록을 수정하면 합계 기준으로 재계산됩니다.');
  const goal = await goalFor(goalId);
  const [entry,meals] = await Promise.all([one(goalId,day),mealsFor(day)]);
  const current = safeRecord(entry,new Set(meals.map(meal=>meal.id)));
  if (entry && !entry.meta.deleted && !current) throw race();
  if (current?.source === '사용자 입력' || current?.source === '강사 평가') {
    throw new HttpError(409,'직접 편집한 평가는 AI 생성으로 덮어쓸 수 없습니다. 기존 기록을 직접 수정해 주세요.');
  }
  if (current?.diagnostic || current?.instructorConfirmed || current?.confirmed || (body.expectedRevision ?? '') !== (current?.revision ?? '')) throw race();
  const candidates = meals.slice(0,20);
  const result = candidates.length && goal.criteria.trim() ?
    await progressDraft(goal.criteria,candidates.map(({startAt,endAt,category,foods})=>({startAt,endAt,category,foods:foods.slice(0,700)}))) :
    {status:'판단불가' as const,evidence:candidates.length ? '목표의 실천 기준이 없어 판단할 수 없습니다.' : '공유된 식단 기록이 없습니다.'};
  const refreshed = await mealsFor(day);
  if (inputSignature(refreshed,goal.criteria) !== inputSignature(meals,goal.criteria)) throw race();
  const draftId = randomUUID();
  const draft = {...result,mealIds:candidates.map(meal=>meal.id)};
  const preview:Preview = {...draft,goalId,day,revision:current?.revision ?? '',input:inputSignature(meals,goal.criteria)};
  await redis('SET',previewKey(draftId),JSON.stringify(preview),'EX',1800);
  return {draft:{id:draftId,...draft}};
}

export async function saveProgress(goalId:string,body:Record<string,unknown>) {
  const day = validateDay(body.day);
  const action = body.action;
  if(goalId===hydrationGoalId && !waterTargetFor(day)) throw new HttpError(400,'수분 목표는 2026-11-29부터 적용됩니다.');
  if (action === 'draft') return previewProgress(goalId,day,body);
  if (action === 'sync') {
    await goalFor(goalId);
    const entry=await one(goalId,day);
    if(!entry || entry.record.revision!==body.expectedRevision) throw race();
    return {summarySync:await syncGoalEvaluation(goalId)};
  }
  if (action !== 'save' && action !== 'confirm' && action !== 'restart' && action !== 'remove' && action !== 'opinion') {
    throw new HttpError(400,'평가 작업을 확인해 주세요.');
  }
  const goal = await goalFor(goalId);
  const saved=await withReportLock('progress:'+goalId+':'+day,async guard=>{
    const [entry,meals] = await Promise.all([one(goalId,day),mealsFor(day)]);
    const existing = entry?.record;
    if (existing?.diagnostic || existing?.instructorConfirmed) throw new HttpError(409,'이력 확인이 필요하거나 강사 확정된 평가입니다. 원본을 보존했습니다.');
    const active = !!entry && !entry.meta.deleted;
    const shared = new Set(meals.map(meal=>meal.id));
    const water = entry?.record.waterIds?.length ? await readWaterDay(day) : [];
    const current = safeRecord(entry,shared,new Set(water.map(row=>row.id)));
    if ((body.expectedRevision ?? '') !== (active ? existing?.revision : '')) throw race();
    if (active && !current) throw new HttpError(409,'공유가 해제된 식단이 있어 이 기록을 수정할 수 없습니다.');
    if (active && existing?.confirmed && action !== 'restart' && action !== 'opinion') {
      throw new HttpError(409,'확인된 기록은 재평가를 시작한 뒤 수정할 수 있습니다.');
    }
    if (action === 'remove' && entry?.meta.history.some(item=>item.confirmed)) {
      throw new HttpError(409,'이전에 확인된 평가가 있는 기록은 삭제할 수 없습니다.');
    }
    if ((action === 'confirm' || action === 'remove' || action === 'restart' || action === 'opinion') && !current) throw race();
    const base:Progress = current ?? {id:'',goalId,day,revision:'',status:'판단불가',mealIds:[],
      confirmed:false,source:'사용자 입력',memo:'',opinion:'',evidence:'',historyCount:0};
    let next = {...base};
    let evidenceMealIds = entry?.meta.evidenceMealIds ?? (base.evidence ? base.mealIds : []);
    let aiStatus:ProgressState|undefined;
    if (action === 'save') {
      if (!progressStates.includes(body.status as never)) throw new HttpError(400,'달성 상태를 확인해 주세요.');
      const requested = Array.isArray(body.mealIds) ? body.mealIds : [];
      if (requested.length > 20 || !requested.every(id=>typeof id === 'string' && shared.has(id))) {
        throw new HttpError(400,'선택한 날짜의 공유 식단만 연결할 수 있습니다.');
      }
      if (body.draftId !== undefined) {
        if (active && (base.source !== 'AI 초안' || base.confirmed)) throw race();
        if (typeof body.draftId !== 'string' || !uuid.test(body.draftId)) throw race();
        const stored = await redis<Preview|string|null>('GET',previewKey(body.draftId));
        const preview:Preview|null = typeof stored === 'string' ? JSON.parse(stored) : stored;
        if (!preview || preview.goalId !== goalId || preview.day !== day || preview.revision !== base.revision ||
            preview.input !== inputSignature(meals,goal.criteria)) {
          throw new HttpError(409,'AI 초안이 만료되었거나 식단이 변경되었습니다. 다시 생성해 주세요.');
        }
        aiStatus = preview.status;
        next.evidence = preview.evidence;
        evidenceMealIds = preview.mealIds;
      }
      next = {...next,status:meals.length ? body.status as ProgressState : '판단불가',
        mealIds:[...new Set(requested)],memo:shortText(body.memo ?? ''),confirmed:false,source:aiStatus === body.status && !shortText(body.memo ?? '') ? 'AI 초안' : '사용자 입력'};
    } else if (action === 'confirm') {
      next.confirmed = true;
    } else if (action === 'opinion') {
      const opinion = shortText(body.opinion);
      if (!opinion) throw new HttpError(400,'강사 의견을 입력해 주세요.');
      next.opinion = opinion;
    } else if (action === 'restart') {
      next.confirmed = false;
    }
    const history = entry?.meta.history ?? [];
    if (current) {
      const {historyCount,...snapshot} = current;
      void historyCount;
      history.push({...snapshot,evidenceMealIds:entry?.meta.evidenceMealIds ?? (current.evidence ? current.mealIds : [])});
    }
    const criterionChanged = entry?.meta.criterionSnapshot !== undefined && entry.meta.criterionSnapshot !== goal.criteria;
    const meta:Meta = {...entry?.meta,hydrationInput:entry?.meta.hydrationInput,criterion:!entry || (action === 'save' && criterionChanged)
      ? 'GP-1.1-'+digest(goal.criteria).slice(0,12) : entry.meta.criterion,
      criterionSnapshot:action === 'save' ? goal.criteria : entry?.meta.criterionSnapshot,
      input:action === 'save' ? inputSignature(meals,goal.criteria) : entry?.meta.input,revision:randomUUID(),deleted:action === 'remove',evidenceMealIds,history};
    const properties = {
      '기록명':{title:rich(day+' · '+goal.title.slice(0,150)).rich_text},'평가 날짜':{date:{start:day}},
      '개선 목표':{relation:[{id:goalId}]},'관련 식단':{relation:next.mealIds.map(id=>({id}))},
      ...(next.waterIds?.length ? {'관련 수분 기록':{relation:next.waterIds.map(id=>({id}))}} : {}),
      '달성 상태':{select:{name:next.status}},'AI 평가 근거':rich(next.evidence),'사용자 메모':rich(next.memo),
      '강사 의견':rich(next.opinion),'사용자 확인':{checkbox:next.confirmed},
      '평가 출처':{select:{name:next.source}},'평가 기준 버전':rich(JSON.stringify(meta)),
    };
    await guard.ensure();
    const write = () => existing ? notion<Page>('/pages/'+existing.id,'PATCH',{properties}) :
      notion<Page>('/pages','POST',{parent:{type:'data_source_id',data_source_id:source()},properties});
    const saved = existing ? await write() : await guard.create('progress:'+goalId+':'+day,write);
    return {record:meta.deleted ? null : decode(saved).record};
  });
  if(action!=='confirm') return saved;
  try {return {...saved,summarySync:await syncGoalEvaluation(goalId)};}
  catch {return {...saved,summarySync:{state:'pending',message:'평가는 저장했습니다. 목표 요약 동기화를 다시 시도해 주세요.'} satisfies SummarySyncResult};}
}

export function summarizeProgress(goal:Goal,period:Period,records:Progress[],today:string):ProgressSummary {
  const counts = {eligible:false,achieved:0,partial:0,missed:0,unknown:0,unrecorded:0,drafts:0,confirmed:0};
  const byDay = new Map(records.map(record=>[record.day,record]));
  const managed = goal.status === '진행중' || goal.status === '유지';
  let lastDay:string|null = null;
  const days:ProgressSummary['days'] = [];
  for(let day=period.start;day<period.until && day<=today;day=shiftDate(day,1)){
    if(goal.id===hydrationGoalId && !waterTargetFor(day)) continue;
    if (!managed && !byDay.has(day)) continue;
    counts.eligible = true;
    const record = byDay.get(day);

    days.push({day,status:record?.status ?? null,draft:!!record && !record.confirmed});
    if (!record) {counts.unrecorded++;continue;}
    lastDay = day;
    if (!record.confirmed) counts.drafts++;
    if (record.confirmed) counts.confirmed++;
    if (record.status === '달성') counts.achieved++;
    else if (record.status === '부분달성') counts.partial++;
    else if (record.status === '미달성') counts.missed++;
    else counts.unknown++;
  }
  const denominator = counts.achieved+counts.partial+counts.missed;
  return {...counts,days,rate:denominator ? Math.round(counts.achieved/denominator*1000)/10 : null,lastDay};
}

async function loadGoalProgress(period:Pick<Period,'start'|'until'>,today:string,includeLatest:boolean) {
  const [goals,input,pages] = await Promise.all([publicGoals(),collectPeriod(period),queryNotion(source(),progressFields,includeLatest ? undefined : {and:[
    {property:'평가 날짜',date:{on_or_after:shiftDate(period.start,-1)}},{property:'평가 날짜',date:{before:shiftDate(period.until,1)}},]})]);
  const mealsByDay = new Map<string,Set<string>>();
  for (const meal of input.meals) {
    const ids=mealsByDay.get(meal.date) ?? new Set<string>();
    ids.add(meal.id);
    mealsByDay.set(meal.date,ids);
  }

  const visibleRecords = new Map<string,Progress[]>();
  const hiddenDays = new Map<string,string[]>();
  let duplicates = 0;
  let unresolved = 0;
  let damaged = 0;
  const considered = new Map<string,{page:Page;entry:Entry}>();
  for (const page of pages) {
    const entry = decode(page);
    const {goalId,day}=entry.record;
    if (entry.record.diagnostic) damaged++;
    if (!goals.some(goal=>goal.id===goalId)) {unresolved++;continue;}
    if (!isDate(day) || day > today || (goalId===hydrationGoalId && !waterTargetFor(day))) continue;
    const key=goalId+':'+day;
    const previous = considered.get(key)?.page;
    if (previous) duplicates++;
    if (!previous || [page.last_edited_time ?? '',page.id].join(':') > [previous.last_edited_time ?? '',previous.id].join(':')) {
      considered.set(key,{page,entry});
    }
  }
  if (duplicates) console.warn('Duplicate goal progress records:', duplicates);
  const hasWater = [...considered.values()].some(({entry})=>entry.record.waterIds?.length);
  const waterRows = hasWater ? await readWaterRange(period.start,period.until) : [];
  const sharedWaterByDay = new Map<string,Set<string>>();
  for (const row of waterRows) {
    const day = new Date(Date.parse(row.at)+32400000).toISOString().slice(0,10);
    const ids = sharedWaterByDay.get(day) ?? new Set<string>();
    ids.add(row.id);sharedWaterByDay.set(day,ids);
  }
  const latest = new Map<string,Entry[]>();
  for (const {entry} of considered.values()) {
    const {goalId,day}=entry.record;
    if (includeLatest && !entry.meta.deleted) {
      const entries=latest.get(goalId) ?? [];
      entries.push(entry);
      latest.set(goalId,entries);
    }
    if (day < period.start || day >= period.until) continue;
    const mealIds=mealsByDay.get(day) ?? new Set<string>();
    const record=safeRecord(entry,mealIds,sharedWaterByDay.get(day));
    if (!record && !entry.meta.deleted) hiddenDays.set(goalId,[...(hiddenDays.get(goalId) ?? []),day]);
    if(record) {
      const visible = visibleRecords.get(goalId) ?? [];
      visible.push(record);
      visibleRecords.set(goalId,visible);
    }
  }
  const extraDays = new Map<string,Promise<Set<string>>>();
  async function newest(goalId:string) {
    const entries=latest.get(goalId) ?? [];
    entries.sort((a,b)=>b.record.day.localeCompare(a.record.day));
    for (const entry of entries) {
      const {day,status,confirmed}=entry.record;
      let ids = mealsByDay.get(day);
      if (!ids && (entry.record.mealIds.length || entry.meta.evidenceMealIds?.length)) {
        if (!extraDays.has(day)) extraDays.set(day,mealsFor(day).then(meals=>new Set(meals.map(meal=>meal.id))));
        ids = await extraDays.get(day);
      }
      let waterIds=sharedWaterByDay.get(day);
      if (!waterIds && entry.record.waterIds?.length) {
        waterIds=new Set((await readWaterDay(day)).map(row=>row.id));
        sharedWaterByDay.set(day,waterIds);
      }
      if (safeRecord(entry,ids ?? new Set(),waterIds)) return {day,status,confirmed};
    }
    return null;
  }
  return {goals, input, visibleRecords, hiddenDays, newest,diagnostics:[...(unresolved?['목표 관계를 확인해야 하는 평가 '+unresolved+'건 (자동 연결하지 않음)']:[]),...(damaged?['이력 또는 관계 진단이 있는 평가 '+damaged+'건']:[]),...(duplicates?['중복 평가 '+duplicates+'건 · 상세 수정 차단, 집계는 최신 기록 기준']:[])]};
}

export async function summarizeGoals(period:Period,today:string,includeLatest=false) {
  const {goals,visibleRecords,newest}=await loadGoalProgress(period,today,includeLatest);
  return Promise.all(goals.map(async goal=>({goalId:goal.id,title:goal.title,
    latest:includeLatest ? await newest(goal.id) : undefined,
    summary:summarizeProgress(goal,period,visibleRecords.get(goal.id) ?? [],today)})));
}

export async function readGoalDashboard(range:DashboardRange,today:string,reference=today):Promise<GoalDashboard> {
  const {selection,sourceRange,weeks,months} = dashboardPeriods(range,reference,today);
  const {goals,input,visibleRecords,hiddenDays,newest,diagnostics} = await loadGoalProgress(sourceRange,today,true);
  const managed = goals.filter(goal=>goal.status==='진행중' || goal.status==='유지');
  const records = goals.flatMap(goal=>visibleRecords.get(goal.id) ?? []);
  const inRange = (rows:Progress[], dates:{start:string;until:string}) =>
    rows.filter(row=>row.day>=dates.start && row.day<dates.until);
  const recordedDays = managed.map(goal=>({goalId:goal.id,days:new Set((visibleRecords.get(goal.id) ?? []).map(row=>row.day))}));
  const missingFor = (dates:{start:string;until:string}) =>
    recordedDays.reduce((sum,{goalId,days})=>sum+unrecordedDays({
      ...dates,start:goalId===hydrationGoalId && dates.start<waterTargets[0].from ? waterTargets[0].from : dates.start,
    },days),0);
  const points = (periods:Period[]) => periods.map(period=>{
    const end = period.end<today ? period.end : today;
    const pointRange = {start:period.start,until:shiftDate(end,1)};
    const indicators = mealIndicators(input.meals,pointRange);
    const pointRecords = inRange(records,period);
    return {key:period.key,start:period.start,end,unrecorded:missingFor({start:period.start,until:shiftDate(end,1)}),
      ...assessmentTotals(pointRecords),sugar:indicators.sugar,speed:indicators.speed,
      versions:[...new Set(pointRecords.map(row=>row.criterion ?? '기준 미기록'))]};
  });
  const indicators = mealIndicators(input.meals,selection);
  const selectedRecords = inRange(records,selection);
  const managedIds = new Set(managed.map(goal=>goal.id));
  const managedRecords = selectedRecords.filter(record=>managedIds.has(record.goalId));
  const expected = managed.reduce((sum,goal)=>sum+indicators.days.filter(day=>goal.id!==hydrationGoalId || waterTargetFor(day.day)).length,0);
  const assessable = assessmentTotals(managedRecords).evaluated;
  return {
    diagnostics,asOf:today,start:selection.start,end:shiftDate(selection.until,-1),updatedAt:new Date().toISOString(),
    indicators,dates:indicators.days.map(day=>day.day),
    coverage:{recorded:managedRecords.length,expected,
      rate:expected ? Math.round(managedRecords.length/expected*1000)/10 : null,
      assessableRate:expected ? Math.round(assessable/expected*1000)/10 : null},
    feedback:input.daily.filter(row=>row.date>=selection.start && row.date<selection.until).map(({id,date,feedback})=>({id,date,feedback})),
    suggestions:goals.filter(goal=>goal.status==='제안').map(({id,title,criteria})=>({id,title,criteria})),
    managed:managed.length,
    proposed:goals.filter(goal=>goal.status==='제안').length,
    unrecorded:missingFor(selection),
    totals:assessmentTotals(inRange(records,selection)),
    entries:await Promise.all(goals.map(async goal=>({
      goalId:goal.id,activeFrom:goal.id===hydrationGoalId ? waterTargets[0].from : undefined,
      hiddenDays:(hiddenDays.get(goal.id) ?? []).filter(day=>day>=selection.start && day<selection.until),totals:assessmentTotals(inRange(visibleRecords.get(goal.id) ?? [],selection)),latest:await newest(goal.id),
      assessments:inRange(visibleRecords.get(goal.id) ?? [],selection).map(({day,status,source,confirmed,criterion})=>
        ({day,status,source,confirmed,criterion:criterion ?? '기준 미기록'})),
    }))),
    weeks:points(weeks),months:points(months),
  };
}

export async function syncHydrationProgress(day:string) {
  const water=await readWaterDay(day);
  const summary=summarizeWater(day,water);
  const criterion=summary.version;
  if(!criterion) return null;
  const goal=await goalFor(hydrationGoalId);
  if(goal.status!=='진행중' && goal.status!=='유지') return '수분 목표가 진행중·유지 상태가 아니어서 평가를 보존했습니다.';
  return withReportLock('progress:'+hydrationGoalId+':'+day,async guard=>{
    const entry=await one(hydrationGoalId,day);
    if(entry && !entry.meta.deleted && (entry.record.diagnostic || entry.record.instructorConfirmed || entry.record.confirmed || entry.record.source==='사용자 입력' || entry.record.source==='강사 평가')) {
      return '사용자가 확인하거나 직접 수정한 수분 평가는 보존했습니다. 기존 평가를 재검토해 주세요.';
    }
    const signature=hydrationSignature(day,water);
    if(entry?.meta.hydrationInput===signature && !entry.meta.deleted) return null;
    const meals=await mealsFor(day);
    const shared=new Set(meals.map(row=>row.id));
    const baseMeals=entry?.record.mealIds ?? [];
    if(baseMeals.some(id=>!shared.has(id))) return '공유 해제된 식단이 연결된 기존 수분 평가는 보존했습니다.';
    const evidence='Water Log 합계 계산 · 확인 '+summary.confirmed+'mL · 추정 '+summary.estimated+
      'mL · 미확인 '+summary.unknown+'건 · 목표 '+summary.target+'mL. '+
      (summary.status==='달성' ? '확인량으로 목표를 달성했습니다.' :
        summary.provisional ? '추정량을 포함해 목표에 도달했으나 잠정치입니다.' :
          '하루 기록 완료 여부를 확인할 수 없어 판단불가로 유지합니다.');
    const waterIds=water.map(row=>row.id);
    const mealIds=[...new Set([...baseMeals,...water.flatMap(row=>row.mealIds)])];
    const history=[...(entry?.meta.history ?? [])];
    if(entry && !entry.meta.deleted) {
      const {historyCount,...snapshot}=entry.record;
      void historyCount;
      history.push(snapshot);
    }
    const meta:Meta={...entry?.meta,criterion,criterionSnapshot:goal.criteria,hydrationInput:signature,
      revision:randomUUID(),deleted:false,history};
    const properties={
      '기록명':{title:rich(day+' · '+goal.title.slice(0,150)).rich_text},'평가 날짜':{date:{start:day}},
      '개선 목표':{relation:[{id:hydrationGoalId}]},'관련 식단':{relation:mealIds.map(id=>({id}))},
      '관련 수분 기록':{relation:waterIds.map(id=>({id}))},
      '달성 상태':{select:{name:summary.status}},'AI 평가 근거':rich(evidence),
      '평가 출처':{select:{name:'AI 초안'}},'평가 기준 버전':rich(JSON.stringify(meta)),
    };
    await guard.ensure();
    if(entry) await notion('/pages/'+entry.record.id,'PATCH',{properties});
    else await guard.create('progress:'+hydrationGoalId+':'+day,()=>notion('/pages','POST',{
      parent:{type:'data_source_id',data_source_id:source()},properties,
    }));
    return null;
  });
}
