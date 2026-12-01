import Link from 'next/link';
import type { Claim,ReportVersion } from '../../../lib/report-contracts';
import { ReportMarkdown } from './report-markdown';
import { ReportBody } from './report-body';
import type { ReportBodyBlock } from '../../../lib/report-body-contracts';
import { analysisItems,explicitAnalysisFields,feedbackSource } from '../../../lib/analysis-content';
import { Disclosure } from '../disclosure';
export function ReviewClaims({label,claims,row}:{label:string;claims:Claim[];row:ReportVersion}) {
 return <div className="review-claim-list">{claims.map((claim,index)=><article className="review-claim" key={index}>
  <h3>{claim.detail?.title||label+' '+(index+1)}</h3><ReportMarkdown text={claim.text}/>
  {claim.detail&&<dl className="review-detail-list">{([['basis','근거'],['pattern','발생 패턴'],['action','실천 방법'],['check','다음 확인 기준']] as const).map(([key,title])=><div key={key}><dt>{title}</dt><dd><ReportMarkdown text={claim.detail![key]}/></dd></div>)}</dl>}
  {claim.evidence.length>0&&<p className="evidence">{claim.evidence.map(id=>{const ref=row.sources.find(source=>source.id===id);return ref?<Link key={id} href={'/review?date='+ref.date}>{ref.date} {ref.kind==='meal'?'식단':'일별 총평'}</Link>:null;})}</p>}
 </article>)}</div>;
}
export function StoredSection({blocks}:{blocks:ReportBodyBlock[]}) {return <div className="review-stored"><ReportBody blocks={blocks}/></div>;}

const labels={basis:'핵심 근거',interpretation:'해석',action:'실천 방법',check:'측정 기준',original:'근거·해석·제안 원문'};
export function StoredAnalysisItems({blocks,kind}:{blocks:ReportBodyBlock[];kind:'positive'|'improvement'|'action'}) {
 const items=analysisItems(blocks,kind==='positive'?'긍정적 변화':kind==='improvement'?'개선 항목':'실천 제안',kind==='action');
 const shown=kind==='action'?items.slice(0,3):items;
 return <><div className={'analysis-items analysis-items--'+kind}>{shown.map((item,index)=><article className="analysis-item" key={item.id}>
  <header>{kind!=='positive'&&<span className="analysis-item-index" aria-label={'항목 '+(index+1)}>{String(index+1).padStart(2,'0')}</span>}<h3>{item.title}</h3></header>
  <dl className="analysis-item-fields">{explicitAnalysisFields(item.blocks).map((field,i)=><div key={i} data-field={field.kind}><dt>{labels[field.kind]}</dt><dd><StoredSection blocks={field.blocks}/></dd></div>)}</dl>
 </article>)}</div>{kind==='action'&&items.length>3&&<Disclosure title="그 밖의 저장 제안 원문">{items.slice(3).map(item=><article key={item.id}><h3>{item.title}</h3><StoredSection blocks={item.blocks}/></article>)}</Disclosure>}</>;
}
export function CoachAnalysis({blocks}:{blocks:ReportBodyBlock[]}) {
 const categories=['긍정 평가','반복 권고','실제 반영','남은 과제'];
 return <div className="analysis-coach-groups">{blocks.map(block=><section key={block.id} className={'analysis-coach-group analysis-coach-group--'+feedbackSource(block)}>
  {feedbackSource(block)==='ai'?<h3>AI 해석 · 저장된 분석</h3>:feedbackSource(block)==='coach-summary'?<h3>강사 의견 요약 · 저장 보고서</h3>:<h3>{categories.find(label=>block.text.startsWith(label+':'))??'저장된 피드백 원문'}</h3>}
  <StoredSection blocks={[block]}/>
 </section>)}</div>;
}
