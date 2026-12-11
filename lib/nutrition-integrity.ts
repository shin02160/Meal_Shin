import {canonicalId} from './food-id';
import type {Food,Intake} from './nutrition-contracts';
import {exactFoodMatches} from './nutrition-analysis';
export const foodGroups=['탄수화물','단백질','채소','과일','지방','기타'] as const;
export type FoodReference=Pick<Food,'id'|'name'|'brand'|'source'|'accuracy'|'checked'|'description'>;
export type Integrity={foodLinkStatus:'linked'|'unlinked'|'unavailable';compositionStatus:'confirmed'|'partial'|'unknown';sourceStatus:'verified'|'reference'|'unknown';recordStatus:'verified'|'partial'|'needs_check';food:FoodReference|null;consumptionLabel:string};
export function sourceStatus(food:FoodReference|null):Integrity['sourceStatus']{
 if(!food)return 'unknown';
 const evidence=!!food.source.trim()&&!/^(미확인|미입력|없음|unknown|unverified)$/i.test(food.source.trim());
 if(evidence&&food.checked&&['제품 표시','공식 자료'].includes(food.accuracy))return 'verified';
 return evidence||food.accuracy==='추정'?'reference':'unknown';
}
export function intakeIntegrity(item:Intake,food:FoodReference|null=null,unavailable=false):Integrity{
 const compositionStatus:Integrity['compositionStatus']=item.groups.length?(item.name.trim()&&item.basis.trim()?'confirmed':'partial'):'unknown';
 const foodLinkStatus:Integrity['foodLinkStatus']=unavailable?'unavailable':item.foodId&&food?'linked':item.foodId?'unavailable':'unlinked';
 const source=sourceStatus(food);
 return {foodLinkStatus,compositionStatus,sourceStatus:source,recordStatus:foodLinkStatus==='unavailable'?'needs_check':item.id?'verified':'partial',food,
  consumptionLabel:item.consumptionBasis==='provided'||/주문|제공|공동/.test(item.basis)?'제공 메뉴 기준':item.consumptionBasis==='consumed'||/사용자 확인 섭취|실제 섭취 확인/.test(item.basis)?'섭취 확인':'섭취 여부 미확인'};
}
// Compare connector escaping / UUID formatting without ever rewriting persisted keys.
export function canonicalSourceKey(value:string){return value.replace(/\\+(:)/g,'$1').replace(/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}|[a-f\d]{32}/gi,id=>canonicalId(id));}
export function foodIdentityProperties(name:string){return {
 '식품명':{title:[{type:'text',text:{content:name.trim().normalize('NFC')}}]},
 '정보 정확도':{select:{name:'미확인'}},'정보 출처':{rich_text:[{type:'text',text:{content:'미확인'}}]},
 '기준 설명':{rich_text:[{type:'text',text:{content:'메뉴 정체성 연결용. 기준 영양성분 및 개인 섭취량 미확인.'}}]},
};}
export function auditNutrition(items:Intake[],foods:Food[]){
 const keys=new Map<string,Intake[]>();
 for(const item of items){const key=canonicalSourceKey(item.key);if(key)keys.set(key,[...(keys.get(key)||[]),item]);}
 return items.map(item=>{
  const matches=exactFoodMatches(item.name,foods),duplicate=!!item.key&&(keys.get(canonicalSourceKey(item.key))?.length||0)>1;
  const linked=foods.find(food=>item.foodId&&canonicalId(food.id)===canonicalId(item.foodId));
  const action=duplicate?'conflict':item.foodId?(linked?'keep':'unavailable'):matches.length>1?'ambiguous':matches.length===1?'link_candidate':'identity_candidate';
  return {id:item.id,action,diagnostics:[...(!item.foodId?['관련 식품 공란']:[]),...(!item.groups.length?['식품군 공란']:[]),...(!item.key?['원본 키 공란']:[]),...(!item.basis.trim()?['산정 근거 공란']:[]),...(item.accuracy==='미확인'?['섭취 정확도 미확인']:[]),...(item.nutritionAccuracy==='미확인'?['영양 정확도 미확인']:[])],risk:duplicate||action==='ambiguous'||action==='unavailable'?'review':'approval_required',
   target:action==='identity_candidate'?'Food Library (new identity candidate)':'Food Intake',
   changedProperties:action==='link_candidate'?['관련 식품']:action==='identity_candidate'?Object.keys(foodIdentityProperties(item.name)):[],
   preserved:{amount:item.amount,unit:item.unit,accuracy:item.accuracy,nutritionAccuracy:item.nutritionAccuracy,nutrition:item.nutrition},
   before:{foodId:item.foodId,groups:item.groups},after:action==='link_candidate'?{'관련 식품':{relation:[{id:matches[0].id}]}}:action==='identity_candidate'?foodIdentityProperties(item.name):{},
   evidence:action==='link_candidate'?'정규화된 이름/별칭의 유일한 정확 일치':'자동 연결하지 않음',preserveQuantities:true};
 });
}
