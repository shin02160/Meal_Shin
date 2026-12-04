'use client';
import {useEffect,useState} from 'react';
import {healthRequest} from './health-access';
import type {SleepData} from './sleep-panel';
// Keep only the last successful value for this selected date, in memory.
export function useSleepData(date:string){
 const [result,setResult]=useState<{date:string;data:SleepData['data'];error:string}|null>(null),[version,setVersion]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  healthRequest<SleepData>('sleep?date='+date+'&lookback=7',controller.signal).then(value=>{
   if(controller.signal.aborted)return;
   setResult(previous=>({date,data:value.error?previous?.date===date?previous.data:null:value.data,error:value.error}));
  }).catch(reason=>{if(!controller.signal.aborted)setResult(previous=>({date,data:previous?.date===date?previous.data:null,error:reason instanceof Error?reason.message:'수면 기록을 조회하지 못했습니다.'}));});
  return()=>controller.abort();
 },[date,version]);
 useEffect(()=>{const refresh=()=>setVersion(v=>v+1);window.addEventListener('focus',refresh);window.addEventListener('meal-records-changed',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('meal-records-changed',refresh);};},[]);
 const current=result?.date===date?result:null;
 return {data:current?.data,error:current?.error??'',retry:()=>setVersion(v=>v+1)};
}
