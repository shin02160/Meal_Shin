'use client';
import type {NutritionView} from '../../lib/food-store';
import {KnownNutritionValues} from './nutrition-data-details';
import {durationText} from '../../lib/wellness-display';
import {useDiaryResource} from './diary-resource';
import {Phase2Panel} from './phase2-health';
import {NutritionPanel,displayNumber} from './nutrition-panel';
import {WellnessMetric} from './wellness-ui';
export function MealSummaryMetrics({view}:{view:NutritionView}) {
 const r=view.rhythm;
 return <><h4>식사 리듬</h4><div className="wellness-metrics"><WellnessMetric label="평균 식사시간" value={durationText(r.average)} note={'유효 주식사 '+r.valid+'건'}/><WellnessMetric label="15분 이상 식사" value={r.valid?displayNumber((r.valid-r.fast)/r.valid*100)+'%':'미기록'} note={(r.valid-r.fast)+'/'+r.valid+'회'}/></div>
 <h4>영양 정보</h4>{view.nutritionError?<p role="alert" className="error">{view.nutritionError}</p>:<KnownNutritionValues values={view.subtotal}/>}
 </>;
}
export function MealSummaryCard({date}:{date:string}) {
 const state=useDiaryResource<NutritionView>('nutrition/summary?date='+date);
 return <section id="meal-summary" className="meal-summary wellness-section tone-meal" aria-labelledby="meal-summary-heading"><h3 id="meal-summary-heading">하루 식사 요약</h3>
 {state.error?<div><p className="error" role="alert">{state.error}</p><button onClick={state.retry}>다시 불러오기</button></div>:state.data?<MealSummaryMetrics view={state.data}/>:<p role="status">식사 요약을 불러오는 중입니다.</p>}
 <Phase2Panel query={'date='+date} summaryOnly/><NutritionPanel query={'date='+date}/>
 </section>;
}
