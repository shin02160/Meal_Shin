import {HttpError} from './errors';
import {type QuickRecord,type QuickResult,quickId,validateQuickPatch} from './quick-record-contracts';
export class QuickPreflightError extends HttpError {readonly writeNotAttempted=true;constructor(){super(503,'식품 자료 조회를 완료하지 못했습니다. 부모 기록을 유지하고 같은 요청으로 다시 시도해 주세요.');}}
export type QuickJob={input?:Record<string,unknown>;hash:string;recordId:string;expectedRevision:string;target:QuickRecord;steps:Record<string,{state:'writing'|'verified'|'failed'|'unknown_outcome';pageId?:string;expected?:unknown}>;result?:QuickResult};
export type QuickRepository={load(id:string):Promise<QuickRecord>;saveDraft(record:QuickRecord):Promise<QuickRecord>;job(id:string):Promise<QuickJob|null>;saveJob(id:string,job:QuickJob):Promise<void>;active(id:string):Promise<string|null>;setActive(id:string,requestId:string|null):Promise<void>;fingerprint(value:unknown):string;lock<T>(id:string,run:()=>Promise<T>):Promise<T>;prepare(previous:QuickRecord,next:QuickRecord):Promise<Record<string,unknown>>;write(step:string,previous:QuickRecord,next:QuickRecord,expected:unknown):Promise<string>;verify(step:string,pageId:string,previous:QuickRecord,next:QuickRecord,expected:unknown):Promise<void|string[]>;readRevision(record:QuickRecord):Promise<string>};
export async function saveQuickRecord(repo:QuickRepository,id:string,raw:Record<string,unknown>):Promise<QuickResult>{
 if(!quickId.test(id)||typeof raw.requestId!=='string'||!quickId.test(raw.requestId))throw new HttpError(422,'기록과 요청 ID를 확인해 주세요.');
 const requestId=raw.requestId,hash=repo.fingerprint({id,raw});
 return repo.lock(id,async()=>{
  let job=await repo.job(requestId);
  const active=await repo.active(id);if(active&&active!==requestId)throw new HttpError(409,'이 식사의 이전 저장 결과를 먼저 확인해 주세요. 새 요청으로 재생성하지 않습니다.');
  if(job&&job.hash!==hash)throw new HttpError(409,'같은 요청 ID에 다른 입력을 보낼 수 없습니다.');
  if(job?.result?.saveState==='saved')return job.result;
  const previous=await repo.load(id);
  if(!job){
   if(raw.expectedRevision!==previous.revision)throw new HttpError(409,'Notion 또는 다른 화면에서 변경됐습니다. 최신 기록과 내 입력을 비교해 주세요.');
   const adjusted={...raw};if(raw.intent==='start')adjusted.mode='in_progress';if(raw.intent==='start'&&!raw.start)adjusted.start={value:new Date().toISOString(),source:'record_time'};
   const next=validateQuickPatch(adjusted,previous);
   if(raw.intent==='start'){next.mode='in_progress';if(!next.start.value)next.start={value:new Date().toISOString(),source:'record_time'};}
   if(raw.intent==='finish'){next.mode='finished';if(!next.end.value)throw new HttpError(422,'종료를 누른 시각을 확인해 주세요.');}
   if(raw.intent==='draft'||!next.start.value){const record=await repo.saveDraft(next);const result:QuickResult={record,requestId,storage:'server_draft',saveState:'saved',parts:{draft:'verified'},warnings:[]};await repo.saveJob(requestId,{hash,recordId:id,expectedRevision:previous.revision,target:next,steps:{},result});return result;}
   const revision=await repo.readRevision(previous);if(revision!==previous.revision)throw new HttpError(409,'원본이 변경됐습니다. 다시 조회해 주세요.');
   const steps=await repo.prepare(previous,next);
   job={input:raw,hash,recordId:id,expectedRevision:previous.revision,target:next,steps:Object.fromEntries(Object.entries(steps).map(([step,expected])=>[step,{state:'failed' as const,expected}]))};
   await repo.saveJob(requestId,job);
   await repo.setActive(id,requestId);
  }
  const next=job.target,warnings:string[]=[];
  for(const [step,state] of Object.entries(job.steps)){
   if(state.state==='verified')continue;
   if(state.state==='writing'||state.state==='unknown_outcome'){
    if(!state.pageId){state.state='unknown_outcome';warnings.push('생성 결과를 확인 중입니다. 같은 항목을 새로 만들지 마세요.');break;}
    try{const notes=await repo.verify(step,state.pageId,previous,next,state.expected);warnings.push(...notes||[]);state.state='verified';await repo.saveJob(requestId,job);continue;}catch{warnings.push('기존 저장 결과를 확인할 수 없습니다.');break;}
   }
   state.state='writing';await repo.saveJob(requestId,job);
   try{
    state.pageId=await repo.write(step,previous,next,state.expected);
    // Persist the returned ID BEFORE read-back. A lost read-back must not recreate it.
    state.state='unknown_outcome';await repo.saveJob(requestId,job);
    const notes=await repo.verify(step,state.pageId,previous,next,state.expected);warnings.push(...notes||[]);state.state='verified';await repo.saveJob(requestId,job);
   }catch(error){
    if(state.pageId)state.state='unknown_outcome';
    else if(error instanceof QuickPreflightError)state.state='failed';
    else if(error instanceof HttpError&&[400,401,403,404,409,413,415,422,429].includes(error.status))state.state='failed';
    else state.state='unknown_outcome';
    await repo.saveJob(requestId,job);warnings.push('일부 저장 결과 확인이 필요합니다. 입력과 성공한 항목을 유지했습니다.');break;
   }
  }
  const values=Object.values(job.steps),complete=values.every(x=>x.state==='verified');
  const record=await repo.saveDraft({...next,analysisState:!complete&&next.analysisState!=='failed'?'pending':next.analysisState});
  const result:QuickResult={record,requestId,syncPending:!!job.steps.sync&&job.steps.sync.state!=='verified',storage:'notion',saveState:complete?'saved':values.some(x=>x.state==='unknown_outcome'||x.state==='writing')?'unknown_outcome':'partial',parts:Object.fromEntries(Object.entries(job.steps).map(([key,value])=>[key,value.state==='writing'?'unknown_outcome':value.state])),warnings};
  job.result=result;await repo.saveJob(requestId,job);if(complete)await repo.setActive(id,null);return result;
 });
}
