// Presentation-only projections. Never write, merge or reinterpret source records.
import type {NutritionView} from '../../lib/food-store';
import type {Intake} from '../../lib/nutrition-contracts';
import type {Feeling} from '../../lib/wellness-contracts';
import {foodGroups} from '../../lib/nutrition-integrity';
import {canonicalId} from '../../lib/food-id';
export type CompositionItem=Pick<Intake,'id'|'name'|'groups'|'integrity'>&Partial<Omit<Intake,'id'|'name'|'groups'|'integrity'>>;
export type CompositionMeal={mealId:string;date:string;title:string;menuOriginal:string;items:CompositionItem[];unavailable:boolean;notApplicable?:boolean};
export const groupLabel=(group:string)=>group==='탄수화물'?'탄수화물 식품':group==='단백질'?'단백질 식품':group;
const nameKey=(name:string)=>name.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ko-KR');
export function summaryMeals(view:NutritionView,mealId?:string):CompositionMeal[]{
 const rows:CompositionMeal[]=view.meals.length?view.meals.map(row=>({mealId:row.mealId,date:row.date,title:row.title,menuOriginal:row.menuOriginal,items:row.items,unavailable:row.intakeUnavailable||!!view.nutritionError,notApplicable:row.analysis.status==='not_applicable'})):
 (view.analysis?.composition?.meals||[]).map(row=>({mealId:row.mealId,date:row.date,title:row.title,menuOriginal:row.menuOriginal,items:row.menus,unavailable:!!view.nutritionError}));
 // Keep the backend's existing eligible period scope; a record detail can still
 // display an explicitly skipped meal without interpreting it as consumption.
 const eligible=view.analysis?.composition?new Set(view.analysis.composition.meals.map(row=>canonicalId(row.mealId))):null;
 return rows.filter(row=>mealId?canonicalId(row.mealId)===canonicalId(mealId):!eligible||eligible.has(canonicalId(row.mealId)));
}
export function compositionGroups(meals:readonly CompositionMeal[]){
 return foodGroups.flatMap(group=>{
  const names=new Map<string,string>(),mealIds=new Set<string>();
  for(const meal of meals)for(const item of meal.items)if(item.groups.includes(group)){
   mealIds.add(canonicalId(meal.mealId));const key=nameKey(item.name);if(key&&!names.has(key))names.set(key,item.name.trim());
  }
  return mealIds.size?[{key:group,label:groupLabel(group),names:[...names.values()],meals:mealIds.size}]:[];
 });
}
export function compositionCopy(meals:readonly CompositionMeal[],period=false){
 const groups=compositionGroups(meals),items=meals.flatMap(meal=>meal.items);
 const missing=items.some(item=>!item.groups.length)||meals.some(meal=>!meal.items.length||meal.unavailable);
 const sentence=groups.length?period?
  '이 기간의 기록에서 '+groups.map(g=>g.label+' 구성이 확인된 식사 '+g.meals+'건').join(', ')+'이 있어요.':
  '기록된 메뉴에서 '+groups.map(g=>g.label).join('·')+' 구성을 확인할 수 있어요.':'구성 정보 미확인';
 const labels=items.map(item=>item.integrity?.consumptionLabel||'섭취 여부 미확인');
 const confirmed=labels.filter(label=>label==='섭취 확인').length;
 const consumption=confirmed===items.length&&items.length?'사용자가 섭취를 확인한 항목의 구성입니다.':confirmed?'섭취 확인 항목과 실제 섭취 미확인 항목이 함께 있어요.':'제공 메뉴 기준 · 실제 섭취 미확인';
 return {groups,missing,sentence,consumption};
}
export function materialStatus(meals:readonly CompositionMeal[],error=''){
 const items=meals.flatMap(meal=>meal.items);
 if(error||meals.some(meal=>meal.unavailable)||items.some(item=>item.integrity?.foodLinkStatus==='unavailable'))return '자료 조회 실패 · 다시 시도';
 if(!meals.length)return '식사 기록 없음';
 if(meals.every(meal=>meal.notApplicable))return '명시적 미섭취 기록';
 if(!items.length)return '메뉴별 상세 정보가 아직 등록되지 않았어요';
 if(items.some(item=>item.integrity?.foodLinkStatus!=='linked'))return '연결 확인 필요';
 if(items.some(item=>item.integrity?.sourceStatus==='verified'))return '확인된 자료 있음 · 상세에서 확인';
 if(items.some(item=>item.integrity?.sourceStatus==='reference'))return '참고 자료 있음 · 영양성분 자료 미확인';
 return '식품 연결 완료 · 영양성분 자료 미확인';
}
export function scopedExperiences(rows:readonly Feeling[],meals:readonly CompositionMeal[]){
 const allowed=new Set(meals.map(meal=>canonicalId(meal.mealId)));
 return rows.filter(row=>allowed.has(canonicalId(row.mealId)));
}
export function experienceCopy(rows:readonly Feeling[]){
 const unique=(values:string[])=>[...new Set(values)];
 const conditions=unique(rows.flatMap(row=>row.conditions)),fullness=unique(rows.flatMap(row=>row.fullness?[row.fullness]:[]));
 const active=rows.filter(row=>row.activityValid&&row.activity==='활동함');
 const kinds=unique(active.flatMap(row=>row.activityKinds));
 const facts=[conditions.length?'식후 컨디션을 ‘'+conditions.join('·')+'’으로':fullness.length?'포만감을 ‘'+fullness.join('·')+'’으로':rows.some(row=>row.satisfaction!==null)?'식사 만족도를 직접':rows.some(row=>row.memo.trim())?'별도 식후 메모를 직접':'',
 active.length?(kinds.length?kinds.join('·')+' 활동':'식후 활동')+'을':rows.some(row=>row.activityValid&&row.activity==='활동 안 함')?'식후 활동 여부를 ‘활동 안 함’으로':''].filter(Boolean);
 return facts.length?'사용자가 '+facts.join(', ')+' 기록했어요.':'식후 경험은 아직 기록되지 않았어요.';
}
export function sourceAddress(source:string){
 const trimmed=source.trim();
 if(!/^https?:\/\//i.test(trimmed))return null;
 try{const url=new URL(trimmed);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url:null;}catch{return null;}
}
