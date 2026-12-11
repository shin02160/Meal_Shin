import {stripQuickMetadata,quickMetadata} from './quick-record-privacy';
import {canonicalId} from './food-id';
import {canonicalSourceKey,intakeIntegrity,type FoodReference} from './nutrition-integrity';
export {canonicalId} from './food-id';
import {nutritionJobStates} from './nutrition-job-state';
import {nutritionPeriod} from './nutrition-analysis';
import { HttpError, required } from './errors';
import { mealFields, mealSource, notion, projectMeals, queryNotion, text, type Page } from './notion';
import { notionDay, shiftDate } from './date';
import { nutrientNames, type Food, type Intake, type Nutrients } from './nutrition-contracts';
import { eatingRhythm, mealNutrition, nutritionSubtotal } from './nutrition';

export const foodSource=()=>required('NOTION_FOOD_LIBRARY_DATA_SOURCE_ID');
export const intakeSource=()=>required('NOTION_FOOD_INTAKE_DATA_SOURCE_ID');
const numbers=Object.fromEntries(nutrientNames.map(name=>[name,'number']));
export const foodFields={...numbers,'식품명':'title','브랜드':'rich_text','별칭':'rich_text','기준량':'number','기준 단위':'select','기준 설명':'rich_text','정보 출처':'rich_text','정보 정확도':'select','확인일':'date','메모':'rich_text','영양성분표':'files','카페인(mg)':'number','카페인 출처':'rich_text','자주 먹는 메뉴':'checkbox'};
export const intakeFields={...Object.fromEntries(nutrientNames.slice(0,6).map(name=>[name,'number'])),'섭취 항목':'title','관련 식단':'relation','관련 식품':'relation','섭취량':'number','섭취 단위':'select','섭취 정확도':'select','영양 정확도':'select','식품군':'multi_select','산정 근거':'rich_text','원본 키':'rich_text'};
export async function validateFoodSchema(source:string,fields:Record<string,string>) {
  const schema=await notion<{properties:Record<string,{type:string;relation?:{data_source_id?:string}}>}>('/data_sources/'+encodeURIComponent(source));
  const invalid=Object.entries(fields).filter(([name,type])=>schema.properties[name]?.type!==type).map(([name])=>name);
  if(source===process.env.NOTION_FOOD_INTAKE_DATA_SOURCE_ID) for(const [name,target] of [['관련 식단',mealSource()],['관련 식품',foodSource()]]) {
    if(canonicalId(schema.properties[name]?.relation?.data_source_id??'')!==canonicalId(target)) invalid.push(name+' 대상 DB');
  }
  if(invalid.length) throw new HttpError(409,'Notion 스키마를 확인해 주세요: '+invalid.join(', '));
}
export const numberValue=(page:Page,name:string)=>{
  const value=page.properties[name]?.number;
  return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
};
export const readNutrition=(page:Page)=>Object.fromEntries(nutrientNames.map(name=>[name,numberValue(page,name)])) as Nutrients;
export function projectFood(page:Page):Food {
  const p=page.properties;
  return {favorite:p['자주 먹는 메뉴']?.checkbox===true,caffeine:numberValue(page,'카페인(mg)'),caffeineSource:text(p['카페인 출처']?.rich_text),id:page.id,name:text(p['식품명']?.title),brand:text(p['브랜드']?.rich_text),aliases:text(p['별칭']?.rich_text),basis:numberValue(page,'기준량'),unit:p['기준 단위']?.select?.name??'',description:text(p['기준 설명']?.rich_text),accuracy:p['정보 정확도']?.select?.name??'미확인',source:text(p['정보 출처']?.rich_text),checked:p['확인일']?.date?.start??null,note:text(p['메모']?.rich_text),nutrition:readNutrition(page)};
}
export function projectIntakes(pages:Page[],allowedIds:string[]):Intake[] {
  const allowed=new Map(allowedIds.map(id=>[canonicalId(id),id]));
  const seen=new Set<string>();
  const keys=new Set<string>();
  return pages.flatMap(page=>{
    const p=page.properties;
    const meals=p['관련 식단']?.relation??[];
    if(!meals.some(meal=>allowed.has(canonicalId(meal.id)))) return [];
    if(meals.length!==1) throw new HttpError(409,'섭취 기록의 식단 관계는 최대 1개여야 합니다.');
    const foods=p['관련 식품']?.relation??[];
    if(foods.length>1||p['관련 식단']?.has_more||p['관련 식품']?.has_more) throw new HttpError(409,'섭취 기록의 관계는 식단·식품별 최대 1개여야 합니다.');
    if(seen.has(canonicalId(page.id))) return [];
    seen.add(canonicalId(page.id));
    const key=canonicalSourceKey(text(p['원본 키']?.rich_text));
    if(key&&keys.has(key)) throw new HttpError(409,'동일 원본 키의 섭취 기록이 중복되어 있습니다. 소계를 표시하지 않습니다.');
    if(key) keys.add(key);
    let consumptionBasis:'provided'|'consumed'|'unknown'='unknown';
    try{const meta=quickMetadata<{basis?:string;portion?:string}>(text(p['산정 근거']?.rich_text));if(meta?.basis==='ordered_portion')consumptionBasis='provided';else if(meta?.basis==='personal_serving'&&['all','fraction','little'].includes(meta.portion||''))consumptionBasis='consumed';}catch{throw new HttpError(409,'섭취 근거의 관리 정보가 손상되었습니다. 원문을 보호하고 자동 수정하지 않습니다.');}
    return [{consumptionBasis,id:page.id,mealId:allowed.get(canonicalId(meals[0].id))!,foodId:foods[0]?.id??null,name:text(p['섭취 항목']?.title),amount:numberValue(page,'섭취량'),unit:p['섭취 단위']?.select?.name??'',accuracy:p['섭취 정확도']?.select?.name??'미확인',nutritionAccuracy:p['영양 정확도']?.select?.name??'미확인',basis:stripQuickMetadata(text(p['산정 근거']?.rich_text)),key:text(p['원본 키']?.rich_text),groups:(p['식품군']?.multi_select??[]).map(item=>item.name),nutrition:readNutrition(page)}];
  });
}
export async function intakesFor(mealIds:string[]) {
  if(!mealIds.length) return [];
  await validateFoodSchema(intakeSource(),intakeFields);
  const pages:Page[]=[];
  for(let i=0;i<mealIds.length;i+=50) pages.push(...await queryNotion(intakeSource(),intakeFields,{or:mealIds.slice(i,i+50).map(id=>({property:'관련 식단',relation:{contains:id}}))}));
  return projectIntakes(pages,mealIds);
}
export async function sharedMealsRange(start:string,end:string) {
  const pages=await queryNotion(mealSource(),mealFields,{and:[{property:'공유 여부',checkbox:{equals:true}},{property:'식사 시작',date:{on_or_after:start+'T00:00:00+09:00'}},{property:'식사 시작',date:{before:shiftDate(end,1)+'T00:00:00+09:00'}}]});
  const days=[...new Set(pages.map(page=>notionDay(page.properties['식사 시작']?.date?.start??'')).filter(day=>day>=start&&day<=end))];
  return days.flatMap(day=>projectMeals(pages,day)).sort((a,b)=>a.startAt.localeCompare(b.startAt));
}
// Fetch only references of already-authorized meals. Per-item read failures must
// not masquerade as an empty intake list or as unverified nutrition metadata.
export async function withFoodReferences(items:Intake[]):Promise<Intake[]> {
  const refs=new Map<string,FoodReference|null>();
  const ids=[...new Set(items.flatMap(item=>item.foodId?[canonicalId(item.foodId)]:[]))];
  for(let at=0;at<ids.length;at+=5)await Promise.all(ids.slice(at,at+5).map(async id=>{
    try{
      const page=await notion<Page&{parent?:{data_source_id?:string};archived?:boolean;in_trash?:boolean}>('/pages/'+id);
      if(canonicalId(page.parent?.data_source_id??'')!==canonicalId(foodSource())||page.archived||page.in_trash)throw new Error('UNAVAILABLE');
      const {name,brand,source,accuracy,checked,description}=projectFood(page);
      refs.set(id,{id:page.id,name,brand,source,accuracy,checked,description});
    }catch{refs.set(id,null);}
  }));
  return items.map(item=>({...item,integrity:intakeIntegrity(item,item.foodId?refs.get(canonicalId(item.foodId))??null:null,!!item.foodId&&!refs.get(canonicalId(item.foodId)))}));
}
export async function foodLibrary() {
  await validateFoodSchema(foodSource(),foodFields);
  const foods=(await queryNotion(foodSource(),foodFields,undefined)).map(projectFood);
  // Only shared meal relations are used for personal usage history, too.
  let usageError='';
  let recent:{foodId:string;mealId:string;date:string}[]=[];
  try {
    const pages=await queryNotion(mealSource(),mealFields,{property:'공유 여부',checkbox:{equals:true}});
    const days=[...new Set(pages.map(page=>notionDay(page.properties['식사 시작']?.date?.start??'')).filter(Boolean))];
    const meals=days.flatMap(day=>projectMeals(pages,day));
    const items=await intakesFor(meals.map(meal=>meal.id));
    recent=items.flatMap(item=>item.foodId?[{foodId:item.foodId,mealId:item.mealId,date:notionDay(meals.find(meal=>meal.id===item.mealId)!.startAt)}]:[]);
    for(const food of foods) food.lastUsed=recent.filter(item=>canonicalId(item.foodId)===canonicalId(food.id)).map(item=>item.date).sort().at(-1);
  } catch(error) {usageError=error instanceof HttpError?error.message:'최근 사용 이력을 불러오지 못했습니다.';}
  return {foods:foods.sort((a,b)=>(b.lastUsed??'').localeCompare(a.lastUsed??'')||a.name.localeCompare(b.name,'ko')),recent,usageError};
}
export async function nutritionRange(start:string,end:string) {
  const meals=await sharedMealsRange(shiftDate(start,-1),end);
  const current=meals.filter(meal=>notionDay(meal.startAt)>=start&&notionDay(meal.startAt)<=end);
  const rhythm=eatingRhythm(meals,start,end);
  try {
    const items=await withFoodReferences(await intakesFor(current.map(meal=>meal.id)));
    const states=await nutritionJobStates(current,items);
    return {analysis:nutritionPeriod(current,items,start,end),start,end,rhythm,meals:current.map(meal=>({...mealNutrition(meal,items),intakeUnavailable:false,job:states.get(meal.id)??null,date:notionDay(meal.startAt),title:meal.category||'식사 기록'})),subtotal:nutritionSubtotal(items),nutritionError:''};
  } catch(error) {
    const analysis=nutritionPeriod(current,[],start,end);analysis.composition.sourceValidation='unavailable';
    return {analysis,start,end,rhythm,meals:current.map(meal=>({...mealNutrition(meal,[]),intakeUnavailable:true,job:null,date:notionDay(meal.startAt),title:meal.category||'식사 기록'})),subtotal:null,nutritionError:error instanceof HttpError?error.message:'영양 기록을 불러오지 못했습니다.'};
  }
}
// Preserve the nullable analysis contract accepted by older clients/error fixtures.
export type NutritionView=Omit<Awaited<ReturnType<typeof nutritionRange>>,'analysis'>&{analysis:ReturnType<typeof nutritionPeriod>|null};
export type LibraryView=Awaited<ReturnType<typeof foodLibrary>>;

