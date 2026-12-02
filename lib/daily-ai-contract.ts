import {createHash} from 'node:crypto';
import {HttpError} from './errors';
import {isDate} from './date';
export type DailyAIInput={date:string;version:string;complete:boolean;sourceIds:string[];metrics:Record<string,number|null>;sources:{id:string;revision:string}[]};
export type DailyAIResult={summary:string;strengths:string[];improvements:string[];suggestions:string[];sourceIds:string[];metrics:Record<string,number|null>};
export function dailyAIFingerprint(input:DailyAIInput) {
 if(!isDate(input.date)||!input.version||!input.sourceIds.length)throw new HttpError(422,'분석할 기록이 없습니다.');
 return createHash('sha256').update(JSON.stringify({...input,sourceIds:[...new Set(input.sourceIds)].sort(),metrics:Object.fromEntries(Object.entries(input.metrics).sort(([a],[b])=>a.localeCompare(b))),sources:[...input.sources].sort((a,b)=>a.id.localeCompare(b.id)||a.revision.localeCompare(b.revision))})).digest('hex');
}
// Optional offline content-validation helpers only. The web uses daily-ai-store as a Notion reader; these helpers do not generate, save, or schedule analyses.
export function validateDailyAIResult(value:unknown,input:DailyAIInput):DailyAIResult {
 const row=value as DailyAIResult;
 if(!row||typeof row.summary!=='string'||!row.summary.trim()||row.summary.length>8000)throw new HttpError(422,'분석 결과 형식을 확인해 주세요.');
 for(const key of ['strengths','improvements','suggestions'] as const)if(!Array.isArray(row[key])||row[key].some(text=>typeof text!=='string'||!text.trim()||text.length>4000))throw new HttpError(422,'분석 항목을 확인해 주세요.');
 if(row.suggestions.length>3||!Array.isArray(row.sourceIds)||!row.sourceIds.length||row.sourceIds.some(id=>!input.sourceIds.includes(id)))throw new HttpError(422,'분석 근거를 확인해 주세요.');
 if(!row.metrics||JSON.stringify(Object.entries(row.metrics).sort())!==JSON.stringify(Object.entries(input.metrics).sort()))throw new HttpError(422,'분석 수치가 원본과 다릅니다.');
 return row;
}
export function dailyAIReadState(input:DailyAIInput,saved:{fingerprint:string;result:DailyAIResult}|null) {
 if(!saved)return {status:'미생성' as const,result:null};
 return {status:saved.fingerprint!==dailyAIFingerprint(input)?'재분석 필요' as const:input.complete?'완료' as const:'중간 분석' as const,result:saved.result};
}
