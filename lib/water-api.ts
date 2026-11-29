import { digest, redis } from './auth';
import { isDate, shiftDate, todayKst, timestamp } from './date';
import { HttpError, json } from './errors';
import { dashboardPeriods, dashboardRanges, type DashboardRange } from './goal-dashboard';
import { syncHydrationProgress } from './goal-progress';
import { notion, type Page } from './notion';
import { periodFor } from './period';
import { limitWrites, race, uuid, withReportLock } from './report-storage';
import { waterPresets } from './water-config';
import type { WaterInput, WaterRecord, WaterWriteResult } from './water-contracts';
import { ownedWater, readWaterDay, readWaterRange, validateWaterDay, validateWaterInput, validateWaterMeals, waterPage, waterProperties, waterSource } from './water-store';
import { summarizeWater, waterDay, waterPeriodSummary } from './water-summary';

type Operation = {
  hash:string; method:string; id?:string; oldDay?:string; newDay:string;
  stage:'pending'|'saved'; result?:WaterWriteResult;
};
const operationKey = (id:string) => 'meal:water:operation:'+id;
const saveOperation = (id:string,operation:Operation) => redis('SET',operationKey(id),JSON.stringify(operation),'EX',2592000);
function valueKey(input:WaterInput) {
  return JSON.stringify({
    at:new Date(timestamp(input.at)).toISOString(),kind:input.kind,amount:input.amount,
    accuracy:input.accuracy,include:input.include,mealIds:[...input.mealIds].sort(),memo:input.memo,
  });
}
const asInput = (record:WaterRecord):WaterInput => {
  const {at,kind,amount,accuracy,include,mealIds,memo}=record;
  return {at,kind,amount,accuracy,include,mealIds,memo};
};

async function writeWater(method:string,id:string|undefined,body:Record<string,unknown>) {
  if(typeof body.requestId!=='string' || !uuid.test(body.requestId)) throw new HttpError(400,'저장 요청 ID를 확인해 주세요.');
  const requestId=body.requestId;
  const input=method==='DELETE' ? null : validateWaterInput(body);
  if(method==='DELETE' && body.confirmDelete!==true) throw new HttpError(400,'삭제 여부를 확인해 주세요.');
  if(method!=='POST' && (!id || !uuid.test(id) || typeof body.expectedRevision!=='string')) throw new HttpError(400,'수정할 기록과 버전을 확인해 주세요.');
  const hash=digest(JSON.stringify({method,id,input:input && valueKey(input),revision:body.expectedRevision ?? null}));
  return withReportLock('water-write',async guard=>{
    const raw=await redis<string|null>('GET',operationKey(requestId));
    let operation:Operation|undefined=raw ? JSON.parse(raw) : undefined;
    if(operation && operation.hash!==hash) throw race();
    if(operation?.result && !operation.result.syncPending) return json(operation.result);
    if(!operation) {
      if(input) await validateWaterMeals(input);
      const previous=id ? await ownedWater(id) : null;
      if(previous && previous.revision!==body.expectedRevision) throw race();
      if(method==='POST' && input && body.allowDuplicate!==true) {
        const candidates=(await readWaterDay(waterDay(input.at))).filter(row=>
          timestamp(row.at)===timestamp(input.at) && row.kind===input.kind &&
          JSON.stringify([...row.mealIds].sort())===JSON.stringify([...input.mealIds].sort()));
        if(candidates.length) return json({
          error:'같은 시각과 음료 종류의 기록이 있습니다. 별도 음료인지 확인해 주세요.',
          duplicateCandidates:candidates.map(({id,at,kind,amount})=>({id,at,kind,amount})),
        },409);
      }
      operation={hash,method,id,oldDay:previous ? waterDay(previous.at) : undefined,
        newDay:input ? waterDay(input.at) : waterDay(previous!.at),stage:'pending'};
      await saveOperation(requestId,operation);
    }
    if(operation.stage==='pending') {
      if(method==='POST') {
        await validateWaterMeals(input!);
        await guard.ensure();
        const saved=await guard.create('water:'+requestId,()=>notion<Page>('/pages','POST',{
          parent:{type:'data_source_id',data_source_id:waterSource()},properties:waterProperties(input!),
        }));
        if(!saved.id) throw new HttpError(503,'수분 기록 생성 결과를 확인할 수 없습니다. 새로고침해 주세요.');
        operation.id=saved.id;
      } else if(method==='DELETE') {
        const page=await waterPage(id!);
        if(!page.archived && !page.in_trash) {
          const current=await ownedWater(id!);
          if(current.revision!==body.expectedRevision) throw race();
          await guard.ensure();
          await notion('/pages/'+id,'PATCH',{archived:true});
        }
      } else {
        const current=await ownedWater(id!);
        if(valueKey(asInput(current))!==valueKey(input!)) {
          if(current.revision!==body.expectedRevision) throw race();
          await validateWaterMeals(input!);
          await guard.ensure();
          await notion('/pages/'+id,'PATCH',{properties:waterProperties(input!)});
        }
      }
      operation.stage='saved';
      await saveOperation(requestId,operation);
    }
    const result:WaterWriteResult={saved:true,recordId:operation.id!,syncPending:false,warnings:[]};
    try {
      for(const day of new Set([operation.oldDay,operation.newDay].filter((value):value is string=>!!value))) {
        await guard.ensure();
        const warning=await syncHydrationProgress(day);
        if(warning) result.warnings.push(warning);
      }
    } catch(error) {
      result.syncPending=true;
      result.warnings.push('수분 기록은 저장했습니다. 평가 동기화를 다시 시도해 주세요.'+
        (error instanceof HttpError ? ' '+error.message : ''));
    }
    operation.result=result;
    await saveOperation(requestId,operation);
    return json(result);
  });
}

export async function waterApi(request:Request,path:string[],readBody:()=>Promise<Record<string,unknown>>) {
  const [,id]=path;
  if(request.method==='GET' && path.length===1) {
    const day=validateWaterDay(new URL(request.url).searchParams.get('date'));
    const records=await readWaterDay(day);
    return json({records,summary:summarizeWater(day,records),presets:waterPresets});
  }
  if(request.method==='GET' && path.length===2 && id==='summary') {
    const params=new URL(request.url).searchParams;
    const today=todayKst();
    let start:string,until:string;
    if(params.has('range')) {
      const range=params.get('range') as DashboardRange;
      const reference=params.get('date') ?? today;
      if(!dashboardRanges.includes(range) || !isDate(reference) || reference>today || reference<'1901-01-01') throw new HttpError(400,'집계 기간을 확인해 주세요.');
      ({start,until}=dashboardPeriods(range,reference,today).selection);
    } else {
      const period=periodFor(params.get('type'),params.get('key'));
      start=period.start;
      until=[period.until,shiftDate(today,1)].sort()[0];
    }
    if(until<=start) return json({current:{...waterPeriodSummary([],start,start),end:start},previous:waterPeriodSummary([],start,start),averageChange:null});
    const days=Math.round((Date.parse(until)-Date.parse(start))/86400000);
    const previousStart=shiftDate(start,-days);
    const rows=await readWaterRange(previousStart,until);
    const current=waterPeriodSummary(rows,start,until);
    const previous=waterPeriodSummary(rows,previousStart,start);
    return json({current,previous,averageChange:current.average!==null && previous.average!==null
      ? Math.round((current.average-previous.average)*10)/10 : null});
  }
  if((request.method==='POST' && path.length===1) ||
      ((request.method==='PATCH' || request.method==='DELETE') && path.length===2)) {
    await limitWrites('water',30,60);
    return writeWater(request.method,id,await readBody());
  }
  throw new HttpError(404,'수분 기록 요청을 찾을 수 없습니다.');
}
