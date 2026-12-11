import type {ReactNode} from 'react';
import type {NutritionView} from '../../lib/food-store';
import {nutrientNames,type NutrientSubtotal} from '../../lib/nutrition-contracts';
import {Disclosure} from './disclosure';
import {MealComposition} from './meal-composition';
import {materialStatus,type CompositionMeal} from './composition-summary-model';
import {MetricTrend} from './wellness-ui';
const number=(value:number)=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(value);
export function KnownNutritionValues({values}:{values:Record<string,NutrientSubtotal>|null|undefined}){
 const known=nutrientNames.slice(0,6).filter(name=>values?.[name]?.value!=null);
 if(!known.length)return <p className="diary-small nutrition-unverified">영양성분 자료 미확인 · 정량 정보가 아직 없어요.</p>;
 return <><dl className="nutrition-known-values">{known.map(name=>{const row=values![name];return <div key={name}><dt>{name} · 기록 소계</dt><dd>{number(row.value!)}{row.estimated>0&&<small>추정 포함</small>}</dd><small>확인 {Math.max(0,row.known-row.estimated)} · 추정 {row.estimated} · 미확인 {row.missing}</small></div>;})}</dl><p className="diary-small">미확인은 0이 아니에요. 저장된 항목의 소계이며 전체 식사 영양 합계가 아닙니다.</p></>;
}
export function NutritionDataContent({view,meals,period=false,onRetry,children}:{view:NutritionView;meals:CompositionMeal[];period?:boolean;onRetry?:()=>void;children?:ReactNode}){
 const error=view.nutritionError,unavailable=materialStatus(meals,error).startsWith('자료 조회 실패');
 const selected=view.meals.filter(row=>meals.some(meal=>meal.mealId.replaceAll('-','').toLowerCase()===row.mealId.replaceAll('-','').toLowerCase()));
 const values=meals.length===1&&selected.length===1?selected[0].subtotal:view.subtotal;
 return <>
 {unavailable&&<div><p role="alert">{error||'식품 정보를 불러오지 못했어요'}</p>{onRetry&&<button type="button" onClick={onRetry}>자료 다시 불러오기</button>}</div>}
 {meals.map(meal=><section className="nutrition-source-meal" key={meal.mealId}><h4>{meal.date} · {meal.title||'식사'}</h4>{meal.menuOriginal&&<p className="diary-small">메뉴 원문: {meal.menuOriginal}</p>}{meal.unavailable?<p role="alert">메뉴 상세 정보를 불러오지 못했어요</p>:<MealComposition items={meal.items}/>}</section>)}
 {!meals.length&&!error&&<p>{view.analysis?.skippedMeals?'명시적 미섭취 기록은 구성 요약에서 제외합니다.':'식사 기록 없음'}</p>}
 <h4>기존 영양 자료</h4>{error&&!values?<p>영양 자료를 불러오지 못했어요.</p>:<KnownNutritionValues values={values}/>}
 {selected.map(row=>{const stored=row.items.filter(item=>item.amount!==null||nutrientNames.slice(0,6).some(name=>item.nutrition[name]!==null));return <section key={row.mealId}>
 {row.job&&<p className="diary-small">{row.title} · {row.job.status==='analyzing'?'분석 중 · 마지막 저장 자료':row.job.status==='failed'?'분석 오류 · 마지막 저장 자료':row.job.status==='stale'?'원본 변경 · 재분석 확인 필요':'저장 자료 조회 상태: '+row.job.status}</p>}
 {row.analysis.pendingItems.length>0&&<p className="diary-small">미연결 메뉴 후보: {row.analysis.pendingItems.join(' / ')}</p>}
 {stored.length>0&&<Disclosure title={row.title+' 품목별 저장 수치'}>{stored.map(item=><div key={item.id}><h4>{item.name}</h4><p>{item.amount===null?'실제 중량 미확인':number(item.amount)+' '+item.unit} · {item.accuracy}</p><dl className="health-values">{nutrientNames.slice(0,6).filter(name=>item.nutrition[name]!==null).map(name=><div key={name}><dt>{name}</dt><dd>{number(item.nutrition[name]!)}</dd></div>)}</dl></div>)}</Disclosure>}
 </section>;})}
 {period&&view.analysis&&<>{['열량(kcal)','단백질(g)'].map(name=>{const data=view.analysis!;return data.totals[name].knownSum===null?null:<div key={name}><p className="diary-small">{name} 기록일 평균 {data.totals[name].average===null?'미확인':number(data.totals[name].average!)} · 유효 {data.totals[name].validDays}/{data.days.length}일</p><MetricTrend title={'날짜별 '+name+' 기록 소계'} unit={name==='열량(kcal)'?'kcal':'g'} rows={data.days.map(day=>({day:day.day,value:day.totals[name]}))}/></div>;})}<p className="diary-small">기록이 없는 날짜는 평균에서 제외합니다. 기존 확인 범위를 유지하며 미확인을 0으로 계산하지 않습니다.</p></>}
 <p className="diary-small">식이섬유는 저장된 섭취 스냅샷이 없어 표시하지 않습니다. 수분·카페인은 기존 별도 기록을 사용해요.</p>
 {onRetry&&!unavailable&&<button type="button" onClick={onRetry}>자료 다시 불러오기</button>}
 {children}
 </>;
}
export function NutritionDataDetails(props:Parameters<typeof NutritionDataContent>[0]){
 return <Disclosure className="nutrition-data-disclosure" title={<span className="nutrition-data-title"><span>자료 및 확인 상태</span><small>{!props.meals.length&&props.view.analysis?.skippedMeals?'명시적 미섭취 기록 · 구성 요약 제외':materialStatus(props.meals,props.view.nutritionError)}</small></span>}><NutritionDataContent {...props}/></Disclosure>;
}
