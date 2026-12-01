import type { CSSProperties,ReactNode } from 'react';
import { Disclosure } from '../disclosure';

export type AnalysisTone='success'|'attention'|'provisional'|'unknown'|'checking'|'error';
const icons:Record<AnalysisTone,string>={success:'✓',attention:'!',provisional:'~',unknown:'?',checking:'↻',error:'!'};
export function AnalysisStatus({tone,children}:{tone:AnalysisTone;children?:ReactNode}) {
 return <span className={'analysis-status analysis-status--'+tone}><span aria-hidden="true">{icons[tone]}</span>{children}</span>;
}
export function MetricCard({title,value,unit,summary,status,children}:{title:string;value:ReactNode;unit?:string;summary:ReactNode;status?:ReactNode;children?:ReactNode}) {
 return <article className="review-metric"><h3>{title}</h3><p className="review-value">{value}{unit&&<span>{unit}</span>}</p>
  <div className="analysis-metric-summary">{summary}</div><div className="analysis-metric-status">{status}</div>
  {children&&<Disclosure title={title+' · 산출 근거'} className="analysis-metric-details">{children}</Disclosure>}
 </article>;
}
export function ComparisonBars({title,rows,target,source}:{title:string;rows:{label:string;value:number|null;detail?:string;tone?:AnalysisTone}[];target?:number;source:string}) {
 if(!rows.some(row=>row.value!==null))return <p className="diary-muted">그래프를 만들 유효한 기록이 없습니다.</p>;
 return <figure className="analysis-bars"><figcaption>{title}</figcaption><ul>{rows.map(row=><li key={row.label}>
  <span className="analysis-bar-label">{row.label}</span><span className="analysis-bar-track" aria-hidden="true">
   {row.value!==null&&<span className={'analysis-bar-fill analysis-bar-fill--'+(row.tone??'provisional')} style={{'--analysis-fill':Math.max(0,Math.min(100,row.value))+'%'} as CSSProperties}/>}
   {target!==undefined&&<span className="analysis-bar-target" style={{'--analysis-target':Math.max(0,Math.min(100,target))+'%'} as CSSProperties}/>}
  </span><span className="analysis-bar-value">{row.value===null?'판단불가':row.value+'%'}{row.detail&&<small>{row.detail}</small>}</span>
 </li>)}</ul>{target!==undefined&&<p className="diary-small">기준선 {target}% · 낮을수록 목표 범위에 가깝습니다.</p>}<p className="diary-small">{source}</p></figure>;
}
