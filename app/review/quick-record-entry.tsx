'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
export function QuickRecordEntry(){const [enabled,setEnabled]=useState(false);useEffect(()=>{const controller=new AbortController();fetch('/api/owner/session',{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(v=>setEnabled(v?.enabled===true)).catch(()=>{});return()=>controller.abort();},[]);return enabled?<section className="diary-reflection-links"><h2>나의 식사 기록</h2><p>소유자 본인 확인 후 사진이나 짧은 메모로 남겨요.</p><Link className="diary-button" href="/review/quick-record">간편 기록 열기</Link></section>:null;}
