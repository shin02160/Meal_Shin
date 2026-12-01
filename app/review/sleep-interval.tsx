'use client';
type Day={day:string;episodes:{id:string;bed:string|null;wake:string|null;interval:number|null;actual:number|null}[]};
export function SleepInterval({days}:{days:Day[]}) {
 if(!days.some(day=>day.episodes.length))return <p>시간이 확인된 수면 구간 없음 · 차트는 빈 상태입니다.</p>;
 const offset=(value:string,day:string)=>(Date.parse(value)-Date.parse(day+'T00:00:00+09:00'))/3600000;
 const starts=days.flatMap(day=>day.episodes.flatMap(row=>row.bed?[offset(row.bed,day.day)]:[])),ends=days.flatMap(day=>day.episodes.flatMap(row=>row.wake?[offset(row.wake,day.day)]:[]));
 const min=Math.min(-12,...starts),max=Math.max(12,...ends),x=(hours:number)=>(hours-min)/(max-min)*100;
 const clock=(hours:number)=>String(((Math.floor(hours)%24)+24)%24).padStart(2,'0')+':00';
 return <figure className="sleep-interval"><div role="img" aria-label="기상일별 취침~기상 구간. 빈 줄은 유효 기록 없음. 실제 수면 시간과 다릅니다.">
  <div className="sleep-axis"><span>{clock(min)}</span><span>기상일 00시</span><span>{clock(max)}</span></div>
  {days.map(day=><div className="sleep-row" key={day.day}><span>{day.day.slice(5)}</span><div className="sleep-track"><span className="sleep-midnight" style={{left:x(0)+'%'}}/>{day.episodes.map(row=>row.bed&&row.wake?<span className="sleep-bar" key={row.id} style={{left:x(offset(row.bed,day.day))+'%',width:(x(offset(row.wake,day.day))-x(offset(row.bed,day.day)))+'%'}} title={day.day+' '+row.bed+' → '+row.wake+' · 기록상 '+row.interval+'분'}/>:null)}</div></div>)}
 </div><figcaption className="diary-small">기상일 0시 기준으로 자정을 넘는 실제 타임스탬프를 표시합니다. 날짜별 텍스트 표에서도 확인할 수 있습니다.</figcaption></figure>;
}

