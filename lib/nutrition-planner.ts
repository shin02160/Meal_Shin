import {canonicalSourceKey} from './nutrition-integrity';
import {createHash} from 'node:crypto';
import type {Meal} from './contracts';import type {Food,Intake} from './nutrition-contracts';
import {menuParts,normalizedFoodName,exactFoodMatches,nutritionVersion} from './nutrition-analysis';
import {scaleNutrition} from './nutrition';
export const nutritionHash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const mealNutritionVersion=(meal:Meal)=>nutritionHash({id:meal.id,title:meal.title,foods:meal.foods,category:meal.category,start:meal.startAt,end:meal.endAt});
const id=(s:string)=>s.replaceAll('-','').toLowerCase().replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
export function planNutrition(meal:Meal,foods:Food[],existing:Intake[],consumptionConfirmed=false){
 const version=mealNutritionVersion(meal),counts=new Map<string,number>();
 const skipped=/미섭취|결식/.test(meal.category+' '+meal.title);
 const confirmed=consumptionConfirmed||!!meal.endAt&&Number.isFinite(Date.parse(meal.endAt))&&Date.parse(meal.endAt)>=Date.parse(meal.startAt);
 const parts=menuParts(meal.foods);
 const items=(skipped?[]:parts.slice(0,40)).map((raw,index)=>{
  const stableItemKey=nutritionHash(raw.replace(/\d+(?:\.\d+)?\s*(?:g|ml)/gi,'').toLowerCase().replace(/[\s\p{P}]/gu,'')).slice(0,24);
  const quantities=[...raw.matchAll(/(?<![\d.+-])([0-9]+(?:\.[0-9]+)?)\s*(g|ml)(?![a-z])/gi)];
  const divisor=raw.match(/([2-9]|10)\s*인\s*균등(?:\s*(?:분할|가정))?/);
  const portionEstimated=!!divisor;
  const name=raw.replace(/([2-9]|10)\s*인\s*균등(?:\s*(?:분할|가정))?/, '').replace(/(?<![\d.+-])([0-9]+(?:\.[0-9]+)?)\s*(g|ml)(?![a-z])/gi,'').replace(/전량|섭취\s*확인/g,'').replace(/[()]/g,'').trim();
  const candidates=exactFoodMatches(name,foods);
  const food=candidates.length===1?candidates[0]:null;
  const amount=quantities.length===1?Number(quantities[0][1])/(divisor?Number(divisor[1]):1):null,unit=quantities[0]?.[2].toLowerCase()==='ml'?'mL':'g';
  const occurrence=food?(counts.get(food.id)??0)+1:index+1;if(food)counts.set(food.id,occurrence);
  // Legacy pending-key hashing is intentionally retained; identity matching is stricter.
  const generatedKey=food?id(meal.id)+':'+id(food.id)+':'+occurrence:id(meal.id)+':pending:'+stableItemKey+':'+occurrence;
  const matches=existing.filter(item=>canonicalSourceKey(item.key)===canonicalSourceKey(generatedKey)),before=matches[0],key=before?.key||generatedKey;
  let reason=!confirmed?'실제 섭취 확정 전입니다.':candidates.length>1?'동일 이름의 식품 기준이 여러 개입니다.':!food?'정확히 일치하는 식품 기준이 없습니다.':food.accuracy==='제품 표시'&&food.brand&&normalizedFoodName(name)!==normalizedFoodName(food.name)&&!normalizedFoodName(name).includes(normalizedFoodName(food.brand))?'제품 브랜드를 확인해 주세요.':amount===null?'실제 g/mL 분량 확인이 필요합니다.':amount<0||amount>10000?'섭취량 범위를 확인해 주세요.':food.unit!==unit?'g/mL 단위를 자동 환산하지 않습니다.':!food.basis||food.basis<=0||!food.source.trim()||!food.checked||food.accuracy==='미확인'?'식품의 기준량·출처·확인일 확인이 필요합니다.':(/남김|남겼|국물|소스|나눠|절반|추정|반개/.test(raw)||!divisor&&/균등|\d+\s*인/.test(raw))?'부분 섭취·구성별 분량을 확인해 주세요.':'';
  if(matches.length>1)reason='원본 키가 중복되어 있습니다.';
  if(!before&&existing.some(item=>!item.key||item.key.includes(':pending:')&&normalizedFoodName(item.name)===normalizedFoodName(name)))reason='기존 미확인 항목과의 연결을 검토해 주세요.';
  const nutrition=food&&amount!==null&&!reason?scaleNutrition(food,amount,unit):null;
  const unchanged=before&&before.amount===amount&&before.unit===unit;
  return {stableItemKey,key,name:raw,foodId:food?.id??null,amount,unit:unit as 'g'|'mL',occurrence,
   action:reason?'hold':before?unchanged?'existing':'update':'create',reason,
   before:before??null,nutrition,
   accuracy:portionEstimated?'추정값':'확인값',nutritionAccuracy:food?.accuracy==='제품 표시'&&!portionEstimated?'제품 표시 기반':'추정',
   basis:food?'출처 '+food.source+' · 확인일 '+food.checked+' · 기준 '+food.basis+food.unit+' · 기록 분량 '+amount+unit+(divisor?' · '+divisor[1]+'인 균등 분할 가정, 개인 실제 분량 미확인':'')+' · '+nutritionVersion:'',
   foodReference:food?{id:food.id,basis:food.basis,unit:food.unit,accuracy:food.accuracy,source:food.source,checked:food.checked,nutrition:food.nutrition}:null};
 });
 const conflicts=items.filter(item=>item.reason.includes('중복'));
 const holds=items.filter(item=>item.action==='hold');
 const state=skipped?'not_applicable':!confirmed?'queued':!items.length||holds.length===items.length?'needs_review':holds.length||parts.length>40||items.some(i=>i.nutrition&&Object.entries(i.action==='existing'&&i.before?i.before.nutrition:i.nutrition).some(([key,value])=>['열량(kcal)','탄수화물(g)','단백질(g)','지방(g)','당류(g)','나트륨(mg)'].includes(key)&&value===null))||existing.some(item=>!items.some(p=>p.key===item.key))?'partial':'complete';
 const plan={mealId:meal.id,expectedMealVersion:version,calculationVersion:nutritionVersion,state,items,
  pendingItems:holds.map(item=>({name:item.name,reason:item.reason})),conflicts:conflicts.length,
  warnings:[...(parts.length>40?['ITEM_LIMIT']:[]),...(!parts.length?['NO_MENU_ITEMS']:[])]};
 return {...plan,fingerprint:nutritionHash(plan)};
}
export type NutritionPlan=ReturnType<typeof planNutrition>;
