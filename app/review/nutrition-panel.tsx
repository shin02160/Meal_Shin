'use client';
import {CompositionSummary} from './composition-summary';
import {summaryMeals,materialStatus} from './composition-summary-model';
import {NutritionDataDetails,NutritionDataContent} from './nutrition-data-details';
import Link from 'next/link';
import { useEffect,useState } from 'react';
import type { NutritionView } from '../../lib/food-store';
import { DiaryIcon } from './diary-ui';
export const displayNumber=(value:number|null|undefined)=>value==null?'—':new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(value);
export async function nutritionRequest<T>(path:string,signal?:AbortSignal):Promise<T> {
  const response=await fetch('/api/nutrition/'+path,{method:'GET',cache:'no-store',signal});
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error||'기록을 불러오지 못했습니다.'),{status:response.status});
  return data;
}
export function NutritionPanel({query,mealId}:{query:string;mealId?:string}) {
 const [ownerCorrection,setOwnerCorrection]=useState(false),[enabled,setEnabled]=useState(!!mealId),[version,setVersion]=useState(0),[open,setOpen]=useState(false);
 const [result,setResult]=useState<{query:string;value:NutritionView}|null>(null),[failure,setFailure]=useState<{query:string;message:string}|null>(null);
 useEffect(()=>{if(!mealId)return;const controller=new AbortController();fetch('/api/owner/session',{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(v=>{if(!controller.signal.aborted)setOwnerCorrection(v?.enabled===true&&v?.authenticated===true&&v?.writeReady===true);}).catch(()=>{});return()=>controller.abort();},[mealId]);
 useEffect(()=>{if(!enabled)return;const controller=new AbortController();nutritionRequest<NutritionView>('summary?'+query,controller.signal).then(value=>{if(!controller.signal.aborted){setResult({query,value});setFailure(null);}}).catch(reason=>{if(!controller.signal.aborted)setFailure({query,message:reason.message});});return()=>controller.abort();},[enabled,query,version]);
 const error=failure?.query===query?failure.message:'',view=!error&&result?.query===query?result.value:null;
 const retry=()=>{setFailure(null);setResult(null);setVersion(value=>value+1);};
 const meals=view?summaryMeals(view,mealId):[];
 const state=error?<div><p role="alert">{error}</p><button type="button" onClick={retry}>다시 불러오기</button></div>:!view?<div className="composition-loading"><p role="status">식사 구성과 자료를 불러오는 중이에요.</p></div>:null;
 if(mealId)return <section className="meal-nutrition-quick" aria-label="식사 구성 요약"><h3>식사 구성 요약</h3>{state}{view&&<>
  {view.nutritionError&&<div><p role="alert">{view.nutritionError}</p><button type="button" onClick={retry}>다시 불러오기</button></div>}
  <CompositionSummary meals={meals} mode="meal"/>
  <NutritionDataDetails view={view} meals={meals} onRetry={retry}>
   {ownerCorrection&&<Link className="diary-button" href="/review/quick-record">소유자 기록에서 식품 연결 확인</Link>}
   <Link className="diary-related-link" href="/review/foods">식품 라이브러리 보기 <DiaryIcon name="arrow" size={18}/></Link>
  </NutritionDataDetails>
 </>}</section>;
 return <details className="period-disclosure nutrition-panel" onToggle={event=>{setOpen(event.currentTarget.open);if(event.currentTarget.open&&!enabled)setEnabled(true);}}>
  <summary aria-expanded={open}><span><DiaryIcon name="leaf" size={18}/> 식사 리듬 · 영양</span></summary>
  {enabled&&state}{view&&<><MealRhythmDetails view={view}/><h4>자료 및 확인 상태</h4><p className="diary-small">{materialStatus(meals,view.nutritionError)}</p><NutritionDataContent view={view} meals={meals} onRetry={retry}/></>}
 </details>;
}
function MealRhythmDetails({view}:{view:NutritionView}){
 const rhythm=view.rhythm,latestNight=rhythm.intervals.filter(item=>item.label==='기록상 저녁~아침 간격'&&item.minutes!==null).at(-1);
 return <section className="nutrition-section"><h3>식사 리듬</h3><dl className="nutrition-metrics"><div><dt>평균 식사시간</dt><dd>{displayNumber(rhythm.average)}{rhythm.average!==null?'분':''}</dd></div><div><dt>15분 미만 비율</dt><dd>{rhythm.fastRatio===null?'—':displayNumber(rhythm.fastRatio*100)+'%'} <small>({rhythm.fast}/{rhythm.valid})</small></dd></div><div><dt>최근 기록상 저녁~아침 간격</dt><dd>{latestNight?Math.floor(latestNight.minutes!/60)+'시간 '+displayNumber(latestNight.minutes!%60)+'분':'—'}</dd>{latestNight&&<small>{latestNight.date} 기준</small>}</div></dl>
 <p className="diary-small">유효 주식사 {rhythm.valid}건 · 종료 누락 {rhythm.missing}건 · 시간 오류 {rhythm.invalid}건 · 간식/야식 등 제외 {rhythm.excluded}건. 15분 이상은 충족으로 집계합니다.</p><p className="diary-small">주간 참고 기준: 15분 미만 비율 25% 이하. 기존 목표의 기준·버전과 평가 상태는 변경하지 않습니다.</p>
 <details><summary>날짜별 식사시간과 기록상 간격</summary>{rhythm.days.map(day=><section key={day.date}><h4>{day.date}</h4>{!day.meals.length&&<p>유효 식사시간 없음</p>}{day.meals.map(meal=><div className="nutrition-rhythm-row" key={meal.id}><span>{new Date(meal.startAt).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false})} {meal.category}</span><meter min={0} max={Math.max(30,meal.minutes)} value={meal.minutes} aria-label={meal.category+' 식사시간 '+displayNumber(meal.minutes)+'분'}/><span>{displayNumber(meal.minutes)}분</span></div>)}</section>)}{rhythm.intervals.map(interval=><p key={interval.mealId}>{interval.date} · {interval.label}: {interval.minutes===null?'계산 불가':displayNumber(interval.minutes)+'분'}</p>)}</details><p className="diary-small">{rhythm.notice}</p></section>;
}
