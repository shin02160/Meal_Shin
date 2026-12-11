import type {NutritionView} from '../../lib/food-store';
import {nutrientNames} from '../../lib/nutrition-contracts';
import {Disclosure} from './disclosure';
import {WellnessMetric,MetricTrend} from './wellness-ui';
import {MealComposition} from './meal-composition';
import {displayNumber} from './nutrition-panel';
export function NutritionOverview({view,period=false,onRetry}:{view:NutritionView;period?:boolean;onRetry?:()=>void}){
 const data=view.analysis;
 if(!data)return view.nutritionError?<p role="alert">{view.nutritionError}</p>:null;
 return <section className="nutrition-overview" aria-label={period?'기간 식사 구성':'오늘의 식사 구성'}><h3>{period?'기간 식사 구성':'오늘의 식사 구성'}</h3>
 {view.nutritionError&&<div role="alert">{view.nutritionError}{onRetry&&<button onClick={onRetry}>다시 불러오기</button>}</div>}
 <p className="diary-small">식사 {data.mealCount}건 · 메뉴 상세 등록 {data.composition.recordedMeals}건 · 미섭취 제외 {data.skippedMeals}건</p>
 {!data.composition.meals.length&&<p>등록된 공유 식사가 없어요</p>}
 {data.composition.meals.map(meal=><section className="composition-meal" key={meal.mealId}><h4>{meal.date} · {meal.title||'식사'}</h4>{!meal.menus.length&&<p>{meal.menuOriginal||'메뉴 원문 미입력'}</p>}{view.nutritionError?<p>메뉴 상세 정보를 불러오지 못했어요</p>:<MealComposition items={meal.menus} compact/>}</section>)}
 {onRetry&&data.composition.meals.some(meal=>meal.menus.some(item=>item.integrity?.foodLinkStatus==='unavailable'))&&<button onClick={onRetry}>식품 정보 다시 불러오기</button>}
 <p className="diary-small">메뉴와 식품군의 기록 범위입니다. 개인 섭취량이나 영양 목표 달성을 판단하지 않아요.</p>
 <Disclosure title="메뉴별 데이터 확인 현황">{data.composition.meals.map(meal=><section key={meal.mealId}><h4>{meal.date} · {meal.title}</h4>{view.nutritionError?<p>메뉴 상세 조회 실패</p>:<MealComposition items={meal.menus}/>}</section>)}</Disclosure>
 <Disclosure title="기존 영양 수치 · 산정 범위">
 <div className="wellness-metrics">{nutrientNames.slice(0,4).map(name=>{const total=data.totals[name];return <WellnessMetric key={name} label={name+' · 기록 소계'} value={displayNumber(total.knownSum)} note={'확인 '+total.confirmedItemCount+' · 추정 '+total.estimatedItemCount+' · 미확인 '+total.unknownItemCount+'항목'}/>;})}</div>
 <p className="diary-small">일부 메뉴 기준의 소계입니다. 미연결 메뉴 후보는 아래 산정 범위에서 별도로 확인할 수 있어요. 미기록 메뉴와 분량을 0으로 계산하지 않으며, 전체 섭취량이나 목표 달성을 뜻하지 않아요.</p>
 <Disclosure title="당류·나트륨·산정 범위"><dl className="health-values">{nutrientNames.slice(4,6).map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(data.totals[name].knownSum)}</dd></div>)}</dl><p>식이섬유는 저장된 섭취 스냅샷이 없어 표시하지 않습니다.</p>{data.analyses.map(row=><p key={row.mealId}>{row.date} · {row.status==='needs_review'?'영양정보 미확인':'부분 분석'} · 연결 {row.itemCount}항목{row.pendingItems.length?' · 미연결 후보: '+row.pendingItems.join(' / '):' · 전체 재료·분량 확인 필요'}</p>)}</Disclosure>
 {period&&<><p className="diary-small">열량 소계의 기록일 평균 {displayNumber(data.totals['열량(kcal)'].average)}kcal · 유효 {data.totals['열량(kcal)'].validDays}/{data.days.length}일. 기록이 없는 날짜는 평균에서 제외합니다.</p><MetricTrend title="날짜별 열량 소계 · 부분 분석" unit="kcal" rows={data.days.map(day=>({day:day.day,value:day.totals['열량(kcal)'],note:day.linkedMeals+'/'+day.meals+'식사 연결'}))}/><MetricTrend title="날짜별 단백질 소계 · 부분 분석" unit="g" rows={data.days.map(day=>({day:day.day,value:day.totals['단백질(g)']}))}/></>}
 </Disclosure></section>;
}
