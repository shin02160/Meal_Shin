import {canonicalSourceKey} from './nutrition-integrity';
// Server-only importer service. No public food/meal-write endpoint.
// Call only from an explicitly authorized Notion automation, never from browser UI.
import { HttpError } from './errors';
import { notion,text,type Page } from './notion';
import { withReportLock,uuid } from './report-storage';
import { foodFields,foodSource,intakeFields,intakeSource,projectFood,validateFoodSchema,canonicalId } from './food-store';
import { mealSource,queryNotion } from './notion';
import { scaleNutrition } from './nutrition';
import { nutrientNames } from './nutrition-contracts';
export type IntakeInput={mealId:string;foodId?:string;itemId?:string;occurrence?:number;name:string;amount:number;unit:'g'|'mL';accuracy:'확인값'|'추정값'|'미확인';groups:string[];basis:string;nutrition?:Partial<Record<typeof nutrientNames[number],number|null>>;nutritionAccuracy?:'제품 표시 기반'|'추정'|'미확인'};
const rich=(value:string)=>({rich_text:[{type:'text',text:{content:value}}]});
const formatId=(id:string)=>canonicalId(id).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
export function sourceKey(input:IntakeInput) {
  if(!uuid.test(input.mealId)||input.foodId&&!uuid.test(input.foodId)||!input.foodId&&(!input.itemId||!uuid.test(input.itemId))) throw new HttpError(422,'식단·식품 관계 또는 일반 음식 항목 UUID를 확인해 주세요.');
  if(input.foodId&&(!Number.isSafeInteger(input.occurrence??1)||(input.occurrence??1)<1)) throw new HttpError(422,'섭취 순번을 확인해 주세요.');
  return formatId(input.mealId)+':'+(input.foodId?formatId(input.foodId)+':'+(input.occurrence??1):formatId(input.itemId!));
}
export async function upsertFoodIntake(input:IntakeInput) {
  const key=sourceKey(input);
  if(!input.name.trim()||input.name.length>500||input.basis.length>1900||!Number.isFinite(input.amount)||input.amount<0||!['g','mL'].includes(input.unit)||!['확인값','추정값','미확인'].includes(input.accuracy)||input.groups.some(group=>!['탄수화물','단백질','채소','과일','지방','기타'].includes(group))) throw new HttpError(422,'섭취 항목과 산정 근거를 확인해 주세요.');
  return withReportLock('food-intake:'+canonicalSourceKey(sourceKey(input)),async guard=>{
    await validateFoodSchema(intakeSource(),intakeFields);
    const meal=await notion<Page&{parent?:{data_source_id?:string};archived?:boolean;in_trash?:boolean}>('/pages/'+input.mealId);
    if(canonicalId(meal.parent?.data_source_id??'')!==canonicalId(mealSource())||meal.archived||meal.in_trash) throw new HttpError(422,'Meal Log의 식단 관계를 확인해 주세요.');
    const inventory=await queryNotion(intakeSource(),intakeFields,{property:'관련 식단',relation:{contains:input.mealId}});
    const existing=inventory.filter(page=>canonicalSourceKey(text(page.properties['원본 키']?.rich_text))===canonicalSourceKey(key));
    if(existing.length>1) throw new HttpError(409,'동일 원본 키가 중복되어 있습니다. Notion 기록을 검토해 주세요.');
    if(existing[0]) {
      const p=existing[0].properties;
      if(p['관련 식단']?.has_more||p['관련 식단']?.relation?.length!==1||canonicalId(p['관련 식단'].relation[0].id)!==canonicalId(input.mealId)||p['관련 식품']?.has_more||(p['관련 식품']?.relation?.length??0)!==(input.foodId?1:0)||(input.foodId&&canonicalId(p['관련 식품'].relation![0].id)!==canonicalId(input.foodId))) throw new HttpError(409,'원본 키와 관계 ID가 일치하지 않습니다.');
      if(p['섭취량']?.number===input.amount&&p['섭취 단위']?.select?.name===input.unit) return existing[0]; // Product edits never rewrite a saved snapshot.
    } else {
      const old=await queryNotion(intakeSource(),intakeFields,{property:'관련 식단',relation:{contains:input.mealId}});
      if(old.some(page=>!text(page.properties['원본 키']?.rich_text))) throw new HttpError(409,'원본 키 없는 과거 섭취 기록이 있습니다. 자동 병합하지 않습니다.');
    }
    if(existing[0]&&!input.foodId&&!input.nutrition) throw new HttpError(422,'일반 음식의 섭취량 변경에는 재산정한 영양 스냅샷과 근거를 함께 입력해 주세요.');
    let nutrition=input.nutrition??{};
    let nutritionAccuracy=input.nutritionAccuracy??'미확인';
    if(input.foodId) {
      await validateFoodSchema(foodSource(),foodFields);
      const page=await notion<Page&{parent?:{data_source_id?:string};archived?:boolean;in_trash?:boolean}>('/pages/'+input.foodId);
      if(canonicalId(page.parent?.data_source_id??'')!==canonicalId(foodSource())||page.archived||page.in_trash) throw new HttpError(422,'Food Library의 식품 관계를 확인해 주세요.');
      const food=projectFood(page);
      nutrition=scaleNutrition(food,input.amount,input.unit);
      nutritionAccuracy=food.accuracy==='제품 표시'?'제품 표시 기반':['공식 자료','추정'].includes(food.accuracy)?'추정':'미확인';
    }
    if(Object.values(nutrition).some(value=>value!==null&&(!Number.isFinite(value)||value!<0))) throw new HttpError(422,'영양 스냅샷을 확인해 주세요.');
    const properties={'섭취 항목':{title:[{type:'text',text:{content:input.name}}]},'관련 식단':{relation:[{id:input.mealId}]},'관련 식품':{relation:input.foodId?[{id:input.foodId}]:[]},'원본 키':rich(existing[0]?text(existing[0].properties['원본 키']?.rich_text):key),'섭취량':{number:input.amount},'섭취 단위':{select:{name:input.unit}},'섭취 정확도':{select:{name:input.accuracy}},'영양 정확도':{select:{name:nutritionAccuracy}},'식품군':{multi_select:input.groups.map(name=>({name}))},'산정 근거':rich(input.basis),...Object.fromEntries(nutrientNames.slice(0,6).map(name=>[name,{number:nutrition[name]??null}]))};
    await guard.ensure();
    const result=existing[0]?await notion<Page>('/pages/'+existing[0].id,'PATCH',{properties}):await guard.create('food-intake:'+sourceKey(input),()=>notion<Page>('/pages','POST',{parent:{type:'data_source_id',data_source_id:intakeSource()},properties}));
    const verified=(await queryNotion(intakeSource(),intakeFields,{property:'관련 식단',relation:{contains:input.mealId}})).filter(page=>canonicalSourceKey(text(page.properties['원본 키']?.rich_text))===canonicalSourceKey(key));
    if(verified.length!==1||canonicalId(verified[0].id)!==canonicalId(result.id)||verified[0].properties['섭취량']?.number!==input.amount) throw new HttpError(409,'섭취 기록 저장 결과를 확인하지 못했습니다. 원본 키로 재조회 후 검토해 주세요.');
    return verified[0];
  });
}

