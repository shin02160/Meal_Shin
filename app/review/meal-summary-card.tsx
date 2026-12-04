'use client';
import type {NutritionView} from '../../lib/food-store';
import {nutrientNames} from '../../lib/nutrition-contracts';
import {durationText} from '../../lib/wellness-display';
import {useDiaryResource} from './diary-resource';
import {Phase2Panel} from './phase2-health';
import {NutritionPanel,displayNumber} from './nutrition-panel';
import {WellnessMetric} from './wellness-ui';
export function MealSummaryMetrics({view}:{view:NutritionView}) {
 const r=view.rhythm,groups=[...new Set(view.meals.flatMap(row=>row.groups))];
 return <><h4>식사 리듬</h4><div className="wellness-metrics"><WellnessMetric label="평균 식사시간" value={durationText(r.average)} note={'유효 주식사 '+r.valid+'건'}/><WellnessMetric label="15분 이상 식사" value={r.valid?displayNumber((r.valid-r.fast)/r.valid*100)+'%':'미기록'} note={(r.valid-r.fast)+'/'+r.valid+'회'}/></div>
 <h4>영양 정보</h4>{view.nutritionError?<p role="alert" className="error">{view.nutritionError}</p>:<><p className="diary-small">연결된 섭취 항목의 소계예요. 전체 식사의 영양 합계는 아닙니다.</p><dl className="meal-summary-nutrients">{nutrientNames.slice(0,6).map(name=>{const value=view.subtotal?.[name];return <div key={name}><dt>{name}</dt><dd>{displayNumber(value?.value)}{value&&value.estimated>0&&<small>추정 포함</small>}</dd><small>확인 {Math.max(0,(value?.known??0)-(value?.estimated??0))} · 추정 {value?.estimated??0} · 미확인 {value?.missing??0}</small></div>;})}</dl>{groups.length>0&&<p>포함 확인 식품군: {groups.join(' · ')}</p>}</>}
 </>;
}
export function MealSummaryCard({date}:{date:string}) {
 const state=useDiaryResource<NutritionView>('nutrition/summary?date='+date);
 return <section id="meal-summary" className="meal-summary wellness-section tone-meal" aria-labelledby="meal-summary-heading"><h3 id="meal-summary-heading">하루 식사 요약</h3>
 {state.error?<div><p className="error" role="alert">{state.error}</p><button onClick={state.retry}>다시 불러오기</button></div>:state.data?<MealSummaryMetrics view={state.data}/>:<p role="status">식사 요약을 불러오는 중입니다.</p>}
 <Phase2Panel query={'date='+date} summaryOnly/><NutritionPanel query={'date='+date}/>
 </section>;
}
