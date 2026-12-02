'use client';
import {useEffect,useState} from 'react';
export function useDiaryResource<T>(path:string) {
  const [retry,setRetry]=useState(0);
  const key=path+':'+retry;
  const [result,setResult]=useState<{key:string;data?:T;error?:string}>();
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/'+path,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||'기록을 불러오지 못했어요.');
      if(!controller.signal.aborted)setResult({key,data:body});
    }).catch(error=>{if(!controller.signal.aborted)setResult({key,error:error instanceof Error?error.message:'연결 상태를 확인해 주세요.'});});
    return ()=>controller.abort();
  },[path,key]);
  return {...(result?.key===key?result:{}),retry:()=>setRetry(value=>value+1)};
}
