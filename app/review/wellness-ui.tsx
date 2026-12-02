import type {ReactNode} from 'react';
import {Disclosure} from './disclosure';
export function WellnessMetric({label,value,note,tone='meal',children,className=''}:{label:string;value:ReactNode;note?:ReactNode;tone?:'meal'|'water'|'caffeine'|'sleep'|'goal';children?:ReactNode;className?:string}) {
 return <div className={'wellness-metric tone-'+tone+(className?' '+className:'')}><h3>{label}</h3><p className="wellness-value">{value}</p>{note&&<p className="diary-small">{note}</p>}{children}</div>;
}
export function WellnessHeading({id,number,title}:{id?:string;number?:string;title:string}) {
 return <h2 id={id} className="wellness-heading">{number&&<span>{number}. </span>}{title}</h2>;
}
export function WellnessSection({id,number,title,tone='meal',children}:{id:string;number?:string;title:string;tone?:'meal'|'water'|'caffeine'|'sleep'|'goal';children:ReactNode}) {
 return <section id={id} className={'wellness-section tone-'+tone} aria-labelledby={id+'-heading'}><WellnessHeading id={id+'-heading'} number={number} title={title}/>{children}</section>;
}
export function MetricTrend({title,unit,rows}:{title:string;unit:string;rows:{day:string;value:number|null;note?:string}[]}) {
 const max=Math.max(1,...rows.flatMap(row=>row.value===null?[]:[row.value]));
 return <Disclosure title={title}><div className="wellness-trend" role="list" aria-label={title}>{rows.map(row=><div className="wellness-trend-row" role="listitem" key={row.day}><span>{row.day.slice(5)}</span><span className={'wellness-trend-track'+(row.value===null?' is-missing':'')} aria-hidden="true">{row.value!==null&&<span style={{width:Math.max(0,Math.min(100,row.value/max*100))+'%'}}/>}</span><span>{row.value===null?'미기록':new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(row.value)+unit}</span>{row.note&&<small>{row.note}</small>}</div>)}</div></Disclosure>;
}
