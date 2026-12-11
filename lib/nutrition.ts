import {nutritionAnalysis} from './nutrition-analysis';
import {canonicalId} from './food-id';
import {intakeIntegrity} from './nutrition-integrity';
import type { Meal } from './contracts';
import { notionDay, shiftDate, timestamp } from './date';
import { HttpError } from './errors';
import { nutrientNames, type Food, type Intake, type Nutrients } from './nutrition-contracts';

export function scaleNutrition(food:Pick<Food,'basis'|'unit'|'nutrition'>,amount:number,unit:string):Nutrients {
  if (!Number.isFinite(food.basis)||food.basis!<=0||!Number.isFinite(amount)||amount<0||!['g','mL'].includes(unit)||unit!==food.unit) throw new HttpError(422,'기준량·섭취량과 g/mL 단위를 확인해 주세요. 자동 단위 환산은 지원하지 않습니다.');
  return Object.fromEntries(nutrientNames.map(name=>[name,food.nutrition[name]===null?null:food.nutrition[name]!*amount/food.basis!])) as Nutrients;
}
export function estimated(item:Intake) {
  return item.accuracy!=='확인값'||item.nutritionAccuracy!=='제품 표시 기반';
}
export function nutritionSubtotal(items:Intake[]) {
  return Object.fromEntries(nutrientNames.map(name=>{
    const known=items.filter(item=>item.nutrition[name]!==null);
    return [name,{value:known.length?known.reduce((sum,item)=>sum+item.nutrition[name]!,0):null,known:known.length,missing:items.length-known.length,estimated:known.filter(estimated).length}];
  })) as Record<typeof nutrientNames[number],{value:number|null;known:number;missing:number;estimated:number}>;
}
export function mealNutrition(meal:Meal,items:Intake[]) {
  const linked=items.filter(item=>canonicalId(item.mealId)===canonicalId(meal.id)).map(item=>({...item,integrity:item.integrity??intakeIntegrity(item)}));
  // Free text cannot prove that every ingredient or portion has been recorded.
  return {analysis:nutritionAnalysis(meal,linked),mealId:meal.id,menuOriginal:meal.foods,items:linked,subtotal:nutritionSubtotal(linked),coverage:linked.length?'일부 연결 · 커버리지 미확인':'미연결 · 커버리지 미확인',groups:[...new Set(linked.flatMap(item=>item.groups))]};
}
export function eatingRhythm(meals:Meal[],start:string,end:string) {
  const unique=[...new Map(meals.map(meal=>[meal.id,meal])).values()].sort((a,b)=>timestamp(a.startAt)-timestamp(b.startAt));
  const inRange=unique.filter(meal=>notionDay(meal.startAt)>=start&&notionDay(meal.startAt)<=end);
  const mains=inRange.filter(meal=>['아침','점심','저녁'].includes(meal.category)&&!/미섭취|결식/.test(meal.title));
  const valid=mains.filter(meal=>Number.isFinite(timestamp(meal.startAt))&&Number.isFinite(timestamp(meal.endAt))&&timestamp(meal.endAt)>=timestamp(meal.startAt));
  const duration=(meal:Meal)=>(timestamp(meal.endAt)-timestamp(meal.startAt))/60000;
  const fast=valid.filter(meal=>duration(meal)<15).length;
  const missing=mains.filter(meal=>!Number.isFinite(timestamp(meal.endAt))).length;
  const intervals=inRange.map(meal=>{
    const index=unique.findIndex(row=>row.id===meal.id);
    const previous=unique[index-1];
    const day=notionDay(meal.startAt);
    const previousDay=previous?notionDay(previous.startAt):'';
    const minutes=previous?(timestamp(meal.startAt)-timestamp(previous.endAt))/60000:NaN;
    const overnight=previous?.category==='저녁'&&meal.category==='아침'&&previousDay===shiftDate(day,-1);
    const adjacent=previousDay===day||previousDay===shiftDate(day,-1);
    return {mealId:meal.id,date:day,label:overnight?'기록상 저녁~아침 간격':'기록상 식사 간격',minutes:previous&&adjacent&&Number.isFinite(minutes)&&minutes>=0?minutes:null};
  });
  return {valid:valid.length,missing,invalid:mains.length-valid.length-missing,excluded:inRange.length-mains.length,fast,
    average:valid.length?valid.reduce((sum,meal)=>sum+duration(meal),0)/valid.length:null,fastRatio:valid.length?fast/valid.length:null,
    days:[...new Set(inRange.map(meal=>notionDay(meal.startAt)))].map(day=>({date:day,meals:valid.filter(meal=>notionDay(meal.startAt)===day).map(meal=>({id:meal.id,category:meal.category,startAt:meal.startAt,minutes:duration(meal)}))})),
    intervals,notice:'공유된 기록에서 확인한 간격입니다. 간식·열량 음료와 미기록 가능성이 있어 실제 공복 시간을 뜻하지 않습니다.'};
}

