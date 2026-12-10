import {isQuickPrivate} from './quick-record-privacy';
import type {Meal} from './contracts';
import {notionDay,timestamp} from './date';
import {HttpError} from './errors';
import {canonicalId} from './food-id';
import {text,type Page} from './notion';
import type {Feeling,CaffeineRecord} from './wellness-contracts';
export const formatCaffeine=(value:number)=>new Intl.NumberFormat('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1}).format(value);
export function sumDecimal(values:number[]) {
 const parts=values.map(value=>{const [mantissa,exponent='0']=value.toString().split('e');return {digits:BigInt(mantissa.replace('.','')),exponent:Number(exponent)-(mantissa.split('.')[1]?.length??0)};});
 const scale=Math.min(0,...parts.map(part=>part.exponent));
 const total=parts.reduce((sum,part)=>sum+part.digits*10n**BigInt(part.exponent-scale),0n);
 const result=Number(total.toString()+'e'+scale);
 if(!Number.isFinite(result))throw new HttpError(409,'카페인 소계의 숫자 범위를 확인해 주세요.');
 return result;
}
export const average=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const select=(p:Page,name:string)=>p.properties[name]?.select?.name??null;
const multi=(p:Page,name:string)=>p.properties[name]?.multi_select?.map(row=>row.name)??[];
export function checkedNumber(page:Page,name:string,issues:string[],min=0,max=Infinity,integer=false) {
 const value=page.properties[name]?.number;
 if(value===undefined||value===null)return null;
 if(!Number.isFinite(value)||value<min||value>max||integer&&!Number.isInteger(value)){issues.push(name+' 값을 확인해 주세요.');return null;}
 return value;
}
export function projectFeelings(pages:Page[],meals:Meal[]):Feeling[] {
 const allowed=new Map(meals.map(meal=>[canonicalId(meal.id),meal]));
 const ids=new Set<string>(),keys=new Set<string>(),mealIds=new Set<string>();
 return pages.flatMap(page=>{
  if(ids.has(canonicalId(page.id)))return [];ids.add(canonicalId(page.id));
  const relations=page.properties['관련 식단']?.relation??[];
  if(!relations.some(row=>allowed.has(canonicalId(row.id))))return [];
  if(relations.length!==1||page.properties['관련 식단']?.has_more)throw new HttpError(409,'컨디션 기록의 식단 관계는 정확히 1개여야 합니다.');
  const meal=allowed.get(canonicalId(relations[0].id))!,key=text(page.properties['원본 키']?.rich_text);
  if(mealIds.has(meal.id)||key&&keys.has(key))throw new HttpError(409,'같은 식사의 컨디션 기록이 중복되어 있습니다. 원본을 확인해 주세요.');
  mealIds.add(meal.id);if(key)keys.add(key);
  const issues:string[]=[];
  if(key&&key!==meal.id&&key!==meal.id+':feeling:1')issues.push('원본 키와 식단 ID를 확인해 주세요.');
  const satisfaction=checkedNumber(page,'만족도',issues,1,5,true);
  const fullness=select(page,'포만감'),conditions=multi(page,'식후 컨디션');
  if(fullness&&!['부족','적당','배부름','과식 느낌'].includes(fullness))issues.push('포만감 옵션을 확인해 주세요.');
  if(conditions.includes('편안함')&&conditions.some(value=>['졸림','더부룩함','속쓰림'].includes(value)))issues.push('편안함과 증상이 함께 기록되어 있습니다. 사용자 표현을 보존합니다.');
  if(conditions.includes('기타')&&!text(page.properties['메모']?.rich_text))issues.push('기타 컨디션의 메모를 남기면 해석에 도움이 됩니다.');
  const activity=select(page,'식후 활동 여부')??'미기록',activityKinds=multi(page,'식후 활동 종류');
  const activityIssues:string[]=[];
  const activityMinutes=checkedNumber(page,'식후 활동 시간(분)',activityIssues,1,Infinity,true);
  const activityStart=page.properties['식후 활동 시작']?.date?.start??null;
  const activityMemo=text(page.properties['식후 활동 메모']?.rich_text);
  if(!['활동함','활동 안 함','미기록'].includes(activity))activityIssues.push('식후 활동 여부를 확인해 주세요.');
  if(activityStart&&(!Number.isFinite(timestamp(activityStart))||!Number.isFinite(timestamp(meal.endAt))||timestamp(activityStart)<timestamp(meal.endAt)))activityIssues.push('식사 종료 이후의 실제 활동 시작 시각인지 확인해 주세요.');
  if(activity!=='활동함'&&(activityStart||activityMinutes!==null||activityKinds.length||activityMemo))activityIssues.push('활동 여부와 상세 기록을 함께 확인해 주세요. 기존 값은 유지됩니다.');
  issues.push(...activityIssues);
  return [{id:page.id,mealId:meal.id,day:notionDay(meal.startAt),at:page.properties['기록 일시']?.date?.start??null,fullness,satisfaction,conditions,memo:text(page.properties['메모']?.rich_text),key,activity,activityKinds,activityStart,activityMinutes,activityMemo,activityValid:activityIssues.length===0,issues}];
 });
}
export function feelingSummary(rows:Feeling[],totalMeals:number) {
 const response=rows.filter(row=>row.conditions.some(value=>['편안함','졸림','더부룩함','속쓰림','기타'].includes(value)));
 const activities=rows.filter(row=>row.activityValid&&['활동함','활동 안 함'].includes(row.activity));
 const active=activities.filter(row=>row.activity==='활동함');
 return {totalMeals,responses:response.length,satisfactionResponses:rows.filter(row=>row.satisfaction!==null).length,satisfaction:average(rows.flatMap(row=>row.satisfaction===null?[]:[row.satisfaction])),
 fullness:Object.fromEntries(['부족','적당','배부름','과식 느낌'].map(value=>[value,rows.filter(row=>row.fullness===value).length])),
 conditions:Object.fromEntries(['편안함','졸림','더부룩함','속쓰림','기타'].map(value=>[value,rows.filter(row=>row.conditions.includes(value)).length])),
 conditionResponses:rows.filter(row=>row.conditions.length).length,activityResponses:activities.length,active:active.length,activityRate:activities.length?active.length/activities.length:null,activityAverage:average(active.flatMap(row=>row.activityMinutes===null?[]:[row.activityMinutes])),activityTimeResponses:active.filter(row=>row.activityMinutes!==null).length,
 activityUnknown:totalMeals-activities.length};
}
export function caffeineSnapshot(food:{basis:number|null;unit:string;brand:string;caffeine:number|null;caffeineSource:string},amount:number,unit:string,partial=false) {
 if(!Number.isFinite(amount)||amount<0||!food.basis||food.basis<=0||!Number.isFinite(food.basis)||unit!==food.unit||!['g','mL'].includes(unit))throw new HttpError(422,'카페인 기준량·섭취량·단위를 확인해 주세요.');
 if(food.caffeine!==null&&(!Number.isFinite(food.caffeine)||food.caffeine<0))throw new HttpError(422,'카페인 기준값을 확인해 주세요.');
 if(!food.brand.trim()||!food.caffeineSource.trim()||food.caffeine===null)return {value:null,accuracy:'미확인' as const};
 return {value:food.caffeine*amount/food.basis,accuracy:partial||amount!==food.basis?'추정값' as const:'확인값' as const};
}
export function projectCaffeine(pages:Page[],allowedMealIds:Set<string>):CaffeineRecord[] {
 const seen=new Set<string>();
 return pages.flatMap(page=>{
  if(isQuickPrivate(text(page.properties['메모']?.rich_text)))return [];
  if(seen.has(page.id))return [];seen.add(page.id);
  const p=page.properties,relations=p['관련 식단']?.relation??[];
  if(relations.some(row=>!allowedMealIds.has(canonicalId(row.id))))return [];
  if(p['관련 식단']?.has_more||p['관련 식품']?.has_more||(p['관련 식품']?.relation?.length??0)>1)throw new HttpError(409,'음료의 식단·식품 관계를 확인해 주세요.');
  const kind=select(page,'음료 종류')??'미확인';
  if(['국물','주류'].includes(kind))return [];
  const at=p['섭취 일시']?.date?.start??'',day=notionDay(at);
  if(!day)return [];
  const issues:string[]=[],basis=text(p['카페인 산정 근거']?.rich_text);
  const raw=checkedNumber(page,'카페인(mg)',issues);
  const accuracy=select(page,'카페인 정확도')??'미확인';
  const caffeine=raw!==null&&basis.trim()&&['확인값','추정값'].includes(accuracy)?raw:null;
  if(raw!==null&&caffeine===null)issues.push('카페인 정확도와 산정 근거 확인 전에는 소계에 포함하지 않습니다.');
  return [{id:page.id,at,day,kind,name:text(p['기록명']?.title)||kind,amountAccuracy:select(page,'기록 정확도')??'미확인',amount:checkedNumber(page,'섭취량(mL)',issues),foodId:p['관련 식품']?.relation?.[0]?.id??null,caffeine,accuracy:caffeine===null?'미확인':accuracy,basis,issues}];
 }).sort((a,b)=>a.day.localeCompare(b.day)||(Number.isFinite(timestamp(a.at))?timestamp(a.at):Infinity)-(Number.isFinite(timestamp(b.at))?timestamp(b.at):Infinity)||a.id.localeCompare(b.id));
}
export function caffeineSummary(rows:CaffeineRecord[]) {
 const known=rows.filter(row=>row.caffeine!==null),confirmed=known.filter(row=>row.accuracy==='확인값');
 const timed=rows.filter(row=>Number.isFinite(timestamp(row.at)));
 const caffeinated=timed.filter(row=>row.caffeine!==null&&row.caffeine>0);
 const sum=(values:CaffeineRecord[])=>values.length?sumDecimal(values.map(row=>row.caffeine!)):null;
 return {count:rows.length,confirmed:sum(confirmed),includingEstimated:sum(known),unknown:rows.length-known.length,estimated:known.length-confirmed.length,lastAt:timed.at(-1)?.at??null,lastCaffeineAt:caffeinated.at(-1)?.at??null,average:average([...new Set(known.map(row=>row.day))].map(day=>sumDecimal(known.filter(row=>row.day===day).map(row=>row.caffeine!)))),knownDays:new Set(known.map(row=>row.day)).size,
 days:[...new Set(rows.map(row=>row.day))].map(day=>({day,count:rows.filter(row=>row.day===day).length,total:sum(known.filter(row=>row.day===day)),confirmed:sum(confirmed.filter(row=>row.day===day)),unknown:rows.filter(row=>row.day===day&&row.caffeine===null).length})),rows};
}
