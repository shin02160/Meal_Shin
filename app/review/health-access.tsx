'use client';
import {useEffect,useState,type ReactNode} from 'react';
export async function healthRequest<T>(path:string,signal?:AbortSignal,password?:string):Promise<T> {
 const response=await fetch('/api/wellness/'+path,{method:password===undefined?'GET':'POST',headers:password===undefined?undefined:{'Content-Type':'application/json'},body:password===undefined?undefined:JSON.stringify({password}),cache:'no-store',signal});
 const body=await response.json();
 if(!response.ok)throw Object.assign(new Error(body.error||'건강 기록을 조회할 수 없습니다.'),{status:response.status});
 return body;
}
export function useHealth<T>(path:string,enabled=true) {
 const [result,setResult]=useState<{path:string;value:T}|null>(null),[failure,setFailure]=useState<{path:string;message:string;code:number}|null>(null),[version,setVersion]=useState(0);
 useEffect(()=>{if(!enabled)return;const controller=new AbortController();healthRequest<T>(path,controller.signal).then(value=>{if(!controller.signal.aborted){setResult({path,value});setFailure(null);}}).catch(reason=>{if(!controller.signal.aborted)setFailure({path,message:reason.message,code:reason.status??503});});return()=>controller.abort();},[path,enabled,version]);
 useEffect(()=>{if(!enabled)return;const refresh=()=>{setResult(null);setFailure(null);setVersion(value=>value+1);};window.addEventListener('meal-records-changed',refresh);window.addEventListener('focus',refresh);return()=>{window.removeEventListener('meal-records-changed',refresh);window.removeEventListener('focus',refresh);};},[enabled,path]);
 const current=failure?.path===path?failure:null;
 return {data:result?.path===path&&!current?result.value:null,error:current?.message??'',locked:current?.code===403,retry:()=>{setFailure(null);setResult(null);setVersion(value=>value+1);}};
}
export function HealthState({error,retry,children}:{locked:boolean;error:string;retry:()=>void;children?:ReactNode}) {
 if(error)return <section><p role="alert" className="error">{error}</p><button onClick={retry}>다시 불러오기</button></section>;
 return children??<p role="status">선택한 기간의 기록을 불러오는 중입니다.</p>;
}
