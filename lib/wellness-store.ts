import {notion,queryNotion,type Page} from './notion';
import {HttpError,required} from './errors';
import {mainMealCategories} from './diary-display';
import {shiftDate} from './date';
import {sharedMealsRange,canonicalId,foodSource} from './food-store';
import {waterSource,waterFields} from './water-store';
import {projectFeelings,feelingSummary,projectCaffeine,caffeineSummary} from './wellness-phase2';
import type {Section} from './wellness-contracts';
export const feelingSource=()=>required('NOTION_MEAL_FEELING_DATA_SOURCE_ID');
export const sleepSource=()=>required('NOTION_SLEEP_LOG_DATA_SOURCE_ID');
export const calendarSource=()=>required('NOTION_CALENDAR_EVENTS_DATA_SOURCE_ID');
export const feelingFields={'기록명':'title','관련 식단':'relation','기록 일시':'date','포만감':'select','만족도':'number','식후 컨디션':'multi_select','메모':'rich_text','원본 키':'rich_text','식후 활동 여부':'select','식후 활동 종류':'multi_select','식후 활동 시작':'date','식후 활동 시간(분)':'number','식후 활동 메모':'rich_text'};
export const caffeineFields={...waterFields,'관련 식품':'relation','카페인(mg)':'number','카페인 정확도':'select','카페인 산정 근거':'rich_text'};
export async function wellnessSchema(source:string,fields:Record<string,string>,relations:Record<string,string>={}) {
 const schema=await notion<{properties:Record<string,{type:string;relation?:{data_source_id?:string}}>}>('/data_sources/'+encodeURIComponent(source));
 const bad=Object.entries(fields).filter(([name,type])=>schema.properties[name]?.type!==type).map(([name])=>name);
 for(const [name,target] of Object.entries(relations))if(canonicalId(schema.properties[name]?.relation?.data_source_id??'')!==canonicalId(target))bad.push(name+' 연결 대상');
 if(bad.length)throw new HttpError(409,'Notion 스키마를 확인해 주세요: '+bad.join(', '));
}
export async function section<T>(work:()=>Promise<T>):Promise<Section<T>> {
 try{return {data:await work(),error:'',fetchedAt:new Date().toISOString()};}
 catch(error){return {data:null,error:error instanceof HttpError?error.message:'이 항목의 원본을 불러오지 못했습니다. 다시 조회해 주세요.',fetchedAt:new Date().toISOString()};}
}
export async function readFeelings(start:string,end:string) {
 const meals=(await sharedMealsRange(start,end)).filter(meal=>!/미섭취|결식/.test(meal.category+' '+meal.title));
 await wellnessSchema(feelingSource(),feelingFields,{'관련 식단':required('NOTION_MEAL_LOG_DATA_SOURCE_ID')});
 const pages:Page[]=[];
 for(let i=0;i<meals.length;i+=50)pages.push(...await queryNotion(feelingSource(),feelingFields,{or:meals.slice(i,i+50).map(meal=>({property:'관련 식단',relation:{contains:meal.id}}))}));
 const rows=projectFeelings(pages,meals);
 const main=meals.filter(meal=>mainMealCategories.some(category=>category===meal.category));
 const mainIds=new Set(main.map(meal=>canonicalId(meal.id)));
 return {rows,summary:feelingSummary(rows.filter(row=>mainIds.has(canonicalId(row.mealId))),main.length)};
}
export async function readCaffeine(start:string,end:string) {
 await wellnessSchema(waterSource(),caffeineFields,{'관련 식품':foodSource()});
 const pages=await queryNotion(waterSource(),caffeineFields,{and:[{property:'섭취 일시',date:{on_or_after:start+'T00:00:00+09:00'}},{property:'섭취 일시',date:{before:shiftDate(end,1)+'T00:00:00+09:00'}}]});
 // Keep private meal relations out of even a forged relation traversal.
 const meals=await sharedMealsRange(shiftDate(start,-1),end);
 return caffeineSummary(projectCaffeine(pages,new Set(meals.map(meal=>canonicalId(meal.id)))).filter(row=>row.day>=start&&row.day<=end));
}
export async function readPhase2(start:string,end:string) {
 const [feelings,caffeine]=await Promise.all([section(()=>readFeelings(start,end)),section(()=>readCaffeine(start,end))]);
 return {start,end,feelings,caffeine};
}
export type Phase2View=Awaited<ReturnType<typeof readPhase2>>;
