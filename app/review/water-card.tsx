'use client';

import { Disclosure } from './disclosure';
import { HydrationTotal } from './hydration-total';
import { DateBadge } from './date-badge';
import { DiaryIcon } from './diary-ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { WaterInput, WaterRecord, WaterWriteResult } from '../../lib/water-contracts';
import { waterAccuracies, waterKinds } from '../../lib/water-contracts';
import type { WaterDaySummary } from '../../lib/water-summary';

const ml = (amount:number|null) => amount===null ? '—' : amount.toLocaleString('ko-KR',{maximumFractionDigits:1})+'mL';
const localAt = (at:string) => new Date(Date.parse(at)+32400000).toISOString().slice(0,16);
const defaultAt = (day:string) => day+'T'+new Date(Date.now()+32400000).toISOString().slice(11,16);
type Preset = {label:string;amount:number;kind:WaterRecord['kind']};
type Daily = {records:WaterRecord[];summary:WaterDaySummary;presets:Preset[]};
class WaterRequestError extends Error {
  constructor(public status:number,message:string) {super(message);}
}
type Pending = {method:string;id?:string;body:Record<string,unknown>};
type MealChoice = {id:string;title:string;category:string};
type Form = {at:string;kind:WaterRecord['kind'];amount:string;accuracy:WaterRecord['accuracy'];include:boolean;memo:string;mealIds:string[]};
function subscribeRequests(listener:()=>void) {
  window.addEventListener('storage',listener);
  window.addEventListener('water-request-change',listener);
  return ()=>{
    window.removeEventListener('storage',listener);
    window.removeEventListener('water-request-change',listener);
  };
}
function parsePending(value:string|null):Pending|null {
  try {
    const pending=value ? JSON.parse(value) : null;
    return pending && ['POST','PATCH','DELETE'].includes(pending.method) && typeof pending.body?.requestId==='string' ? pending : null;
  } catch {return null;}
}
const emptyForm = (day:string):Form => ({at:defaultAt(day),kind:'물',amount:'',accuracy:'확인값',include:true,memo:'',mealIds:[]});

export function WaterCard({date}:{date:string}) {
  const [version,setVersion]=useState(0);
  const key=date+':'+version;
  const [loaded,setLoaded]=useState<{key:string;data?:Daily;error?:string}>();
  const active=loaded?.key===key ? loaded : undefined;
  const [form,setForm]=useState<Form>(()=>emptyForm(date));
  const [editing,setEditing]=useState<WaterRecord|null>(null);
  const [showForm,setShowForm]=useState(false);
  const [mealResult,setMealResult]=useState<{day:string;items:MealChoice[]}>();
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState<Pending|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const requestInFlight=useRef(false);
  const pendingKey='meal-water-request:'+date;
  function remember(pending:Pending|null) {
    try {
      if(pending) sessionStorage.setItem(pendingKey,JSON.stringify(pending));
      else sessionStorage.removeItem(pendingKey);
      window.dispatchEvent(new Event('water-request-change'));
    } catch { /* In-memory retries remain available when browser storage is disabled. */ }
  }
  const storedRequest=useSyncExternalStore(subscribeRequests,()=>{
    try {return sessionStorage.getItem(pendingKey);} catch {return null;}
  },()=>null);
  const pendingRetry=retry ?? parsePending(storedRequest);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/water?date='+date,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok) throw new Error(body.error);
      if(!controller.signal.aborted) setLoaded({key,data:body});
    }).catch(reason=>{if(!controller.signal.aborted) setLoaded({key,error:reason instanceof Error ? reason.message : '수분 기록을 불러오지 못했습니다.'});});
    return ()=>controller.abort();
  },[date,key]);
  const formDay=form.at.slice(0,10);
  const meals=mealResult?.day===formDay ? mealResult.items : [];
  useEffect(()=>{
    if(!showForm || !/^\d{4}-\d{2}-\d{2}$/.test(formDay)) return;
    const controller=new AbortController();
    fetch('/api/meals?date='+formDay,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok) throw new Error(body.error);
      if(!controller.signal.aborted) setMealResult({day:formDay,items:body.meals});
    }).catch(()=>{if(!controller.signal.aborted) setError('연결할 식단을 불러오지 못했습니다. 날짜를 다시 선택하거나 식단 연결 없이 저장해 주세요.');});
    return ()=>controller.abort();
  },[formDay,showForm]);

  async function submit(pending:Pending) {
    if(requestInFlight.current) return;
    requestInFlight.current=true;setBusy(true);setError('');setNotice('');remember(pending);
    try {
      let response=await fetch('/api/water'+(pending.id ? '/'+pending.id : ''),{
        method:pending.method,headers:{'Content-Type':'application/json'},body:JSON.stringify(pending.body),
      });
      let body=await response.json();
      if(response.status===409 && body.duplicateCandidates) {
        if(!window.confirm('같은 시각·종류의 기록이 있습니다. 실제로 별도로 마신 음료를 추가할까요?')) {
          setRetry(null);remember(null);setNotice('기존 수분 기록을 확인해 주세요.');return;
        }
        pending={...pending,body:{...pending.body,allowDuplicate:true}};remember(pending);
        response=await fetch('/api/water',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending.body)});
        body=await response.json();
      }
      if(!response.ok) throw new WaterRequestError(response.status,body.error ?? '수분 기록을 저장하지 못했습니다.');
      const result=body as WaterWriteResult;
      window.dispatchEvent(new Event('meal-records-changed'));
      setVersion(value=>value+1);
      setNotice(result.warnings.length ? result.warnings.join(' ') : pending.method==='DELETE' ? '수분 기록을 삭제하고 합계를 갱신했습니다.' : '수분 기록과 합계를 저장했습니다.');
      if(result.syncPending) setRetry(pending);
      else {setRetry(null);remember(null);setEditing(null);setForm(emptyForm(date));setShowForm(false);}
    } catch(reason) {
      if(reason instanceof WaterRequestError && [400,403,404,409].includes(reason.status)) {
        setRetry(null);remember(null);
        if(reason.status===409) {setVersion(value=>value+1);setEditing(null);setShowForm(false);}
      } else setRetry(pending);
      setError((reason instanceof Error ? reason.message : '연결 상태를 확인해 주세요.')+(reason instanceof WaterRequestError && [400,403,404,409].includes(reason.status) ? ' 입력 또는 최신 기록을 확인해 주세요.' : ' 같은 요청으로 다시 시도할 수 있습니다.'));
    } finally {requestInFlight.current=false;setBusy(false);}
  }
  function addPreset(preset:Preset) {
    const input:WaterInput={at:defaultAt(date)+':00+09:00',kind:preset.kind,amount:preset.amount,
      accuracy:'추정값',include:true,memo:'',mealIds:[]};
    void submit({method:'POST',body:{...input,requestId:crypto.randomUUID()}});
  }
  function startEdit(row:WaterRecord) {
    setEditing(row);setForm({at:localAt(row.at),kind:row.kind,amount:row.amount===null ? '' : String(row.amount),
      accuracy:row.accuracy,include:row.include,memo:row.memo,mealIds:row.mealIds});
    setShowForm(true);setError('');setNotice('');
  }
  function saveForm(event:React.FormEvent) {
    event.preventDefault();
    const amount=form.amount.trim()==='' ? null : Number(form.amount);
    void submit({method:editing ? 'PATCH' : 'POST',id:editing?.id,body:{
      ...form,at:editing && localAt(editing.at)===form.at ? editing.at : form.at+':00+09:00',amount,requestId:crypto.randomUUID(),
      ...(editing ? {expectedRevision:editing.revision} : {}),
    }});
  }
  useEffect(()=>{if(showForm)document.getElementById('water-at')?.focus();},[showForm,editing?.id]);
  const blocked=busy || !!pendingRetry;
  const data=active?.data;
  const summary=data?.summary;
  return <section className="panel water-card period-stack" aria-label="수분 섭취 기록">
    <div className="section-heading"><div className="hydration-heading"><DiaryIcon name="water"/><h2>02. 수분</h2></div><DateBadge date={date}/></div>
    {!active && <p role="status">수분 기록을 불러오는 중입니다.</p>}
    {active?.error && <><p className="error" role="alert">{active.error}</p><button onClick={()=>setVersion(value=>value+1)}>수분 기록 다시 불러오기</button></>}
    {summary && <>
      <HydrationTotal summary={summary}/>
      <Disclosure title="수분 집계 상세"><dl className="report-metrics">
        <div><dt>확인량</dt><dd>{ml(summary.confirmed)}</dd></div>
        <div><dt>추정량</dt><dd>{ml(summary.estimated)}</dd></div>
        <div><dt>목표까지 남은 양</dt><dd>{ml(summary.remaining)}</dd></div>
      </dl>
      <p>물·탄산수 {ml(summary.water)} · 미확인 {summary.unknown}건 · 목표 제외 {summary.excluded}건
        {summary.excess!==null && summary.excess>0 && ' · 초과 '+ml(summary.excess)}</p>
      {summary.total===null && <p>{summary.recordCount ? '목표에 포함할 용량이 확인되지 않았습니다.' : '수분 기록이 없습니다. 실제 0mL를 의미하지 않습니다.'}</p>}
      {summary.provisional && <p>추정량을 포함해 목표에 도달했습니다. 실제 섭취량을 확인하기 전에는 잠정치입니다.</p>}
      </Disclosure><div className="water-presets">{data!.presets.map(preset=><button key={preset.label} disabled={blocked} onClick={()=>addPreset(preset)}>
        {preset.label} {ml(preset.amount)}
      </button>)}</div>
      <p>빠른 추가는 추정값으로 저장합니다. 얼음·잔량을 제외한 실제 마신 양을 확인하면 수정해 주세요.</p>
      <button disabled={blocked} onClick={()=>{setEditing(null);setForm(emptyForm(date));setShowForm(true);}}>직접 입력</button>
      {showForm && <form className="water-form" onSubmit={saveForm}>
        <h3>{editing ? '수분 기록 수정' : '수분 기록 입력'}</h3>
        <label htmlFor="water-at">섭취 일시 (한국 시간)</label>
        <input id="water-at" type="datetime-local" required value={form.at} disabled={blocked} onChange={event=>setForm({...form,at:event.target.value})}/>
        <label htmlFor="water-kind">음료 종류</label>
        <select id="water-kind" value={form.kind} disabled={blocked} onChange={event=>setForm({...form,kind:event.target.value as Form['kind'],
          include:['주류','국물'].includes(event.target.value) ? false : form.include})}>
          {waterKinds.map(kind=><option key={kind}>{kind}</option>)}
        </select>
        <label htmlFor="water-accuracy">기록 정확도</label>
        <select id="water-accuracy" value={form.accuracy} disabled={blocked} onChange={event=>setForm({...form,
          accuracy:event.target.value as Form['accuracy'],amount:event.target.value==='미확인' ? '' : form.amount})}>
          {waterAccuracies.map(value=><option key={value}>{value}</option>)}
        </select>
        <label htmlFor="water-amount">실제로 마신 양 (mL)</label>
        <input id="water-amount" type="number" min="0" step="0.1" required={form.accuracy!=='미확인'} disabled={blocked || form.accuracy==='미확인'}
          value={form.amount} onChange={event=>setForm({...form,amount:event.target.value})}/>
        <p>실제 양을 확인했다면 정확도를 ‘확인값’으로 선택하세요. 미확인은 용량을 비워 둡니다.</p>
        <label className="water-check"><input type="checkbox" checked={form.include} disabled={blocked || ['주류','국물'].includes(form.kind)}
          onChange={event=>setForm({...form,include:event.target.checked})}/>목표 집계에 포함</label>
        <fieldset disabled={blocked}><legend>관련 식단 (선택)</legend>
          {meals.map(meal=><label className="water-check" key={meal.id}><input type="checkbox" checked={form.mealIds.includes(meal.id)}
            onChange={event=>setForm({...form,mealIds:event.target.checked ? [...form.mealIds,meal.id] : form.mealIds.filter(id=>id!==meal.id)})}/>
            <span>{meal.category} · {meal.title}</span></label>)}
          {form.mealIds.filter(id=>!meals.some(meal=>meal.id===id)).map(id=><label className="water-check" key={id}>
            <input type="checkbox" checked onChange={()=>setForm({...form,mealIds:form.mealIds.filter(value=>value!==id)})}/>
            기존 연결 식단 (다른 날짜 또는 조회 불가)
          </label>)}
          {!meals.length && <p>이 날짜에 연결 가능한 공유 식단이 없습니다.</p>}
        </fieldset>
        <label htmlFor="water-memo">메모</label>
        <textarea id="water-memo" value={form.memo} maxLength={1200} disabled={blocked} onChange={event=>setForm({...form,memo:event.target.value})}/>
        <div className="report-actions"><button className="save" disabled={blocked}>수분 기록 저장</button>
          <button type="button" disabled={blocked} onClick={()=>setShowForm(false)}>취소</button></div>
      </form>}
      <Disclosure className="period-disclosure water-log" title={<>수분 기록 {data!.records.length}건</>}><div className="water-records">{data!.records.map(row=><article key={row.id}>
        <div><strong>{new Date(row.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'})} · {row.kind}</strong>
          <p>{ml(row.amount)} · {row.accuracy} · {row.include && !['주류','국물'].includes(row.kind) ? '목표 포함' : '목표 제외'}</p>
          {row.memo && <p className="report-copy">{row.memo}</p>}
          {!!row.mealIds.length && <p>식단 {row.mealIds.length}건 연결</p>}
        </div>
        <div className="report-actions"><button disabled={blocked} onClick={()=>startEdit(row)} aria-label={row.kind+' '+ml(row.amount)+' 수정'}>수정</button>
          <button className="destructive" disabled={blocked} onClick={()=>{
            if(window.confirm('이 수분 기록을 삭제하고 합계를 다시 계산할까요?')) {
              void submit({method:'DELETE',id:row.id,body:{requestId:crypto.randomUUID(),expectedRevision:row.revision,confirmDelete:true}});
            }
          }} aria-label={row.kind+' '+ml(row.amount)+' 삭제'}>삭제</button>
        </div>
      </article>)}</div></Disclosure>
    </>}
    {busy && <p role="status">수분 기록과 평가를 처리하는 중입니다.</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {pendingRetry && <button className="save" disabled={busy} onClick={()=>void submit(pendingRetry)}>같은 요청으로 다시 시도</button>}
  </section>;
}
