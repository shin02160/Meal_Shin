import type {Meal} from './contracts';
import {shiftDate,notionDay} from './date';
import {nutrientNames,type Intake,type Food} from './nutrition-contracts';
const estimated=(item:Intake)=>item.accuracy!=='확인값'||item.nutritionAccuracy!=='제품 표시 기반';
export const nutritionVersion='nutrition-v1';
export function menuParts(value:string){
 const parts:string[]=[];let depth=0,part='';
 for(const c of value){if('([{'.includes(c))depth++;if(')]}'.includes(c))depth=Math.max(0,depth-1);
  if(depth===0&&/[,;+\n•·]/.test(c)){if(part.trim())parts.push(part.trim());part='';}else part+=c;
 }if(part.trim())parts.push(part.trim());return parts;
}
// Preserve word boundaries and punctuation: food identity must not be guessed.
export const normalizedFoodName=(name:string)=>name.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ko-KR');
export function nutritionAnalysis(meal:Meal,items:Intake[]){
 const linked=items.filter(item=>item.mealId.replaceAll('-','')===meal.id.replaceAll('-',''));
 const skipped=/미섭취|결식/.test(meal.category+' '+meal.title);
 const parts=menuParts(meal.foods);
 // Text matching can find missing menu entries, but cannot certify all ingredients/portions.
 const pendingItems=parts.filter(part=>!linked.some(item=>{
  const name=normalizedFoodName(item.name),raw=normalizedFoodName(part);
  return !!name&&raw===name;
 }));
 const unknownMenus=pendingItems.length;
 const totals=Object.fromEntries(nutrientNames.slice(0,6).map(name=>{
  const known=linked.filter(item=>item.nutrition[name]!==null),uncertain=known.filter(estimated),confirmed=known.filter(item=>!estimated(item));
  return [name,{knownSum:known.length?known.reduce((n,item)=>n+item.nutrition[name]!,0):null,
   knownItemCount:known.length,unknownItemCount:linked.length-known.length,unlinkedMenuCandidates:unknownMenus,
   estimatedItemCount:uncertain.length,confirmedItemCount:confirmed.length,
   confirmedSum:confirmed.length?confirmed.reduce((n,item)=>n+item.nutrition[name]!,0):null,
   estimatedSum:uncertain.length?uncertain.reduce((n,item)=>n+item.nutrition[name]!,0):null,
   isPartial:!skipped}];
 }));
 const known=linked.some(item=>nutrientNames.slice(0,6).some(name=>item.nutrition[name]!==null));
 return {calculationVersion:nutritionVersion,status:skipped?'not_applicable':known?'partial':'needs_review',
  pendingItems,menuCount:parts.length,itemCount:linked.length,unknownMenus,coverageVerified:false,
  totals,notice:skipped?'미섭취 기록은 영양 분석 대상에서 제외합니다.':'저장된 항목의 소계입니다. 원본의 전체 메뉴·재료·분량 확인 전에는 전체 섭취량으로 표시하지 않습니다.'};
}
export function nutritionPeriod(meals:Meal[],items:Intake[],start:string,end:string){
 const eligible=meals.filter(meal=>!/미섭취|결식/.test(meal.category+' '+meal.title));
 const analyses=eligible.map(meal=>({mealId:meal.id,date:notionDay(meal.startAt),...nutritionAnalysis(meal,items)}));
 const days:{day:string;meals:number;linkedMeals:number;totals:Record<string,number|null>}[]=[];for(let day=start;day<=end;day=shiftDate(day,1)){
  const entries=analyses.filter(row=>row.date===day);
  days.push({day,meals:entries.length,linkedMeals:entries.filter(row=>row.itemCount>0).length,
   totals:Object.fromEntries(nutrientNames.slice(0,6).map(name=>{const values=entries.flatMap(row=>row.totals[name].knownSum===null?[]:[row.totals[name].knownSum!]);return [name,values.length?values.reduce((a,b)=>a+b,0):null];}))});
 }
 const totals=Object.fromEntries(nutrientNames.slice(0,6).map(name=>{
  const values=analyses.map(row=>row.totals[name]),known=values.filter(v=>v.knownSum!==null),validDays=days.filter(day=>day.totals[name]!==null);
  const sum=(key:'knownSum'|'confirmedSum'|'estimatedSum')=>{const ns=values.flatMap(v=>v[key]===null?[]:[v[key]!]);return ns.length?ns.reduce((a,b)=>a+b,0):null;};
  return [name,{knownSum:sum('knownSum'),confirmedSum:sum('confirmedSum'),estimatedSum:sum('estimatedSum'),
   knownItemCount:values.reduce((n,v)=>n+v.knownItemCount,0),unknownItemCount:values.reduce((n,v)=>n+v.unknownItemCount,0),unlinkedMenuCandidates:values.reduce((n,v)=>n+v.unlinkedMenuCandidates,0),estimatedItemCount:values.reduce((n,v)=>n+v.estimatedItemCount,0),confirmedItemCount:values.reduce((n,v)=>n+v.confirmedItemCount,0),
   average:validDays.length?validDays.reduce((n,d)=>n+d.totals[name]!,0)/validDays.length:null,
   validDays:validDays.length,validMeals:known.length,isPartial:true}];
 }));
 return {start,end,mealCount:eligible.length,skippedMeals:meals.length-eligible.length,
  composition:{mealIds:eligible.map(meal=>meal.id),fetchedAt:new Date().toISOString(),sourceValidation:items.some(item=>item.integrity?.foodLinkStatus==='unavailable')?'partial':'read',
   meals:eligible.map(meal=>{const rows=items.filter(item=>item.mealId.replaceAll('-','').toLowerCase()===meal.id.replaceAll('-','').toLowerCase());return {mealId:meal.id,date:notionDay(meal.startAt),title:meal.category,menuOriginal:meal.foods,menus:rows.map(item=>({id:item.id,name:item.name,groups:item.groups,integrity:item.integrity})),groups:[...new Set(rows.flatMap(item=>item.groups))]};}),
   recordedMeals:eligible.filter(meal=>items.some(item=>item.mealId.replaceAll('-','').toLowerCase()===meal.id.replaceAll('-','').toLowerCase())).length},
  linkedMeals:analyses.filter(row=>row.itemCount>0).length,knownMeals:analyses.filter(row=>row.status==='partial').length,
  pendingMeals:analyses.filter(row=>row.status==='needs_review').length,recordedDays:days.filter(d=>d.meals>0).length,
  analyses,days,totals};
}
export function exactFoodMatches(name:string,foods:Food[]){
 const n=normalizedFoodName(name);
 if(!n)return [];
 return foods.filter(food=>{
  const identity=normalizedFoodName(food.name),brand=normalizedFoodName(food.brand);
  if(brand&&!n.includes(brand))return false;
  const distinctions=[['닭가슴','닭다리'],['백미','현미'],['구이','튀김','찜','조림','볶음'],['등심','안심','갈비','우둔']];
  if(distinctions.some(set=>{const a=set.filter(x=>identity.includes(x)),b=set.filter(x=>n.includes(x));return (a.length||b.length)&&a.join('|')!==b.join('|');}))return false;
  return [food.name,...food.aliases.split(/[,;\n|]/)].some(alias=>normalizedFoodName(alias)===n);
 });
}
