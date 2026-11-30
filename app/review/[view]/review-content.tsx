import Link from 'next/link';
import type { Claim,ReportVersion } from '../../../lib/report-contracts';
import { ReportMarkdown } from './report-markdown';
import { ReportBody } from './report-body';
import type { ReportBodyBlock } from '../../../lib/report-body-contracts';
export function ReviewClaims({label,claims,row}:{label:string;claims:Claim[];row:ReportVersion}) {
 return <div className="review-claim-list">{claims.map((claim,index)=><article className="review-claim" key={index}>
  <h3>{claim.detail?.title||label+' '+(index+1)}</h3><ReportMarkdown text={claim.text}/>
  {claim.detail&&<dl className="review-detail-list">{([['basis','근거'],['pattern','발생 패턴'],['action','실천 방법'],['check','다음 확인 기준']] as const).map(([key,title])=><div key={key}><dt>{title}</dt><dd><ReportMarkdown text={claim.detail![key]}/></dd></div>)}</dl>}
  {claim.evidence.length>0&&<p className="evidence">{claim.evidence.map(id=>{const ref=row.sources.find(source=>source.id===id);return ref?<Link key={id} href={'/review?date='+ref.date}>{ref.date} {ref.kind==='meal'?'식단':'일별 총평'}</Link>:null;})}</p>}
 </article>)}</div>;
}
export function StoredSection({blocks}:{blocks:ReportBodyBlock[]}) {return <div className="review-stored"><ReportBody blocks={blocks}/></div>;}
