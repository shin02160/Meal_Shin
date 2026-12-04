import {timingSafeEqual,createHash} from 'node:crypto';
import {HttpError,json} from './errors';
import {redis,digest} from './auth';
import {withReportLock,limitWrites} from './report-storage';
import {NotionError,text,type Page} from './notion';
import {sleepSource,wellnessSchema} from './wellness-store';
import {normalizeSleep,validateSleepSync,sleepInstant,sleepLocalDay} from './sleep-health-normalize';
import {allSleepFields,measuredFromPage,measuredEqual,measuredSignature,sleepAutomaticProperties,sleepPropertiesMatch,sleepSyncKey,sleepRich} from './sleep-health-properties';
import {SLEEP_MANUAL_WAKE_TOLERANCE_MINUTES,sleepAutomaticFields,type SleepValidationResult,type SleepSyncResult,type MeasuredSleep} from './sleep-health-contracts';
import {SleepNotionWait,sleepNotion,querySleepPages} from './sleep-health-notion';
const failure=()=>new HttpError(503,'수면 저장 결과를 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.');
const conflict=()=>new HttpError(409,'같은 날짜의 수면 기록·출처·시각을 확인해 주세요. 자동 병합하지 않습니다.');
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
// Sleep-only retries. A create with an uncertain result is NEVER replayed.
async function writeSleep(path:string,method:'POST'|'PATCH',body:unknown,ensure:()=>Promise<void>):Promise<Page> {
 return sleepNotion<Page>(path,method,body,ensure);
}
export function authorizeSleepSync(request:Request,dryRun=false) {
 if(!dryRun&&process.env.SLEEP_SYNC_ENABLED!=='true')throw new HttpError(503,'수면 자동 연동이 비활성화되어 있습니다.');
 if(new URL(request.url).protocol!=='https:')throw new HttpError(403,'HTTPS 주소로 전송해 주세요.');
 const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1]??'';
 const hash=(s:string)=>createHash('sha256').update(s).digest();
 for(const [name,reprocess] of [['SLEEP_SYNC_TOKEN',false],['SLEEP_SYNC_REPROCESS_TOKEN',true]] as const){const expected=process.env[name];if(expected&&expected.length>=32&&token&&timingSafeEqual(hash(token),hash(expected)))return {reprocess};}
 throw new HttpError(401,'수면 동기화 인증을 확인해 주세요.');
}
async function body(request:Request){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new HttpError(422,'JSON 형식으로 전송해 주세요.');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'수면 JSON을 확인해 주세요.');let size=0,raw='';const decoder=new TextDecoder();
 for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>512*1024){await reader.cancel();throw new HttpError(413,'수면 요청 크기 제한을 초과했습니다.');}raw+=decoder.decode(part.value,{stream:true});}
 try{return JSON.parse(raw+decoder.decode());}catch{throw new HttpError(400,'수면 JSON을 확인해 주세요.');}
}
async function candidates(row:MeasuredSleep,ensure?:()=>Promise<void>){
 const pages=await querySleepPages(sleepSource(),allSleepFields,ensure);const matches:Page[]=[];
 for(const page of pages){const p=page.properties,key=text(p['동기화 키']?.rich_text),day=p['수면 날짜']?.date?.start,title=text(p['기록명']?.title),wake=p['기상']?.date?.start;
  const wakeDay=wake?(wake.includes('T')?sleepLocalDay(sleepInstant(wake),row.timeZone):wake):'';
  const titleDay=title.match(/^(\d{4}-\d{2}-\d{2}) 수면$/)?.[1]??'';
  if(key===sleepSyncKey(row.sleepDate)||day===row.sleepDate||wakeDay===row.sleepDate||titleDay===row.sleepDate){
   if(key&&key!==sleepSyncKey(row.sleepDate)||day&&day!==row.sleepDate||titleDay&&titleDay!==row.sleepDate||wakeDay&&wakeDay!==row.sleepDate)throw conflict();matches.push(page);
  }
 }
 if(matches.length>1)throw conflict();return matches[0];
}
export async function syncAppleSleep(request:Request):Promise<Response> {
 try {
  if(request.method!=='POST')return json({code:'METHOD_NOT_ALLOWED',error:'POST로 전송해 주세요.'},405,{Allow:'POST'});
  const mode=new URL(request.url).searchParams.get('dryRun');
  if(mode!==null&&mode!=='true'&&mode!=='false')throw new HttpError(422,'dryRun은 true 또는 false로 지정해 주세요.');
  const dryRun=mode==='true';
  const {reprocess}=authorizeSleepSync(request,dryRun);
  // Dry-run performs no Redis mutations or Notion reads/writes.
  if(!dryRun)await limitWrites('sleep-health',30,3600);
  const payload=await body(request);
  if(payload&&typeof payload==='object'&&'dryRun' in payload)throw new HttpError(422,'dryRun은 본문이 아닌 URL의 ?dryRun=true로 지정해 주세요.');
  const input=validateSleepSync(payload,Date.now(),reprocess),row=normalizeSleep(input);
  const empty:SleepSyncResult={status:'no_data',sleepDate:input.targetSleepDate,syncState:null,metrics:null,warnings:['NO_DATA_OR_PERMISSION_CHECK'],syncedAt:null};
  if(dryRun)return json({status:row?'validated':'no_data',dryRun:true,persisted:false,validationState:!row?'no_data':row.deviceVerification==='unverified'?'pending':'validated',measurement:row,warnings:row?.warnings??empty.warnings} satisfies SleepValidationResult);
  if(!row)return json(empty);
  // Only the server may opt in to storing unidentified measurements as pending.
  if(row.deviceVerification==='unverified'&&process.env.SLEEP_SYNC_ALLOW_UNVERIFIED!=='true')return json({status:'validation_pending',dryRun:false,persisted:false,validationState:'pending',measurement:row,warnings:row.warnings,syncedAt:null} satisfies SleepValidationResult);
  await wellnessSchema(sleepSource(),allSleepFields);
  return await withReportLock('sleep:'+input.targetSleepDate,async guard=>{
   // Never issue a newer PATCH while an older write has an uncertain outcome.
   const pendingKey='meal:sleep:pending:'+digest(sleepSource())+':'+input.targetSleepDate;
   const pendingRaw=await redis<string|null>('GET',pendingKey);
   if(pendingRaw){
    const pending=JSON.parse(pendingRaw) as {pageId:string;hash:string;syncedAt:string};
    const resolved=await sleepNotion<Page>('/pages/'+encodeURIComponent(pending.pageId),'GET',undefined,guard.ensure),measured=measuredFromPage(resolved);
    if(!measured||digest(measuredSignature(measured))!==pending.hash||Date.parse(resolved.properties['최종 동기화 일시']?.date?.start??'')!==Date.parse(pending.syncedAt))throw failure();
    await redis('DEL',pendingKey);
   }
   // A request ID is bound to a payload fingerprint, never to raw health content.
   const requestKey='meal:sleep:request:'+digest(input.requestId),fingerprint=digest(JSON.stringify({date:input.targetSleepDate,measured:row,collectedAt:input.collectedAt,confirmReduction:input.confirmReduction===true}));
   const previous=await redis<string|null>('GET',requestKey);if(previous&&previous!==fingerprint)throw conflict();await redis('SET',requestKey,fingerprint,'EX',2592000);
   let existing=await candidates(row,guard.ensure);const old=existing&&measuredFromPage(existing);
   const response=(status:SleepSyncResult['status'],value:MeasuredSleep|null,syncedAt:string|null,warnings:string[]=[])=>json({status,sleepDate:row.sleepDate,syncState:value?.syncState??null,metrics:value?.metrics??null,warnings:[...(value?.warnings??[]),...warnings],syncedAt,persisted:['created','updated','unchanged'].includes(status),validationState:value?.deviceVerification==='unverified'?'pending':'validated'} satisfies SleepSyncResult);
   const lastSync=existing?.properties['최종 동기화 일시']?.date?.start??null;
   // A single manual row can receive its first measurement. Never overwrite residual,
   // malformed, identified or different measured data. Date/source alone may label a manual row.
   if(row.deviceVerification==='unverified'&&existing){
    const hasMeasurement=Object.keys(sleepAutomaticFields).filter(name=>name!=='수면 날짜'&&name!=='수집 출처').some(name=>{
     const p=existing.properties[name];return p&&(p.number!=null||!!p.date?.start||!!text(p.rich_text)||!!p.select?.name);
    });
    if(old?old.deviceVerification!=='unverified'||!measuredEqual(old,row):hasMeasurement)throw conflict();
   }
   if(old&&measuredEqual(old,row))return response('unchanged',old,lastSync);
   if(existing&&text(existing.properties['동기화 키']?.rich_text)&&!old)throw conflict();
   const reduced=old&&(Date.parse(row.measuredStart)>Date.parse(old.measuredStart)||Date.parse(row.measuredEnd)<Date.parse(old.measuredEnd)||row.metrics.asleepMinutes<old.metrics.asleepMinutes);
   if(old&&(old.syncState==='complete'&&row.syncState==='partial'||reduced&&!(input.confirmReduction&&reprocess&&row.syncState==='complete')||lastSync&&Date.parse(input.collectedAt)<Date.parse(lastSync)))return response('kept_existing',old,lastSync,['EXISTING_DATA_PRESERVED']);
   const wake=existing?.properties['기상']?.date?.start;
   if(wake?.includes('T')&&Math.abs(sleepInstant(wake)-Date.parse(row.measuredEnd))>SLEEP_MANUAL_WAKE_TOLERANCE_MINUTES*60000)throw conflict();
   const syncedAt=new Date().toISOString(),properties=sleepAutomaticProperties(row,syncedAt),wasExisting=!!existing;
   if(existing){
    if(!await redis('SET',pendingKey,JSON.stringify({pageId:existing.id,hash:digest(measuredSignature(row)),syncedAt}),'NX'))throw failure();
    try{await writeSleep('/pages/'+encodeURIComponent(existing.id),'PATCH',{properties},guard.ensure);}
    catch(error){
     if(error instanceof NotionError&&[400,401,403,404,429].includes(error.upstreamStatus??0)){await redis('DEL',pendingKey);throw error;}
     // No PATCH replay on a timeout/5xx: read the single in-flight operation instead.
     const recovered=await sleepNotion<Page>('/pages/'+encodeURIComponent(existing.id),'GET',undefined,guard.ensure).catch(()=>null);
     if(!recovered||!sleepPropertiesMatch(recovered,properties))throw failure();
    }
   }else{
    try{existing=await guard.create('sleep-health:'+row.sleepDate,()=>writeSleep('/pages','POST',{parent:{type:'data_source_id',data_source_id:sleepSource()},properties:{'기록명':{title:sleepRich(row.sleepDate+' 수면')},...properties}},guard.ensure));}
    catch(error){
     // Includes a durable tombstone from a previous lost response; only requery.
     for(let i=0;i<3&&!existing;i++){await guard.ensure();if(i)await pause(200*2**i);existing=await candidates(row,guard.ensure);}
     if(!existing)throw error instanceof HttpError?error:failure();
    }
   }
   await guard.ensure();const saved=await sleepNotion<Page>('/pages/'+encodeURIComponent(existing.id));
   if(!sleepPropertiesMatch(saved,properties))throw failure();
   const single=await candidates(row,guard.ensure);if(!single||single.id!==existing.id)throw conflict();
   if(wasExisting)await redis('DEL',pendingKey);
   // PATCH contains only 17 allowed fields; concurrent manual edits are never sent back.
   return response(wasExisting?'updated':'created',row,syncedAt);
  });
 }catch(error){const e=error instanceof HttpError?error:failure();return json({code:'SLEEP_SYNC_'+e.status,error:e.message},e.status,e instanceof SleepNotionWait?{'Retry-After':String(e.retryAfter)}:undefined);}
}
