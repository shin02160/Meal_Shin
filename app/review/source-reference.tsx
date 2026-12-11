'use client';
import {useState} from 'react';
import {sourceAddress} from './composition-summary-model';
export function SourceReference({source,name}:{source:string;name:string}){
 const [message,setMessage]=useState(''),url=sourceAddress(source);
 if(!source.trim()||source.trim()==='미확인')return <p className="diary-small">출처 미확인</p>;
 if(!url)return <p className="diary-small source-reference">{/:\/\/|^(javascript|data|vbscript):/i.test(source)?'출처 주소 확인 필요':source}</p>;
 return <div className="source-reference"><a href={url.href} target="_blank" rel="noopener noreferrer">{name} 자료 · {url.hostname}</a><button type="button" aria-label={name+' 출처 주소 복사'} onClick={async()=>{try{await navigator.clipboard.writeText(url.href);setMessage('출처 주소를 복사했어요.');}catch{setMessage('복사하지 못했어요. 출처 링크에서 확인해 주세요.');}}}>주소 복사</button><span role="status">{message}</span></div>;
}
