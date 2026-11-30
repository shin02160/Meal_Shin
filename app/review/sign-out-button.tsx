'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function SignOutButton() {
  const router=useRouter();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  async function signOut() {
    if(pending)return;
    setPending(true);setError('');
    try {
      const response=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw new Error('접속을 종료하지 못했습니다. 다시 시도해 주세요.');
      router.replace('/review');router.refresh();
    } catch(reason) {setError(reason instanceof Error ? reason.message : '연결 상태를 확인한 뒤 다시 시도해 주세요.');setPending(false);}
  }
  return <><button type="button" className="quiet" disabled={pending} onClick={()=>void signOut()}>{pending ? '종료 중…' : '접속 종료'}</button>{error && <p className="error header-error" role="alert">{error}</p>}</>;
}
