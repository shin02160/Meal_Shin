'use client';
import {MealComposition} from './meal-composition';
import Link from 'next/link';
import { useEffect,useState } from 'react';
import type { NutritionView } from '../../lib/food-store';
import { nutrientNames } from '../../lib/nutrition-contracts';
import { estimated } from '../../lib/nutrition';
import { DiaryIcon } from './diary-ui';
export const displayNumber=(value:number|null|undefined)=>value==null?'—':new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(value);
export async function nutritionRequest<T>(path:string,signal?:AbortSignal):Promise<T> {
  const response=await fetch('/api/nutrition/'+path,{method:'GET',cache:'no-store',signal});
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error||'기록을 불러오지 못했습니다.'),{status:response.status});
  return data;
}
export function NutritionPanel({query,mealId}:{query:string;mealId?:string}) {
  const [ownerCorrection,setOwnerCorrection]=useState(false);
  useEffect(()=>{if(!mealId)return;const controller=new AbortController();fetch('/api/owner/session',{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(v=>{if(!controller.signal.aborted)setOwnerCorrection(v?.enabled===true&&v?.authenticated===true&&v?.writeReady===true);}).catch(()=>{});return()=>controller.abort();},[mealId]);
  const [enabled,setEnabled]=useState(!!mealId);
  const [version,setVersion]=useState(0);
  const [result,setResult]=useState<{query:string;value:NutritionView}|null>(null);
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  useEffect(()=>{
    if(!enabled) return;
    const controller=new AbortController();
    nutritionRequest<NutritionView>('summary?'+query,controller.signal).then(value=>{if(!controller.signal.aborted){setResult({query,value});setError('');setPending(false);}}).catch(reason=>{if(!controller.signal.aborted){setError(reason.message);setPending(false);}});
    return ()=>controller.abort();
  },[enabled,query,version]);
  const view=result?.query===query?result.value:null;
  const rows=view?.meals.filter(meal=>!mealId||meal.mealId===mealId)??[];
  const rhythm=view?.rhythm;
  const latestNight=rhythm?.intervals.filter(item=>item.label==='기록상 저녁~아침 간격'&&item.minutes!==null).at(-1);
  const minutesText=(minutes:number)=>Math.floor(minutes/60)+'시간 '+displayNumber(minutes%60)+'분';
  return <>{mealId&&<section className="meal-nutrition-quick" aria-label="식사 영양 요약"><h3>식사 구성</h3>{ownerCorrection&&<Link className="diary-button" href="/review/quick-record">소유자 기록에서 식품 연결 확인</Link>}{!view&&!error?<p role="status">영양 기록을 불러오는 중입니다.</p>:null}{error&&<p role="alert">{error}</p>}{view?.nutritionError&&<p role="alert">{view.nutritionError}</p>}{rows.map(row=><div key={row.mealId}><p className="diary-small">{row.job?.status==='analyzing'?'분석 중 · 마지막 저장값':row.job?.status==='failed'?'분석 오류 · 마지막 저장값':row.job?.status==='stale'?'원본 변경 · 재분석 필요':'메뉴 구성 · 자료 확인 상태'}</p>{!row.items.length&&<p>{row.menuOriginal}</p>}{row.intakeUnavailable?<p role="alert">메뉴 상세 정보를 불러오지 못했어요</p>:<MealComposition items={row.items}/>}{row.analysis.pendingItems.length>0&&<p className="diary-small">미연결 메뉴 후보: {row.analysis.pendingItems.join(' / ')}</p>}</div>)}{rows.some(row=>row.items.some(item=>item.integrity?.foodLinkStatus==='unavailable'))&&<button onClick={()=>setVersion(value=>value+1)}>식품 정보 다시 불러오기</button>}</section>}<details className="period-disclosure nutrition-panel" onToggle={event=>{if(event.currentTarget.open){setError('');setEnabled(true);setPending(true);if(enabled)setVersion(value=>value+1);}}}>
    <summary><span><DiaryIcon name="leaf" size={18}/> {mealId?'영양 정보':'식사 리듬 · 영양'}</span></summary>
    <Link className="diary-related-link" href="/review/foods">식품 라이브러리 보기 <DiaryIcon name="arrow" size={18}/></Link>
    {error?<div><p role="alert" className="error">{error}</p><button onClick={()=>{setError('');setPending(true);setVersion(version+1);}}>다시 불러오기</button></div>:null}
    {!error&&(pending||!view)&&enabled&&<p role="status">식품·식사 리듬을 불러오는 중입니다.</p>}
    {!error&&!pending&&view&&<>
      {!mealId&&rhythm&&<section className="nutrition-section"><h3>식사 리듬</h3>
        <dl className="nutrition-metrics"><div><dt>평균 식사시간</dt><dd>{displayNumber(rhythm.average)}{rhythm.average!==null?'분':''}</dd></div>
        <div><dt>15분 미만 비율</dt><dd>{rhythm.fastRatio===null?'—':displayNumber(rhythm.fastRatio*100)+'%'} <small>({rhythm.fast}/{rhythm.valid})</small></dd></div>
        <div><dt>최근 기록상 저녁~아침 간격</dt><dd>{latestNight?minutesText(latestNight.minutes!):'—'}</dd>{latestNight&&<small>{latestNight.date} 기준</small>}</div></dl>
        <p className="diary-small">유효 주식사 {rhythm.valid}건 · 종료 누락 {rhythm.missing}건 · 시간 오류 {rhythm.invalid}건 · 간식/야식 등 제외 {rhythm.excluded}건. 15분 이상은 충족으로 집계합니다.</p>
        <p className="diary-small">주간 참고 기준: 15분 미만 비율 25% 이하. 기존 목표의 기준·버전과 평가 상태는 변경하지 않습니다.</p>
        <details><summary>날짜별 식사시간과 기록상 간격</summary>
          {rhythm.days.map(day=><section key={day.date}><h4>{day.date}</h4>{!day.meals.length&&<p>유효 식사시간 없음</p>}{day.meals.map(meal=><div className="nutrition-rhythm-row" key={meal.id}><span>{new Date(meal.startAt).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false})} {meal.category}</span><meter min={0} max={Math.max(30,meal.minutes)} value={meal.minutes} aria-label={meal.category+' 식사시간 '+displayNumber(meal.minutes)+'분'}/><span>{displayNumber(meal.minutes)}분</span></div>)}</section>)}
          {rhythm.intervals.map(interval=><p key={interval.mealId}>{interval.date} · {interval.label}: {interval.minutes===null?'계산 불가':displayNumber(interval.minutes)+'분'}</p>)}
        </details><p className="diary-small">{rhythm.notice}</p>
      </section>}
      {view.nutritionError?<p role="alert" className="error">{view.nutritionError}</p>:<section className="nutrition-section"><h3>확인된 항목 소계</h3><p className="diary-small">연결된 섭취 항목만 합산합니다. 전체 식사 열량·영양소가 아니며, 음식 구성의 양 적정성이나 목표 달성을 판단하지 않습니다. △ 추정 포함 · — 미확인 · 실제 0은 0으로 표시합니다.</p>
        {!mealId&&view.subtotal&&<dl className="nutrition-values">{nutrientNames.slice(0,6).map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(view.subtotal![name].value)}{view.subtotal![name].estimated>0?' △ 추정 포함':''}<small>확인 {view.subtotal![name].known-view.subtotal![name].estimated} · 추정 {view.subtotal![name].estimated} · 누락 {view.subtotal![name].missing}</small></dd></div>)}</dl>}
        {!rows.length&&<p>공유된 식단 또는 연결된 섭취 기록이 없습니다.</p>}
        {rows.map(row=><details key={row.mealId} className="nutrition-meal"><summary>{row.date} {row.title} · {row.coverage} · 열량 소계 {displayNumber(row.subtotal['열량(kcal)'].value)}kcal</summary>
          <p className="diary-small">음식 내용과 전체 재료·분량의 일치 여부는 자동 확정하지 않습니다. 미연결 음식이 있을 수 있습니다.</p>
          {row.intakeUnavailable?<p role="alert">메뉴 상세 정보를 불러오지 못했어요</p>:<MealComposition items={row.items}/>}<p>식품군: {['탄수화물','단백질','채소','과일','지방','기타'].map(group=>group+' '+(row.groups.includes(group)?'포함 확인':'미확인')).join(' · ')}</p>
          <dl className="nutrition-values">{nutrientNames.slice(0,6).map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(row.subtotal[name].value)}{row.subtotal[name].estimated>0?' △ 추정 포함':''}<small>확인 {row.subtotal[name].known-row.subtotal[name].estimated} · 추정 {row.subtotal[name].estimated} · 누락 {row.subtotal[name].missing}</small></dd></div>)}</dl>
          {row.items.map(item=><article key={item.id}><h4>{item.name}</h4><p>{displayNumber(item.amount)} {item.unit} · {estimated(item)?'△ 추정/미확인 포함':'✓ 확인값 · 제품 표시 기반'}</p><dl className="nutrition-values">{nutrientNames.slice(0,6).map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(item.nutrition[name])}</dd></div>)}</dl><p className="diary-small">{item.basis||'산정 근거 미입력'}</p></article>)}
        </details>)}
      </section>}
      <p className="diary-small">식사 메모의 추정치와 별도이며 Water Log의 열량을 합산하지 않습니다. 웹에서는 조회만 가능하며 기록을 수정할 수 없습니다.</p>
    </>}
  </details></>;
}

