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
export function HealthState({locked,error,retry,children}:{locked:boolean;error:string;retry:()=>void;children?:ReactNode}) {
 const [password,setPassword]=useState(''),[issue,setIssue]=useState(''),[busy,setBusy]=useState(false);
 if(locked)return <section className="health-access"><p>🔒 운동·체형 피드백이 포함된 Wellness 통합 화면은 본인 전용입니다. 사이트 공용 비밀번호와 다른 본인 확인 비밀번호를 입력해 주세요.</p><form onSubmit={async event=>{event.preventDefault();setIssue('');setBusy(true);try{await healthRequest('unlock',undefined,password);setPassword('');retry();}catch(reason){setIssue(reason instanceof Error?reason.message:'본인 확인 실패');}finally{setBusy(false);}}}><label>Wellness 본인 확인 비밀번호<input type="password" autoComplete="current-password" value={password} maxLength={256} onChange={event=>setPassword(event.target.value)} required/></label><button disabled={busy||!password}>{busy?'확인 중…':'본인 확인'}</button></form>{issue&&<p role="alert" className="error">{issue}</p>}<p className="diary-small">현재 접속에서 30분 유지됩니다. 식품·영양·컨디션·식후 활동·카페인·수면 기록은 기록 화면에서 별도 확인 없이 조회할 수 있습니다.</p></section>;
 if(error)return <section><p role="alert" className="error">{error}</p><button onClick={retry}>다시 불러오기</button></section>;
 return children??<p role="status">선택한 기간의 기록을 불러오는 중입니다.</p>;
}
