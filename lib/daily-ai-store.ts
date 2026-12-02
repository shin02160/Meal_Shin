import {queryNotion,text,type Page} from './notion';
import {HttpError} from './errors';
import {isDate,timestamp} from './date';
import {wellnessSchema} from './wellness-store';
export const dailyAIFields={'기록명':'title','분석 날짜':'date','종합 분석':'rich_text','긍정적 변화':'rich_text','개선 필요사항':'rich_text','목표 실천 현황':'rich_text','실천 제안':'rich_text','분석 상태':'select','분석 일시':'date','분석 버전':'rich_text'};
export type StoredDailyAI={summary:string;strengths:string;improvements:string;goals:string;suggestions:string;state:'중간 분석'|'완료'|'재분석 필요';analyzedAt:string;version:number};
export type DailyAIView={date:string;status:'unavailable'|'empty'|'saved';result:StoredDailyAI|null;notice:string};
function decode(page:Page,date:string):StoredDailyAI {
 const p=page.properties,version=text(p['분석 버전']?.rich_text).trim(),state=p['분석 상태']?.select?.name;
 const analyzedAt=p['분석 일시']?.date?.start??'',summary=text(p['종합 분석']?.rich_text);
 if(p['분석 날짜']?.date?.start!==date||!isDate(date)||!summary.trim()||!Number.isFinite(timestamp(analyzedAt))||!/^([1-9]\d*)$/.test(version)||!Number.isSafeInteger(Number(version))||!['중간 분석','완료','재분석 필요'].includes(state??''))throw new HttpError(409,'저장된 AI 하루 총평의 날짜·내용·상태·버전을 확인해 주세요.');
 return {summary,strengths:text(p['긍정적 변화']?.rich_text),improvements:text(p['개선 필요사항']?.rich_text),goals:text(p['목표 실천 현황']?.rich_text),suggestions:text(p['실천 제안']?.rich_text),state:state as StoredDailyAI['state'],analyzedAt,version:Number(version)};
}
export function projectDailyAI(pages:Page[],date:string):DailyAIView {
 const seen=new Set<string>(),versions=new Set<number>(),rows:StoredDailyAI[]=[];let invalid=0;
 for(const page of pages){
  if(seen.has(page.id))continue;seen.add(page.id);
  if(page.properties['분석 날짜']?.date?.start?.slice(0,10)!==date)continue;
  let row:StoredDailyAI;try{row=decode(page,date);}catch{invalid++;continue;}
  if(versions.has(row.version))throw new HttpError(409,'같은 날짜·버전의 AI 하루 총평이 중복되어 있습니다. Notion 저장본을 확인해 주세요.');
  versions.add(row.version);rows.push(row);
 }
 rows.sort((a,b)=>b.version-a.version);
 if(!rows.length&&invalid)throw new HttpError(409,'저장된 AI 하루 총평의 날짜·내용·상태·버전을 확인해 주세요.');
 return {date,status:rows.length?'saved':'empty',result:rows[0]??null,notice:invalid?'일부 저장본을 확인하지 못해 마지막 유효한 분석을 표시합니다.':''};
}
export async function readDailyAI(date:string):Promise<DailyAIView> {
 if(!isDate(date))throw new HttpError(400,'조회 날짜를 확인해 주세요.');
 const source=process.env.NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID;
 if(!source)return {date,status:'unavailable',result:null,notice:'AI 하루 총평 저장소 연결을 준비 중입니다.'};
 await wellnessSchema(source,dailyAIFields);
 const pages=await queryNotion(source,dailyAIFields,{property:'분석 날짜',date:{equals:date}});
 return projectDailyAI(pages,date);
}
