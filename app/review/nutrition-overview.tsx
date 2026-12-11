import type {NutritionView} from '../../lib/food-store';
import type {Feeling} from '../../lib/wellness-contracts';
import {CompositionSummary} from './composition-summary';
import {summaryMeals} from './composition-summary-model';
import {NutritionDataDetails} from './nutrition-data-details';
export function NutritionOverview({view,period=false,onRetry,experiences=[],experienceError=''}:{view:NutritionView;period?:boolean;onRetry?:()=>void;experiences?:Feeling[];experienceError?:string}){
 const meals=summaryMeals(view),data=view.analysis;
 return <section className="nutrition-overview" aria-label={period?'기간 식사 구성':'오늘의 식사 구성'}><h3>{period?'기간 식사 구성':'오늘의 식사 구성'}</h3>
 {view.nutritionError&&<div className="composition-load-error"><p role="alert">{view.nutritionError}</p>{onRetry&&<button type="button" onClick={onRetry}>다시 불러오기</button>}</div>}
 {data&&<p className="diary-small">식사 {data.mealCount}건 · 구성 상세 등록 {data.composition.recordedMeals}건 · {period?'현재 조회 기간':'선택한 날짜'} 기준{data.skippedMeals>0?' · 미섭취 제외 '+data.skippedMeals+'건':''}</p>}
 {!meals.length&&(data?.skippedMeals??0)>0?<p>명시적 미섭취 기록은 구성 요약에서 제외했어요.</p>:(!view.nutritionError||meals.length>0)&&<CompositionSummary meals={meals} mode={period?'period':'daily'} experiences={experiences} experienceError={experienceError} showExperience/>}
 <NutritionDataDetails view={view} meals={meals} period={period} onRetry={onRetry}/>
 </section>;
}
